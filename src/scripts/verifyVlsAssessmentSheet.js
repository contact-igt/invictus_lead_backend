// Runs the assessment service and sheet sync against in-memory tables and the
// real Apps Script. No database or Google access.
// Usage: node src/scripts/verifyVlsAssessmentSheet.js
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { Op } from "sequelize";

const token = "t".repeat(32);
process.env.VLS_DOP_ASSESSMENT_SHEET_URL = "https://script.google.com/macros/s/test/exec";
process.env.VLS_DOP_ASSESSMENT_SHEET_TOKEN = token;

// Fake spreadsheet behind the real script.
const rows = [];
const sheet = {
  getLastRow: () => rows.length,
  appendRow: (row) => rows.push([...row, ...Array(27 - row.length).fill("")]),
  getRange: (row, column, height = 1, width = 1) => ({
    getValues: () => rows.slice(row - 1, row - 1 + height).map((r) => r.slice(column - 1, column - 1 + width)),
    getValue: () => rows[row - 1][column - 1],
    setValues(values) { rows[row - 1].splice(column - 1, width, ...values[0]); return { setWrap() {} }; },
    createTextFinder: (text) => ({ matchEntireCell: () => ({ findNext: () => {
      const index = rows.findIndex((r, i) => i >= row - 1 && r[column - 1] === text);
      return index < 0 ? null : { getRow: () => index + 1 };
    } }) }),
  }),
};
const script = runInNewContext(
  readFileSync(new URL("../../../../decoding-of-practice-2/scripts/google-sheet-intake.gs", import.meta.url), "utf8") + "\n({ doPost, ALL_HEADERS })",
  {
    ContentService: { MimeType: {}, createTextOutput: (value) => ({ setMimeType: () => value }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => (key === "INTAKE_TOKEN" ? token : "id") }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush() {} },
    Utilities: {
      DigestAlgorithm: {}, formatDate: () => "now",
      computeDigest: (_, text) => createHash("sha256").update(text).digest(),
      base64EncodeWebSafe: (bytes) => bytes.toString("base64url"),
    },
  },
);
rows.push([...script.ALL_HEADERS]);
let sheetDown = false;
globalThis.fetch = async (_, { body }) => {
  if (sheetDown) return { ok: false, status: 500 };
  const text = script.doPost({ postData: { contents: body } });
  return { ok: true, json: async () => JSON.parse(text) };
};

// In-memory tables.
const { default: db } = await import("../database/index.js");
const matches = (record, where) => Object.entries(where).every(([key, expected]) => {
  if (expected && typeof expected === "object") {
    if (expected[Op.in]) return expected[Op.in].includes(record[key]);
    if (expected[Op.ne]) return record[key] !== expected[Op.ne];
    if (expected[Op.lt] !== undefined) return record[key] < expected[Op.lt];
    if (expected[Op.lte]) return record[key] <= expected[Op.lte];
  }
  return record[key] === expected;
});
const applications = [];
const answers = [];
Object.assign(db.VlsAssessmentApplication, {
  create: async (data) => {
    const record = { id: applications.length + 1, revision: 0, current_question: 0, assessment_status: "registered", sheet_sync_attempts: 0, updatedAt: new Date(), ...data };
    record.update = async (changes) => Object.assign(record, changes);
    applications.push(record);
    return record;
  },
  findOne: async ({ where }) => { const found = applications.find((r) => matches(r, where)); return found ? { ...found } : null; },
  findAll: async ({ where }) => applications.filter((r) => matches(r, where)).map((r) => ({ ...r })),
  update: async (changes, { where }) => {
    const found = applications.filter((r) => matches(r, where));
    found.forEach((r) => Object.assign(r, { updatedAt: new Date() }, changes));
    return [found.length];
  },
});
// start() updates the instance it loaded.
const findOne = db.VlsAssessmentApplication.findOne;
db.VlsAssessmentApplication.findOne = async (query) => {
  const copy = await findOne(query);
  if (copy) copy.update = async (changes) => Object.assign(applications.find((r) => r.id === copy.id), changes);
  return copy;
};
Object.assign(db.VlsAssessmentAnswer, {
  findAll: async ({ where }) => answers.filter((r) => matches(r, where)).sort((a, b) => a.question_slot - b.question_slot),
  upsert: async (data) => {
    const found = answers.find((r) => r.application_id === data.application_id && r.question_slot === data.question_slot);
    if (found) Object.assign(found, data); else answers.push({ ...data });
  },
});
db.sequelize.transaction = async (work) => work({});

const service = await import("../modules/vlsAssessment/vlsAssessment.service.js");
const sync = await import("../modules/vlsAssessment/vlsAssessmentSheetSync.service.js");
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const register = (name, mobile) => service.register({ request_id: randomUUID(), full_name: name, mobile, email: "a@example.com", professional_status: "Law graduate", wants_advisor_call: name === "First Person", preferred_call_time: name === "First Person" ? "2-3" : null, contact_consent: true }, 1);

