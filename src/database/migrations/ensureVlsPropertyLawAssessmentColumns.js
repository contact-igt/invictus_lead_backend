import db from "../index.js";
import { tableName } from "../tables/tableName.js";

export const ensureVlsPropertyLawAssessmentColumns = async () => {
  const queryInterface = db.sequelize.getQueryInterface();
  const table = tableName.VLSLAWPROPERTY;
  const columns = await queryInterface.describeTable(table);
  const programTypeColumnWasMissing = !columns.program_type;
  const definitions = {
    assessment_answers: { type: db.Sequelize.JSON, allowNull: true },
    assessment_score: { type: db.Sequelize.INTEGER.UNSIGNED, allowNull: true },
    assessment_total: { type: db.Sequelize.INTEGER.UNSIGNED, allowNull: true },
    professional_status: { type: db.Sequelize.STRING(100), allowNull: true },
    advisor_call_requested: { type: db.Sequelize.STRING(10), allowNull: true },
    preferred_call_time: { type: db.Sequelize.STRING(50), allowNull: true },
    program_type: { type: db.Sequelize.STRING(30), allowNull: false, defaultValue: "Course" },
    sheet_sync_status: { type: db.Sequelize.STRING(20), allowNull: false, defaultValue: "pending" },
    sheet_sync_attempts: { type: db.Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    sheet_sync_last_error: { type: db.Sequelize.TEXT, allowNull: true },
    sheet_synced_at: { type: db.Sequelize.DATE, allowNull: true },
    sheet_sync_next_attempt_at: { type: db.Sequelize.DATE, allowNull: true },
  };

  for (const [column, definition] of Object.entries(definitions)) {
    if (!columns[column]) await queryInterface.addColumn(table, column, definition);
  }

  // This helper runs on startup. Preserve historical row statuses while
  // ensuring future inserts are queued for the sheet sync worker.
  if (columns.sheet_sync_status?.defaultValue !== "pending") {
    await queryInterface.changeColumn(table, "sheet_sync_status", definitions.sheet_sync_status);
  }

  if (programTypeColumnWasMissing) {
    await queryInterface.bulkUpdate(table, { program_type: "Masterclass" }, {});
  } else {
    await db.VlsPropertyLaw.update(
      { program_type: "Masterclass" },
      { where: { program_type: null } },
    );
  }
};

export default ensureVlsPropertyLawAssessmentColumns;
