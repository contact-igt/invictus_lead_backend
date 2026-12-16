import db from "../../database/index.js";
import { assignQuestions } from "./questionBank.js";
import { attemptAssessmentSheetSync } from "./vlsAssessmentSheetSync.service.js";

const err = (status, message) => Object.assign(new Error(message), { status });
const clean = (value) => String(value || "").trim();
const stale = () => err(409, "This assessment has changed. Reload to see your saved progress.");
const checkRevision = (application, revision) => {
  if (revision !== undefined && revision !== application.revision) throw stale();
};
// Best effort and non-blocking: the retry scheduler picks up failures.
const syncSheet = (id) => {
  attemptAssessmentSheetSync(id).catch((error) => console.error(`[VLS Assessment Sheet] ${error.message}`));
};

export const register = async (data, clientId) => {
  const key = clean(data.request_id);
  if (!/^[\da-f-]{36}$/i.test(key)) throw err(400, "A valid request_id is required");
  const existing = await db.VlsAssessmentApplication.findOne({ where: { client_id: clientId, request_id: key } });
  if (existing) return { application: existing, created: false };
  try {
    const application = await db.VlsAssessmentApplication.create({ client_id: clientId, request_id: key, full_name: clean(data.full_name), mobile: clean(data.mobile), email: clean(data.email), professional_status: clean(data.professional_status), learning_objective: clean(data.learning_objective) || null, joining_timeline: clean(data.joining_timeline) || null, wants_advisor_call: data.wants_advisor_call === true, preferred_call_time: data.wants_advisor_call === true ? clean(data.preferred_call_time) : null, contact_consent: data.contact_consent === true, marketing_consent: data.marketing_consent === true, page_key: clean(data.page_key) || "decoding-of-practice", sheet_sync_status: "queued" });
    syncSheet(application.id);
    return { application, created: true };
  } catch (error) {
    if (error.name !== "SequelizeUniqueConstraintError") throw error;
    return { application: await db.VlsAssessmentApplication.findOne({ where: { client_id: clientId, request_id: key } }), created: false };
  }
};

export const resume = async (data, clientId) => {
  const application = await db.VlsAssessmentApplication.findOne({ where: { client_id: clientId, request_id: clean(data.request_id), mobile: clean(data.mobile) } });
  if (!application) throw err(404, "Application not found");
  const answers = await db.VlsAssessmentAnswer.findAll({ where: { application_id: application.id }, order: [["question_slot", "ASC"]] });
  return { application, answers };
};

export const start = async (data, clientId) => {
  const { application } = await resume(data, clientId);
  if (application.assessment_status === "completed") return resume(data, clientId);
  if (!application.assigned_questions) {
    const assigned_questions = assignQuestions(application.page_key);
    if (assigned_questions.length !== 9) throw err(503, "Question bank is unavailable");
    await application.update({ assigned_questions, assessment_status: "in_progress", started_at: new Date(), revision: application.revision + 1 });
  }
  return resume(data, clientId);
};

export const saveAnswer = async (requestId, mobile, data, clientId) => {
  const { application, answers } = await resume({ request_id: requestId, mobile }, clientId);
  if (application.assessment_status === "completed") throw err(409, "Assessment is already completed");
  checkRevision(application, data.revision);
  const assigned = application.assigned_questions;
  if (!assigned) throw err(409, "Assessment questions have not been assigned");

  // A request may save an answer, move to another step (0-9, where 9 is review), or both.
  const hasAnswer = data.selected_answer !== undefined && data.selected_answer !== null;
  const hasStep = data.step !== undefined;
  if (!hasAnswer && !hasStep) throw err(400, "Nothing to save");
  if (hasStep && (!Number.isInteger(data.step) || data.step < 0 || data.step > 9)) throw err(400, "Invalid step");

  let record = null;
  if (hasAnswer) {
    const slot = Number(data.question_slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > 9) throw err(400, "Invalid question slot");
    const question = assigned[slot - 1];
    const answer = clean(data.selected_answer);
    if (!question?.choices?.includes(answer)) throw err(400, "Invalid selected answer");
    record = { application_id: application.id, question_slot: slot, question_id: question.id, question_text: question.prompt, choices: question.choices, selected_answer: answer };
  }
  if (data.step === 9) {
    const answered = new Set(answers.map((item) => item.question_slot));
    if (record) answered.add(record.question_slot);
    if (answered.size !== 9) throw err(422, "Answer all nine questions before review");
  }

  await db.sequelize.transaction(async (transaction) => {
    // Matching on revision stops two simultaneous requests from both applying.
    const [updated] = await db.VlsAssessmentApplication.update(
      {
        current_question: hasStep ? data.step : Math.max(application.current_question, record.question_slot),
        assessment_status: "in_progress",
        started_at: application.started_at || new Date(),
        revision: application.revision + 1,
      },
      { where: { id: application.id, revision: application.revision }, transaction },
    );
    if (!updated) throw stale();
    if (record) await db.VlsAssessmentAnswer.upsert(record, { transaction });
  });
  return resume({ request_id: requestId, mobile }, clientId);
};

export const complete = async (requestId, mobile, clientId, revision) => {
  const { application, answers } = await resume({ request_id: requestId, mobile }, clientId);
  if (application.assessment_status === "completed") return { application, answers, completed: false };
  checkRevision(application, revision);
  if (answers.length !== 9 || answers.some((answer) => !answer.selected_answer)) throw err(422, "Answer all nine questions before submitting");
  const [updated] = await db.VlsAssessmentApplication.update(
    {
      assessment_status: "completed", completed_at: new Date(), revision: application.revision + 1,
      sheet_sync_status: "queued", sheet_sync_attempts: 0, sheet_sync_last_error: null,
    },
    { where: { id: application.id, revision: application.revision } },
  );
  if (!updated) throw stale();
  syncSheet(application.id);
  return { ...(await resume({ request_id: requestId, mobile }, clientId)), completed: true };
};
