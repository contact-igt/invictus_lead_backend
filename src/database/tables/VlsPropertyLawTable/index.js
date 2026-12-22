import { tableName } from "../tableName.js";

export const vlsPropertyLawTable = (Sequelize, sequelize) => {
  return sequelize.define(tableName.VLSLAWPROPERTY, {
    client_id: {
      type: Sequelize.INTEGER,
      allowNull: false,
      references: {
        model: tableName.CLIENTS,
        key: "id",
      },
    },

    name: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    mobile: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    email: {
      type: Sequelize.STRING,
      allowNull: true,
      validate: {
        isEmail: true,
      },
    },

    program_type: { type: Sequelize.STRING(30), allowNull: false, defaultValue: "Course" },
    years_of_practice: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    professional_status: { type: Sequelize.STRING(100), allowNull: true },
    advisor_call_requested: { type: Sequelize.STRING(10), allowNull: true },
    preferred_call_time: { type: Sequelize.STRING(50), allowNull: true },

    amount: {
      type: Sequelize.DECIMAL(10, 2),
      allowNull: true,
    },

    programm_date: {
      type: Sequelize.STRING(100),
      allowNull: true,
    },

    registered_date: {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.NOW,
    },

    razorpay_order_id: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    razorpay_payment_id: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    razorpay_signature: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    payment_status: {
      type: Sequelize.STRING(50),
      allowNull: true,
    },

    assessment_answers: {
      type: Sequelize.JSON,
      allowNull: true,
      get() {
        const stored = this.getDataValue("assessment_answers");
        if (typeof stored !== "string") return stored;
        try {
          return JSON.parse(stored);
        } catch {
          return null;
        }
      },
    },
    assessment_score: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
    assessment_total: { type: Sequelize.INTEGER.UNSIGNED, allowNull: true },
    sheet_sync_status: { type: Sequelize.STRING(20), allowNull: false, defaultValue: "pending" },
    sheet_sync_attempts: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    sheet_sync_last_error: { type: Sequelize.TEXT, allowNull: true },
    sheet_synced_at: { type: Sequelize.DATE, allowNull: true },
    sheet_sync_next_attempt_at: { type: Sequelize.DATE, allowNull: true },

    page_name: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    ip_address: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    utm_source: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    utm_medium: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    utm_campaign: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    utm_term: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    utm_content: {
      type: Sequelize.STRING,
      allowNull: true,
    },

    createdAt: {
      type: "TIMESTAMP",
      defaultValue: sequelize.literal("CURRENT_TIMESTAMP"),
      allowNull: false,
      field: "created_at",
    },

    updatedAt: {
      type: "TIMESTAMP",
      defaultValue: sequelize.literal("CURRENT_TIMESTAMP"),
      allowNull: false,
      field: "updated_at",
    },
  });
};