const first = (await register("First Person", "+919876543210")).application;
const second = (await register("Second Person", "+919876543211")).application;
await settle();
assert.equal(rows.length, 3, "one row per applicant");
assert.deepEqual([applications[0].sheet_sync_status, applications[1].sheet_sync_status], ["synced", "synced"]);

const id = first.request_id;
const mobile = first.mobile;
let state = await service.start({ request_id: id, mobile }, 1);
const save = async (data) => { state = await service.saveAnswer(id, mobile, { revision: state.application.revision, ...data }, 1); };
const choose = (index, choice) => save({ question_slot: index + 1, selected_answer: state.application.assigned_questions[index].choices[choice], step: index });

await choose(0, 0);
assert.equal(state.application.current_question, 0, "choosing stays on the question");
await save({ step: 1 });
assert.equal(state.application.current_question, 1, "Next");
await save({ step: 0 });
assert.equal(state.application.current_question, 0, "Previous");
await choose(0, 1);
assert.equal(answers.length, 1, "editing updates the same answer");
await assert.rejects(save({ step: 9 }), /all nine/);
await assert.rejects(service.saveAnswer(id, mobile, { revision: 0, step: 1 }, 1), /has changed/);
await assert.rejects(service.saveAnswer(id, second.mobile, { step: 1 }, 1), /not found/);
for (let index = 1; index < 9; index++) await choose(index, 0);
await save({ step: 9 });
await save({ step: 2 });
assert.equal(state.application.current_question, 2, "Edit from review");

// Sheet outage at submission, then a successful retry.
sheetDown = true;
await assert.rejects(service.complete(id, mobile, 1, 0), /has changed/);
await service.complete(id, mobile, 1, state.application.revision);
await settle();
assert.equal(applications[0].sheet_sync_status, "failed");
sheetDown = false;
await sync.retryAssessmentSheetSyncs();
assert.equal(applications[0].sheet_sync_status, "failed", "waits before retrying");
applications[0].updatedAt = new Date(Date.now() - 120_000);
await sync.retryAssessmentSheetSyncs();
assert.equal(applications[0].sheet_sync_status, "synced");
assert.equal(rows.length, 3, "retry adds no row");
assert.equal(rows[1][2], "First Person");
assert.match(rows[1][16], /^Question: .+\nSelected answer: /s);
assert.ok(rows[1].slice(16, 25).every(Boolean), "nine answers on the first applicant's row");
assert.deepEqual(rows[1].slice(25), ["Yes", "2:00 PM - 3:00 PM"], "callback preference on the same row");
assert.ok(rows[2].slice(16, 25).every((cell) => cell === ""), "second applicant untouched");
assert.deepEqual(rows[2].slice(25), ["No", ""], "no-call preference on the same row");

// Repeating a request adds nothing: same registration, same submission, extra retries.
const again = await service.register({ request_id: id, full_name: "First Person", mobile }, 1);
assert.equal(again.created, false);
assert.equal((await service.complete(id, mobile, 1)).completed, false);
await Promise.all([1, 2, 3].map(() => sync.attemptAssessmentSheetSync(1)));
await sync.retryAssessmentSheetSyncs();
assert.deepEqual([applications.length, answers.length, rows.length], [2, 9, 3]);

// A resend after a lost reply is accepted without a second row.
applications[0].sheet_sync_status = "queued";
assert.equal(await sync.attemptAssessmentSheetSync(1), true);
assert.equal(rows.length, 3);

// The admin table receives exactly what was saved, on the right applicant.
const admin = await import("../modules/vlsAssessment/vlsAssessmentAdmin.service.js");
db.VlsAssessmentApplication.findAndCountAll = async () => ({
  rows: applications.map((item) => ({ ...item, get: () => ({ ...item }) })), count: applications.length,
});
const listAnswers = db.VlsAssessmentAnswer.findAll;
db.VlsAssessmentAnswer.findAll = async ({ where }) => answers.filter((item) => where.application_id[Op.in].includes(item.application_id));
const listed = (await admin.listApplications({}, 1)).data;
db.VlsAssessmentAnswer.findAll = listAnswers;
assert.deepEqual(listed.map((item) => item.answers.length), [9, 0]);
for (const answer of listed[0].answers) {
  assert.equal(rows[1][15 + answer.question_slot], `Question: ${answer.question_text}\nSelected answer: ${answer.selected_answer}`);
}

// The optional form choices reach their sheet columns.
await service.register({ request_id: randomUUID(), full_name: "Third Person", mobile: "+919876543212", email: "c@example.com", professional_status: "Law graduate", learning_objective: "Improve drafting", joining_timeline: "Upcoming batch", contact_consent: true }, 1);
await settle();
assert.deepEqual(rows[3].slice(11, 13), ["Improve drafting", "Upcoming batch"]);

// Rows from before this change are left alone.
applications[1].sheet_sync_status = "pending";
assert.equal(await sync.attemptAssessmentSheetSync(applications[1].id), false);

console.log("VLS assessment sheet checks passed.");
process.exit(0);
