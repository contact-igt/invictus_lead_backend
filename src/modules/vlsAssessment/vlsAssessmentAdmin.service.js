import { Op } from "sequelize";
import db from "../../database/index.js";
import { formatAppDateTime, formatAppFileDate, getInclusiveDateRange, getTodayBounds } from "../../utils/dateTime.js";
import { escapeCsvValue } from "../../utils/csv.js";

const STATUSES = ["registered", "in_progress", "completed"];
const CALL_TIME_LABELS = { "10-11": "10:00 AM - 11:00 AM", "11-12": "11:00 AM - 12:00 PM", "12-1": "12:00 PM - 1:00 PM", "1-2": "1:00 PM - 2:00 PM", "2-3": "2:00 PM - 3:00 PM", "3-4": "3:00 PM - 4:00 PM", "4-5": "4:00 PM - 5:00 PM", "5-6": "5:00 PM - 6:00 PM", "6-7": "6:00 PM - 7:00 PM" };
const LIST_FIELDS = [
  "id", "request_id", "full_name", "mobile", "email", "professional_status", "learning_objective", "joining_timeline",
  "wants_advisor_call", "preferred_call_time", "contact_consent", "marketing_consent", "assessment_status", "current_question", "started_at", "completed_at",
  "sheet_sync_status", "createdAt", "page_key",
];

const positive = (value, fallback, max) => {
  const number = Number.parseInt(value, 10);
  return number > 0 ? Math.min(number, max) : fallback;
};

// Every query is limited to the signed-in (or super-admin selected) client.
const buildWhere = (query, clientId) => {
  const where = { client_id: clientId };
  if (["decoding-of-practice", "criminal-judge"].includes(query.page_key)) where.page_key = query.page_key;
  const search = String(query.search || "").trim().slice(0, 100);
  if (search) {
    const like = { [Op.like]: `%${search.replace(/[\\%_]/g, "\\$&")}%` };
    where[Op.or] = [{ full_name: like }, { mobile: like }, { email: like }];
  }
  if (STATUSES.includes(query.status)) where.assessment_status = query.status;
  const { start, end } = getInclusiveDateRange(query.registered_start_date, query.registered_end_date);
  if (start || end) where.createdAt = { ...(start && { [Op.gte]: start }), ...(end && { [Op.lte]: end }) };
  return where;
};

export const listApplications = async (query, clientId) => {
  const page = positive(query.page, 1, 100_000);
  const limit = positive(query.limit, 20, 100);
  const { rows, count } = await db.VlsAssessmentApplication.findAndCountAll({
    where: buildWhere(query, clientId),
    attributes: LIST_FIELDS,
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });
  // Answers are listed only for submitted assessments.
  const completedIds = rows.filter((row) => row.assessment_status === "completed").map((row) => row.id);
  const answers = completedIds.length
    ? await db.VlsAssessmentAnswer.findAll({
      where: { application_id: { [Op.in]: completedIds } },
      attributes: ["application_id", "question_slot", "question_text", "selected_answer"],
    })
    : [];
  const data = rows.map((row) => ({
    ...row.get({ plain: true }),
    answers: answers.filter((answer) => answer.application_id === row.id),
  }));
  return { data, pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) } };
};

export const getSummary = async (query, clientId) => {
  const where = buildWhere(query, clientId);
  const count = (extra) => db.VlsAssessmentApplication.count({ where: { [Op.and]: [where, extra] } });
  const [total, today, completed] = await Promise.all([
    count({}),
    count({ createdAt: { [Op.gte]: getTodayBounds().start } }),
    count({ assessment_status: "completed" }),
  ]);
  return { total_registrations: total, today_registrations: today, completed_assessments: completed, pending_assessments: total - completed };
};

export const getApplication = async (id, clientId) => {
  const application = await db.VlsAssessmentApplication.findOne({ where: { id, client_id: clientId }, attributes: LIST_FIELDS });
  if (!application) throw Object.assign(new Error("Application not found"), { status: 404 });
  const answers = await db.VlsAssessmentAnswer.findAll({
    where: { application_id: application.id },
    attributes: ["question_slot", "question_text", "selected_answer"],
    order: [["question_slot", "ASC"]],
  });
  return { application, answers };
};

export const deleteApplication = async (id, clientId) => {
  await db.sequelize.transaction(async (transaction) => {
    const application = await db.VlsAssessmentApplication.findOne({ where: { id, client_id: clientId }, attributes: ["id"], transaction });
    if (!application) throw Object.assign(new Error("Application not found"), { status: 404 });
    await db.VlsAssessmentAnswer.destroy({ where: { application_id: application.id }, transaction });
    await db.VlsAssessmentApplication.destroy({ where: { id: application.id, client_id: clientId }, transaction });
  });
};

export const exportApplications =async (query, clientId) => {
  const applications = await db.VlsAssessmentApplication.findAll({
    where: buildWhere(query, clientId),
    attributes: LIST_FIELDS,
    include: [{ model: db.VlsAssessmentAnswer, as: "answers", attributes: ["question_slot", "question_text", "selected_answer"] }],
    order: [["createdAt", "DESC"]],
  });
  const slots = Array.from({ length: 9 }, (_, index) => index + 1);
  const header = [
    "S.No", "Name", "Mobile", "Email", "Professional Status", "Learning Objective", "Joining Timeline",
    "Advisor Call", "Preferred Call Time", "Marketing Consent", "Assessment Status", "Registered At", "Completed At",
    ...slots.flatMap(() => ["Question", "Answer"]),
  ];
  const lines = applications.map((application, index) => [
    index + 1, application.full_name, application.mobile, application.email, application.professional_status,
    application.learning_objective, application.joining_timeline, application.wants_advisor_call ? "Yes" : "No", CALL_TIME_LABELS[application.preferred_call_time] || "", application.marketing_consent ? "Yes" : "No",
    application.assessment_status, formatAppDateTime(application.createdAt), formatAppDateTime(application.completed_at),
    ...slots.flatMap((slot) => {
      const answer = application.answers.find((item) => item.question_slot === slot);
      return [answer?.question_text, answer?.selected_answer];
    }),
  ]);
  return {
    filename: `${query.page_key === "criminal-judge" ? "criminal-judge" : "decoding-of-practice-2"}-${formatAppFileDate()}.csv`,
    // The byte order mark lets Excel read non-English text correctly.
    body: "﻿" + [header, ...lines].map((line) => line.map(escapeCsvValue).join(",")).join("\r\n"),
  };
};
