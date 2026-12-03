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

// "+918939698905" -> "+91 89396 98905"; anything else is shown as received.
export const formatIndianMobile = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 10 ? digits : "";
  return local ? `+91 ${local.slice(0, 5)} ${local.slice(5)}` : String(value || "");
};

// Turns raw UTM values into something staff understand.
export const describeLeadSource = (data = {}, fallbackSource = "") => {
  const raw = String(data.utm_source || fallbackSource || "").trim();
  const source = raw.toLowerCase();
  let label;
  if (/^(facebook|fb|instagram|ig|meta)\b/.test(source) || source.includes("facebook") || source.includes("instagram")) label = "Facebook / Instagram Ads";
  else if (source.includes("google")) label = "Google Ads";
  else if (!source || source === "website" || source.includes("vercel") || source.includes("phoenix")) label = "Website / Direct link";
  else label = raw;
  const campaign = String(data.utm_campaign || "").trim();
  return campaign ? `${label} · ${campaign}` : label;
};

const field = (label, value, icon) => ({
  decoratedText: { topLabel: label, text: escapeHtml(value), wrapText: true, startIcon: { knownIcon: icon } },
});

export const buildPhoenixChatPayload = (lead) => {
  const data = lead.website_data || {};
  const branch = lead.branch || data.branch || "Unknown branch";
  const title = `Phoenix Fitness – ${branch}`;
  const mobile = formatIndianMobile(lead.mobile_number);

  // Card only: no plain-text line above the card.
  return {
    cardsV2: [{
      cardId: `phoenix-lead-${lead.website_request_id || lead.id}`,
      card: {
        sections: [
          {
            widgets: [
              { textParagraph: { text: '<font color="#E8710A"><b>● NEW LEAD</b></font>' } },
              { textParagraph: { text: `<b>${escapeHtml(title)}</b>` } },
            ],
          },
          { widgets: [field("Name", lead.name, "PERSON"), field("Phone", mobile, "PHONE")] },
          {
            widgets: [
              field("Branch", branch, "MAP_PIN"),
              field("Came from", describeLeadSource(data, lead.utm_source), "BOOKMARK"),
              field("Received", formatIst(lead.created_at), "CLOCK"),
            ],
          },
        ],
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
