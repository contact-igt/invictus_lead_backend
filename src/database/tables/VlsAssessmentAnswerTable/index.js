import { tableName } from "../tableName.js";

export const VlsAssessmentAnswerTable = (Sequelize, sequelize) => sequelize.define(tableName.VLS_ASSESSMENT_ANSWERS, {
  id: { type: Sequelize.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  application_id: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false },
  question_slot: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false },
  question_id: { type: Sequelize.STRING(100), allowNull: false },
  question_text: { type: Sequelize.TEXT, allowNull: false },
  choices: { type: Sequelize.JSON, allowNull: false },
  selected_answer: { type: Sequelize.TEXT, allowNull: true },
}, { tableName: tableName.VLS_ASSESSMENT_ANSWERS, indexes: [{ unique: true, fields: ["application_id", "question_slot"] }] });
