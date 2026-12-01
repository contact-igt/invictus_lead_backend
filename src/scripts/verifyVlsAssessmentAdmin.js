// Checks that the assessment admin API needs a sign-in, stays inside one client
// and keeps answers out of the list. No database access.
// Usage: node src/scripts/verifyVlsAssessmentAdmin.js
import assert from "node:assert/strict";
import express from "express";
import { Op } from "sequelize";

const { default: db } = await import("../database/index.js");
const service = await import("../modules/vlsAssessment/vlsAssessmentAdmin.service.js");
const { default: router } = await import("../modules/vlsAssessment/vlsAssessment.routes.js");

const queries = [];
Object.assign(db.VlsAssessmentApplication, {
  findAndCountAll: async (query) => { queries.push(query); return { rows: [], count: 0 }; },
  count: async (query) => { queries.push(query); return 0; },
  findOne: async (query) => { queries.push(query); return query.where.client_id === 7 ? { id: 1 } : null; },
  findAll: async (query) => {
    queries.push(query);
    return [{ full_name: "=cmd", mobile: "+919876543210", createdAt: new Date(), answers: [{ question_slot: 1, question_text: "Q \"one\"", selected_answer: "A" }] }];
  },
});
db.VlsAssessmentAnswer.findAll = async (query) => { queries.push(query); return []; };

await service.listApplications({ search: "a%", status: "completed", limit: "5000" }, 7);
const list = queries.at(-1);
assert.equal(list.where.client_id, 7);
assert.equal(list.limit, 100);
assert.ok(!list.include && !list.attributes.includes("assigned_questions"), "assigned questions are not listed");

// Only submitted assessments list their answers, each on its own applicant.
const row = (id, status) => ({ id, assessment_status: status, get: () => ({ id, assessment_status: status }) });
const emptyList = db.VlsAssessmentApplication.findAndCountAll;
db.VlsAssessmentApplication.findAndCountAll = async () => ({ rows: [row(1, "completed"), row(2, "in_progress"), row(3, "completed")], count: 3 });
db.VlsAssessmentAnswer.findAll = async (query) => { queries.push(query); return [{ application_id: 3, question_slot: 1 }, { application_id: 1, question_slot: 1 }]; };
const listed = await service.listApplications({}, 7);
assert.deepEqual(queries.at(-1).where.application_id[Op.in], [1, 3]);
assert.deepEqual(listed.data.map((item) => item.answers.map((answer) => answer.application_id)), [[1], [], [3]]);
db.VlsAssessmentApplication.findAndCountAll = emptyList;
db.VlsAssessmentAnswer.findAll = async (query) => { queries.push(query); return []; };

await service.getSummary({}, 7);
assert.ok(queries.slice(-3).every((query) => query.where[Op.and][0].client_id === 7), "summary stays inside the client");

await service.getApplication(1, 7);
assert.deepEqual(queries.at(-1).order, [["question_slot", "ASC"]]);
await assert.rejects(service.getApplication(1, 8), /not found/);

const report = await service.exportApplications({}, 7);
assert.equal(queries.at(-1).where.client_id, 7);
assert.match(report.body, /"'=cmd"/, "spreadsheet formulas are neutralised");
assert.match(report.body, /"Q ""one""","A"/);

// Delete removes one application and its answers, only inside the client.
const removed = [];
db.sequelize.transaction = async (work) => work({});
db.VlsAssessmentApplication.destroy = async (query) => removed.push(["application", query.where]);
db.VlsAssessmentAnswer.destroy = async (query) => removed.push(["answers", query.where]);
await assert.rejects(service.deleteApplication(1, 8), /not found/);
assert.equal(removed.length, 0);
await service.deleteApplication(1, 7);
assert.deepEqual(removed, [["answers", { application_id: 1 }], ["application", { id: 1, client_id: 7 }]]);

// Every admin route rejects a request without a token.
const app = express();
app.use("/api", router);
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
for (const path of ["/admin", "/admin/summary", "/admin/export", "/admin/1"]) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`);
  assert.ok([401, 403].includes(response.status), `${path} returned ${response.status}`);
}
const unsigned = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/1`, { method: "DELETE" });
assert.ok([401, 403].includes(unsigned.status), `DELETE returned ${unsigned.status}`);
server.close();

console.log("VLS assessment admin checks passed.");
