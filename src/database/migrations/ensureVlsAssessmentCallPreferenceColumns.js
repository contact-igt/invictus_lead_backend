import db from "../index.js";
import { tableName } from "../tables/tableName.js";

export const ensureVlsAssessmentCallPreferenceColumns = async () => {
  const queryInterface = db.sequelize.getQueryInterface();
  let columns;
  try { columns = await queryInterface.describeTable(tableName.VLS_ASSESSMENT_APPLICATIONS); }
  catch (error) {
    if (/doesn't exist|no such table|no description found/i.test(error.message)) return;
    throw error;
  }
  if (!columns.wants_advisor_call) await queryInterface.addColumn(tableName.VLS_ASSESSMENT_APPLICATIONS, "wants_advisor_call", { type: db.Sequelize.BOOLEAN, allowNull: false, defaultValue: false });
  if (!columns.preferred_call_time) await queryInterface.addColumn(tableName.VLS_ASSESSMENT_APPLICATIONS, "preferred_call_time", { type: db.Sequelize.STRING(8), allowNull: true });
};
