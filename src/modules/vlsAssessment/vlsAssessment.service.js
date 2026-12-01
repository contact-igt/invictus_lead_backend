import db from "../../database/index.js";
import { assignQuestions } from "./questionBank.js";

const err = (status, message) => Object.assign(new Error(message), { status });
const clean = (value) => String(value || "").trim();

export const register = async (data, clientId) => {
  const key = clean(data.request_id);
  if (!/^[\da-f-]{36}$/i.test(key)) throw err(400, "A valid request_id is required");
  const existing = await db.VlsAssessmentApplication.findOne({ where: { client_id: clientId, request_id: key } });
  if (existing) return { application: existing, created: false };
  try {
    const application = await db.VlsAssessmentApplication.create({ client_id: clientId, request_id: key, full_name: clean(data.full_name), mobile: clean(data.mobile), email: clean(data.email), professional_status: clean(data.professional_status), learning_objective: clean(data.learning_objective) || null, joining_timeline: clean(data.joining_timeline) || null, contact_consent: data.contact_consent === true, marketing_consent: data.marketing_consent === true, page_key: clean(data.page_key) || "decoding-of-practice" });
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
    const assigned_questions = assignQuestions();
    if (assigned_questions.length !== 9) throw err(503, "Question bank is unavailable");
    await application.update({ assigned_questions, assessment_status: "in_progress", started_at: new Date(), revision: application.revision + 1 });
  }
  return resume(data, clientId);
};

export const saveAnswer = async (requestId, mobile, data, clientId) => {
  const { application } = await resume({ request_id: requestId, mobile }, clientId);
  if (application.assessment_status === "completed") throw err(409, "Assessment is already completed");
  const slot = Number(data.question_slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > 9) throw err(400, "Invalid question slot");
  const assigned = application.assigned_questions || [];
  const question = assigned[slot - 1];
  if (!question) throw err(409, "Assessment questions have not been assigned");
  const answer = clean(data.selected_answer);
  if (!question.choices?.includes(answer)) throw err(400, "Invalid selected answer");
  await db.VlsAssessmentAnswer.upsert({ application_id: application.id, question_slot: slot, question_id: question.id, question_text: question.prompt, choices: question.choices, selected_answer: answer });
  await application.update({ current_question: Math.max(application.current_question, slot), assessment_status: "in_progress", started_at: application.started_at || new Date(), revision: application.revision + 1 });
  return resume({ request_id: requestId, mobile }, clientId);
};

export const complete = async (requestId, mobile, clientId) => {
  const { application, answers } = await resume({ request_id: requestId, mobile }, clientId);
  if (application.assessment_status === "completed") return { application, answers, completed: false };
  if (answers.length !== 9 || answers.some((answer) => !answer.selected_answer)) throw err(422, "Answer all nine questions before submitting");
  await application.update({ assessment_status: "completed", completed_at: new Date(), revision: application.revision + 1 });
  return { application, answers, completed: true };
};
