import cron from "node-cron";
import { Op } from "sequelize";
import db from "../../database/index.js";

// Mirrors assessment applications into the sheet run by
// decoding-of-practice-2/scripts/google-sheet-intake.gs.
//
// Status: queued -> syncing -> synced | failed. Rows created before this
// service existed stay "pending" and are not sent.

const SYNC_TIMEOUT_MS = 15_000;
const STALE_AFTER_MS = 3 * 60_000;
const MAX_ATTEMPTS = 5;
const RETRY_BATCH_SIZE = 20;

const sheetConfig = (env, pageKey = "decoding-of-practice") => {
  const criminal = pageKey === "criminal-judge";
  const url = env[criminal ? "VLS_CRIMINAL_ASSESSMENT_SHEET_URL" : "VLS_DOP_ASSESSMENT_SHEET_URL"] || "";
  const token = env[criminal ? "VLS_CRIMINAL_ASSESSMENT_SHEET_TOKEN" : "VLS_DOP_ASSESSMENT_SHEET_TOKEN"] || "";
  return url && token.length >= 32 ? { url, token } : null;
};

const post = async ({ url, token }, requestId, payload, fetchImpl) => {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId, token, ...payload }),
    redirect: "follow",
    signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Assessment sheet responded ${response.status}.`);

  // Apps Script returns HTTP 200 for rejections too, so require an explicit acknowledgement.
  const result = await response.json().catch(() => null);
  if (!result) throw new Error("Assessment sheet did not return JSON. Check the web app URL and access setting.");
  if (result.accepted !== true || result.requestId !== requestId) {
    throw new Error(`Assessment sheet rejected the write: ${String(result.code || "no acknowledgement")}`);
  }
};

const registrationPayload = (application) => ({
  lead: {
    fullName: application.full_name,
    phone: application.mobile,
    email: application.email,
    status: application.professional_status,
    objective: application.learning_objective || "",
    timeline: application.joining_timeline || "",
    wantsAdvisorCall: application.wants_advisor_call === true,
    preferredCallTime: application.preferred_call_time || "",
    consent: application.contact_consent === true,
    marketingConsent: application.marketing_consent === true,
    variant: "A",
  },
});

export const attemptAssessmentSheetSync = async (id, { env = process.env, fetchImpl = fetch } = {}) => {
  const model = db.VlsAssessmentApplication;

  const application = await model.findOne({ where: { id } });
  if (!application) return false;
  const config = sheetConfig(env, application.page_key);
  if (!config) return false;

  // Claim the row so the inline call and the retry worker do not both send it.
  const [claimed] = await model.update(
    { sheet_sync_status: "syncing" },
    { where: { id, sheet_sync_status: { [Op.in]: ["queued", "failed"] } } },
  );
  if (!claimed) return false;

  const completed = application.assessment_status === "completed";
  // If the applicant submits while this send is in flight, the row is queued
  // again and this older result must not overwrite that.
  const unchanged = {
    id,
    sheet_sync_status: "syncing",
    assessment_status: completed ? "completed" : { [Op.ne]: "completed" },
  };

  try {
    // Always sent first: the sheet accepts a matching repeat without adding a row.
    await post(config, application.request_id, registrationPayload(application), fetchImpl);
    if (completed) {
      const answers = await db.VlsAssessmentAnswer.findAll({ where: { application_id: id }, order: [["question_slot", "ASC"]] });
      await post(config, application.request_id, {
        action: "assessment",
        responses: answers.map((answer) => ({ question: answer.question_text, answer: answer.selected_answer })),
      }, fetchImpl);
    }
    await model.update(
      { sheet_sync_status: "synced", sheet_sync_last_error: null, sheet_synced_at: new Date() },
      { where: unchanged },
    );
    return true;
  } catch (error) {
    const message = String(error.message || "Sheet synchronization failed.").slice(0, 1000);
    await model.update(
      { sheet_sync_status: "failed", sheet_sync_attempts: application.sheet_sync_attempts + 1, sheet_sync_last_error: message },
      { where: unchanged },
    );
    console.error(`[VLS Assessment Sheet] Application ${id} failed: ${message}`);
    return false;
  }
};

export const retryAssessmentSheetSyncs = async (options = {}) => {
  const model = db.VlsAssessmentApplication;
  const now = Date.now();

  // Release rows left mid-send by a restart.
  await model.update(
    { sheet_sync_status: "failed" },
    { where: { sheet_sync_status: "syncing", updatedAt: { [Op.lte]: new Date(now - STALE_AFTER_MS) } } },
  );

  const rows = await model.findAll({
    where: {
      sheet_sync_status: { [Op.in]: ["queued", "failed"] },
      sheet_sync_attempts: { [Op.lt]: MAX_ATTEMPTS },
    },
    order: [["updatedAt", "ASC"]],
    limit: RETRY_BATCH_SIZE,
  });

  for (const row of rows) {
    if (!sheetConfig(options.env || process.env, row.page_key)) continue;
    // Wait 1, 4, 9 then 16 minutes between failed attempts.
    const delayMs = row.sheet_sync_attempts ** 2 * 60_000;
    if (new Date(row.updatedAt).getTime() + delayMs > now) continue;
    await attemptAssessmentSheetSync(row.id, options);
  }
};

export const startVlsAssessmentSheetSyncScheduler = () => {
  if (!sheetConfig(process.env, "decoding-of-practice") && !sheetConfig(process.env, "criminal-judge")) console.warn("[VLS Assessment Sheet] Not configured: assessment sheets will remain queued until campaign-specific credentials are set.");
  cron.schedule(
    "* * * * *",
    () => retryAssessmentSheetSyncs().catch((error) => console.error(`[VLS Assessment Sheet] Retry worker failed: ${error.message}`)),
    { noOverlap: true },
  );
};
