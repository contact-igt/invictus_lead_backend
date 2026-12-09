import { tableName } from "../tableName.js";

export const VlsAssessmentApplicationTable = (Sequelize, sequelize) => sequelize.define(tableName.VLS_ASSESSMENT_APPLICATIONS, {
  id: { type: Sequelize.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  client_id: { type: Sequelize.INTEGER, allowNull: false },
  request_id: { type: Sequelize.UUID, allowNull: false },
  full_name: { type: Sequelize.STRING(100), allowNull: false },
  mobile: { type: Sequelize.STRING(20), allowNull: false },
  email: { type: Sequelize.STRING(254), allowNull: false },
  professional_status: { type: Sequelize.STRING(100), allowNull: false },
  learning_objective: { type: Sequelize.STRING(160), allowNull: true },
  joining_timeline: { type: Sequelize.STRING(100), allowNull: true },
  wants_advisor_call: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
  preferred_call_time: { type: Sequelize.STRING(8), allowNull: true },
  contact_consent: { type: Sequelize.BOOLEAN, allowNull: false },
  marketing_consent: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
  page_key: { type: Sequelize.STRING(100), allowNull: false, defaultValue: "decoding-of-practice" },
  assigned_questions: {
    type: Sequelize.JSON,
    allowNull: true,
    // MariaDB returns JSON columns as text.
    get() {
      const stored = this.getDataValue("assigned_questions");
      return typeof stored === "string" ? JSON.parse(stored) : stored;
    },
  },
  current_question: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  assessment_status: { type: Sequelize.STRING(32), allowNull: false, defaultValue: "registered" },
  started_at: { type: Sequelize.DATE, allowNull: true },
  completed_at: { type: Sequelize.DATE, allowNull: true },
  revision: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  sheet_sync_status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: "pending" },
  sheet_sync_attempts: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  sheet_sync_last_error: { type: Sequelize.TEXT, allowNull: true },
  sheet_synced_at: { type: Sequelize.DATE, allowNull: true },
}, { tableName: tableName.VLS_ASSESSMENT_APPLICATIONS, indexes: [
  { unique: true, fields: ["client_id", "request_id"] }, { fields: ["client_id", "mobile"] }, { fields: ["sheet_sync_status"] },
] });
