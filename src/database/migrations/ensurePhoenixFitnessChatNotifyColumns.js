import db from "../index.js";

// Additive only. Existing rows get chat_notify_status="skipped" via the column
// default, so enabling the Google Chat webhook never replays historical leads.
export const ensurePhoenixFitnessChatNotifyColumns = async () => {
  const q = db.sequelize.getQueryInterface();
  const table = "phoenix_fitness_leads";
  const tables = await q.showAllTables();
  if (!tables.some((item) => (typeof item === "string" ? item : item.tableName) === table)) return;
  const columns = await q.describeTable(table);
  const fields = {
    chat_notify_status: { type: db.Sequelize.STRING(16), allowNull: false, defaultValue: "skipped" },
    chat_notify_attempts: { type: db.Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    chat_notify_last_error: { type: db.Sequelize.TEXT, allowNull: true },
    chat_notified_at: { type: db.Sequelize.DATE, allowNull: true },
    chat_notify_next_attempt_at: { type: db.Sequelize.DATE, allowNull: true },
  };
  for (const [name, definition] of Object.entries(fields)) {
    if (!Object.hasOwn(columns, name)) await q.addColumn(table, name, definition);
  }
  const indexes = await q.showIndex(table);
  if (!indexes.some((index) => index.name === "idx_phoenix_fitness_chat_notify")) {
    await q.addIndex(table, ["chat_notify_status", "chat_notify_next_attempt_at"], { name: "idx_phoenix_fitness_chat_notify" });
  }
};

export default ensurePhoenixFitnessChatNotifyColumns;
