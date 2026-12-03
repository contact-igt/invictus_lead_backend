// Stubbed checks only: no database writes and no real Google Chat messages.
import assert from "node:assert/strict";
import db from "../database/index.js";
import {
  attemptPhoenixFitnessChatNotification,
  buildPhoenixChatPayload,
  describeLeadSource,
  formatIndianMobile,
  getPhoenixChatWebhookUrl,
  sendPhoenixChatNotification,
} from "../modules/phoenixFitness/phoenixFitnessChatNotify.service.js";
import { BRANCH_LANDING_SOURCE, WEBSITE_SOURCE } from "../modules/phoenixFitness/phoenixFitnessSources.js";

const env = {
  PHOENIX_CHAT_ENABLED: "true",
  PHOENIX_CHAT_WEBHOOK_URL: "https://chat.example.test/phoenix",
};
const makeLead = (overrides = {}) => ({
  id: 7, client_id: 1, name: "Ravi <b>Kumar</b>", mobile_number: "+919876543210", branch: "Budegere Cross",
  utm_source: "facebook", source_provider: BRANCH_LANDING_SOURCE, form_type: "Free Trial",
  website_request_id: "0b7c1f7e-8f0a-4c8e-9d43-0d5c2b0a1f11", created_at: new Date("2026-12-03T06:12:00Z"),
  website_data: { name: "Ravi <b>Kumar</b>", branch: "Budegere Cross", utm_source: "facebook", utm_campaign: "winter", utm_medium: "" },
  chat_notify_status: "pending", chat_notify_attempts: 0,
  ...overrides,
});

// One webhook for all branches, https only.
assert.equal(getPhoenixChatWebhookUrl(env), env.PHOENIX_CHAT_WEBHOOK_URL);
assert.equal(getPhoenixChatWebhookUrl({ PHOENIX_CHAT_WEBHOOK_URL: "http://insecure.test" }), "");
assert.equal(getPhoenixChatWebhookUrl({}), "");

// Payload layout: NEW LEAD tag, "Phoenix Fitness – <branch>", Name/Phone, Branch/Came from/Received.
const payload = buildPhoenixChatPayload(makeLead());
assert.equal(payload.text, undefined);
const card = payload.cardsV2[0].card;
assert.equal(card.header, undefined);
assert.equal(card.sections.length, 3);
assert.match(card.sections[0].widgets[0].textParagraph.text, /NEW LEAD/);
assert.equal(card.sections[0].widgets[1].textParagraph.text, "<b>Phoenix Fitness – Budegere Cross</b>");
const labels = card.sections.slice(1).flatMap((s) => s.widgets.map((w) => w.decoratedText));
assert.deepEqual(labels.map((w) => w.topLabel), ["Name", "Phone", "Branch", "Came from", "Received"]);
const byLabel = Object.fromEntries(labels.map((w) => [w.topLabel, w.text]));
assert.equal(byLabel.Name, "Ravi &lt;b&gt;Kumar&lt;/b&gt;");
assert.equal(byLabel.Phone, "+91 98765 43210");
assert.equal(byLabel["Came from"], "Facebook / Instagram Ads · winter");
assert.match(byLabel.Received, /IST$/);
assert.equal(JSON.stringify(payload).includes("buttonList"), false);

// Friendly source names.
assert.equal(describeLeadSource({ utm_source: "vercel.com" }), "Website / Direct link");
assert.equal(describeLeadSource({}), "Website / Direct link");
assert.equal(describeLeadSource({ utm_source: "google", utm_campaign: "brand" }), "Google Ads · brand");
assert.equal(describeLeadSource({ utm_source: "newsletter" }), "newsletter");
assert.equal(formatIndianMobile("9876543210"), "+91 98765 43210");
assert.equal(formatIndianMobile("12345"), "12345");

// Send: every branch posts JSON to the same webhook; non-2xx is an error.
for (const branch of ["Nallurhalli", "Kannamangala", "Budegere Cross"]) {
  let request;
  await sendPhoenixChatNotification(makeLead({ branch }), { env, fetchImpl: async (url, options) => { request = { url, options }; return { ok: true, status: 200 }; } });
  assert.equal(request.url, env.PHOENIX_CHAT_WEBHOOK_URL);
  assert.match(JSON.parse(request.options.body).cardsV2[0].card.sections[0].widgets[1].textParagraph.text, new RegExp(branch));
}
await assert.rejects(sendPhoenixChatNotification(makeLead(), { env, fetchImpl: async () => ({ ok: false, status: 500 }) }), /status 500/);
await assert.rejects(sendPhoenixChatNotification(makeLead(), { env: { PHOENIX_CHAT_ENABLED: "true" } }), /not configured/);

// Attempt lifecycle with stubbed model writes.
const oldUpdate = db.PhoenixFitness.update;
const oldConsole = console.error;
console.error = () => {};
try {
  let claimed = 1;
  const writes = [];
  db.PhoenixFitness.update = async (values) => { writes.push(values); return [values.chat_notify_status === "sending" ? claimed : 1]; };

  const ok = makeLead();
  assert.equal(await attemptPhoenixFitnessChatNotification(ok, { env, fetchImpl: async () => ({ ok: true, status: 200 }) }), true);
  assert.equal(ok.chat_notify_status, "sent");
  assert.equal(ok.chat_notify_attempts, 1);

  const failing = makeLead({ chat_notify_status: "failed", chat_notify_attempts: 2 });
  assert.equal(await attemptPhoenixFitnessChatNotification(failing, { env, fetchImpl: async () => ({ ok: false, status: 503 }) }), false);
  assert.equal(failing.chat_notify_status, "failed");
  assert.equal(failing.chat_notify_attempts, 3);
  assert.ok(failing.chat_notify_next_attempt_at > new Date());
  // failed -> failed must still be written to the database.
  assert.equal(writes.at(-1).chat_notify_status, "failed");

  // Disabled integration, non-branch leads, and lost leases send nothing.
  let sends = 0;
  const countSend = async () => { sends++; return { ok: true, status: 200 }; };
  assert.equal(await attemptPhoenixFitnessChatNotification(makeLead(), { env: { ...env, PHOENIX_CHAT_ENABLED: "false" }, fetchImpl: countSend }), false);
  assert.equal(await attemptPhoenixFitnessChatNotification(makeLead({ source_provider: WEBSITE_SOURCE }), { env, fetchImpl: countSend }), false);
  claimed = 0;
  assert.equal(await attemptPhoenixFitnessChatNotification(makeLead(), { env, fetchImpl: countSend }), false);
  assert.equal(sends, 0);
} finally {
  db.PhoenixFitness.update = oldUpdate;
  console.error = oldConsole;
}

console.log("Phoenix Fitness Google Chat notification verification passed.");
process.exit(0);
