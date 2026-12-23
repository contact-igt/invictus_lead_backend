import express from "express";
import Joi from "joi";
import {
  registerPropertyLawHandler,
  savePropertyLawAssessmentHandler,
  createPropertyLawAdminHandler,
  updatePropertyLawHandler,
  getPropertyLawHandler,
  getPropertyLawByIdHandler,
  deletePropertyLawHandler,
} from "./propertyLaw.controller.js";
import { resolvePublicTenantForModule } from "../../../middlewares/auth/publicTenantMiddleware.js";
import { authenticateToken } from "../../../middlewares/auth/authMiddlewares.js";
import { attachTenantContext } from "../../../middlewares/auth/tenantMiddleware.js";
import { scopeSuperAdminToClient } from "../../../middlewares/auth/clientContextMiddleware.js";
import { validatePropertyLawRegistration } from "../../../middlewares/validation/propertyLawValidation.js";

const router = express.Router();

// ── Public: Landing page form submission after Razorpay payment ───────────────
router.post(
  "/register",
  resolvePublicTenantForModule("vls_law"),
  (req, res, next) => {
    if (!req.body?.registration_id) {
      return validatePropertyLawRegistration(req, res, () => registerPropertyLawHandler(req, res, next));
    }

    const { error, value } = Joi.object({
      registration_id: Joi.number().integer().positive().required(),
      mobile: Joi.string().trim().required(),
      assessment_answers: Joi.array().items(Joi.object({
        question_id: Joi.string().trim().required(),
        question_text: Joi.string().trim().required(),
        selected_option_id: Joi.string().trim().required(),
        selected_answer: Joi.string().trim().required(),
      }).unknown(false)).length(8).required(),
      assessment_score: Joi.number().integer().min(0).required(),
      assessment_total: Joi.number().integer().valid(8).required(),
    }).validate(req.body, { abortEarly: false, stripUnknown: true });

    if (error) {
      return res.status(400).json({
        message: "Validation error",
        details: error.details.map((item) => item.message),
      });
    }
    req.body = value;
    return savePropertyLawAssessmentHandler(req, res, next);
  },
);
router.post("/:id/assessment", resolvePublicTenantForModule("vls_law"), (req, res, next) => {
  const { error, value } = Joi.object({
    mobile: Joi.string().trim().required(),
    assessment_answers: Joi.array().items(Joi.object({
      question_id: Joi.string().trim().required(),
      question_text: Joi.string().trim().required(),
      selected_option_id: Joi.string().trim().required(),
      selected_answer: Joi.string().trim().required(),
    }).unknown(false)).min(1).required(),
    assessment_score: Joi.number().integer().min(0).required(),
    assessment_total: Joi.number().integer().min(1).required(),
  }).validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ message: "Validation error", details: error.details.map((item) => item.message) });
  req.body = value;
  return savePropertyLawAssessmentHandler(req, res, next);
});

// ── Protected: Admin CRUD ─────────────────────────────────────────────────────
router.use(authenticateToken, attachTenantContext, scopeSuperAdminToClient("vls_law"));
router.get("/", getPropertyLawHandler);
router.get("/:id", getPropertyLawByIdHandler);
router.post("/", validatePropertyLawRegistration, createPropertyLawAdminHandler);
router.patch("/:id", updatePropertyLawHandler);
router.delete("/:id", deletePropertyLawHandler);

export default router;
