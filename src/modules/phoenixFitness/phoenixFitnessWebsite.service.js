import { BRANCH_LANDING_SOURCE, WEBSITE_SOURCE } from "./phoenixFitnessSources.js";
import db from "../../database/index.js";
import { attemptPhoenixFitnessSheetSync } from "./phoenixFitnessSheetSync.service.js";
import { attemptPhoenixFitnessChatNotification, isPhoenixChatEnabled } from "./phoenixFitnessChatNotify.service.js";

// Only this public website path queues Runo; existing landing-page/admin intake is unchanged.
export const createPhoenixFitnessWebsiteLead = async ({ formType, data, requestId }, clientId, options = {}) => {
  const isBranchLead = options.sourceProvider === BRANCH_LANDING_SOURCE;
  const [record, created] = await db.PhoenixFitness.findOrCreate({
    where: { client_id: clientId, website_request_id: requestId },
    defaults: {
      client_id: clientId, website_request_id: requestId,
      name: data.name, mobile_number: data.phone || data.mobile,
      branch: data.branch || null, utm_source: data.utm_source || "website",
      source_provider: options.sourceProvider ?? WEBSITE_SOURCE, form_type: formType, website_data: data,
      sheet_sync_status: "pending", runo_sync_status: isBranchLead ? "skipped" : "pending",
      // Only branch landing-page leads notify Google Chat; a disabled integration skips (no later backlog).
      chat_notify_status: isBranchLead && isPhoenixChatEnabled() ? "pending" : "skipped",
    },
  });
  // The database is the acceptance boundary; a downstream outage never loses the enquiry.
  if (created && !options.skipDelivery) {
    attemptPhoenixFitnessSheetSync(record).catch(() => console.error("[Phoenix Website] Delivery deferred", { leadId: record.id }));
    // Independent of the Sheet: a Sheets outage must not delay the branch notification.
    if (isBranchLead) {
      attemptPhoenixFitnessChatNotification(record).catch(() => console.error("[Phoenix Chat] Notification deferred", { leadId: record.id }));
    }
  }
  return { id: record.id, duplicate: !created };
};
