import { Op } from "sequelize";
import db from "../../database/index.js";
import { BRANCH_LANDING_SOURCE } from "./phoenixFitnessSources.js";

// Google Chat notification for Phoenix Fitness branch landing-page leads only.
// The database row is the source of truth; this delivery is retried by the
// Phoenix per-minute scheduler and never blocks the API response.

export const PHOENIX_CHAT_TIMEOUT_MS = 8_000;
const BATCH_SIZE = 50;
const LEASE_MS = 2 * 60 * 1000;
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000;
const IST_TIMEZONE = "Asia/Kolkata";
const UTM_LABELS = {
  utm_source: "UTM Source", utm_medium: "UTM Medium", utm_campaign: "UTM Campaign",
  utm_term: "UTM Term", utm_content: "UTM Content", utm_id: "UTM ID",
};

// Read at call time: ESM modules load before dotenv runs in app.js.
export const isPhoenixChatEnabled = (env = process.env) =>
  String(env.PHOENIX_CHAT_ENABLED || "").trim().toLowerCase() === "true";

// One Google Chat space receives every branch's leads.
export const getPhoenixChatWebhookUrl = (env = process.env) => {
  const url = String(env.PHOENIX_CHAT_WEBHOOK_URL || "").trim();
  try {
    return new URL(url).protocol === "https:" ? url : "";
  } catch {
    return "";
  }
};

const escapeHtml = (input) =>
  String(input ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const formatIst = (value) => {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) return "";
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE, day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  }).format(date)} IST`;
};

export const buildPhoenixChatPayload = (lead) => {
  const data = lead.website_data || {};
  const branch = lead.branch || data.branch || "Unknown branch";
  const formType = lead.form_type || "Free Trial";
  const fields = [
    ["Name", lead.name],
    ["Mobile", lead.mobile_number],
    ["Branch", branch],
    ...Object.entries(UTM_LABELS).map(([key, label]) => [label, data[key] ?? (key === "utm_source" ? lead.utm_source : "")]),
    ["Received", formatIst(lead.created_at)],
  ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "");

  return {
    // Plain text is what phone/desktop notification previews show.
    text: `New Phoenix Fitness ${formType} lead – ${branch}: ${lead.name} (${lead.mobile_number})`,
    cardsV2: [{
      cardId: `phoenix-lead-${lead.website_request_id || lead.id}`,
      card: {
        header: { title: escapeHtml(`New ${formType} Lead – ${branch}`), subtitle: "Phoenix Fitness · Branch Landing Page" },
        sections: [{
          widgets: fields.map(([label, value]) => ({
            decoratedText: { topLabel: label, text: escapeHtml(value), wrapText: true },
          })),
        }],
      },
    }],
  };
};

export const sendPhoenixChatNotification = async (lead, { env = process.env, fetchImpl = fetch, timeoutMs = PHOENIX_CHAT_TIMEOUT_MS } = {}) => {
  const url = getPhoenixChatWebhookUrl(env);
  if (!url) throw new Error("PHOENIX_CHAT_WEBHOOK_URL is not configured (must be an https URL).");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify(buildPhoenixChatPayload(lead)),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Google Chat webhook responded with status ${response.status}.`);
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Google Chat webhook timed out.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

const nextRetryAt = (attempts) =>
  new Date(Date.now() + Math.min(60_000 * 2 ** Math.max(0, attempts - 1), MAX_RETRY_DELAY_MS));

const dueWhere = (now) => ({
  source_provider: BRANCH_LANDING_SOURCE,
  chat_notify_status: { [Op.in]: ["pending", "failed", "sending"] },
  [Op.or]: [{ chat_notify_next_attempt_at: null }, { chat_notify_next_attempt_at: { [Op.lte]: now } }],
});

// Writes through the model (not instance.update) so the status is persisted even
// when the in-memory value already matches, e.g. failed -> sending -> failed.
const saveChatState = async (lead, values) => {
  await db.PhoenixFitness.update(values, { where: { id: lead.id, client_id: lead.client_id } });
  if (typeof lead.set === "function") lead.set(values);
  else Object.assign(lead, values);
};

export const attemptPhoenixFitnessChatNotification = async (lead, options = {}) => {
  if (!isPhoenixChatEnabled(options.env) || lead.source_provider !== BRANCH_LANDING_SOURCE) return false;
  const now = new Date();
  // Atomic lease: inline delivery and the retry worker cannot both send one row.
  const [claimed] = await db.PhoenixFitness.update(
    { chat_notify_status: "sending", chat_notify_next_attempt_at: new Date(now.getTime() + LEASE_MS) },
    { where: { ...dueWhere(now), id: lead.id, client_id: lead.client_id } },
  );
  if (!claimed) return false;
  const attempts = Number(lead.chat_notify_attempts || 0) + 1;
  try {
    await sendPhoenixChatNotification(lead, options);
    await saveChatState(lead, {
      chat_notify_status: "sent", chat_notify_attempts: attempts, chat_notify_last_error: null,
      chat_notified_at: new Date(), chat_notify_next_attempt_at: null,
    });
    return true;
  } catch (error) {
    const message = String(error.message || "Google Chat notification failed.").slice(0, 1000);
    await saveChatState(lead, {
      chat_notify_status: "failed", chat_notify_attempts: attempts, chat_notify_last_error: message,
      chat_notified_at: null, chat_notify_next_attempt_at: nextRetryAt(attempts),
    });
    console.error(`[Phoenix Chat] Lead ${lead.id} notification failed: ${message}`);
    return false;
  }
};

export const retryPendingPhoenixFitnessChatNotifications = async () => {
  if (!isPhoenixChatEnabled()) return;
  const rows = await db.PhoenixFitness.findAll({ where: dueWhere(new Date()), limit: BATCH_SIZE, order: [["created_at", "ASC"]] });
  for (const row of rows) await attemptPhoenixFitnessChatNotification(row);
};
