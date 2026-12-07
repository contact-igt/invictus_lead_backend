import { BRANCH_LANDING_SOURCE, FRANCHISE_LANDING_SOURCE } from "./phoenixFitnessSources.js";
import express from "express";
import Joi from "joi";
import {
  exportPhoenixFitnessLeads,
  getPhoenixFitnessLeads,
  getPhoenixFitnessSummaryMetrics,
  getPhoenixFitnessLead,
  registerPhoenixFitnessPublicLead,
  createPhoenixFitnessLeadRecord,
  updatePhoenixFitnessLeadRecord,
  deletePhoenixFitnessLeadRecord,
} from "./phoenixFitness.controller.js";
import {
  authenticateToken,
  authorizeManagementRole,
} from "../../middlewares/auth/authMiddlewares.js";
import { resolvePublicTenantForModule } from "../../middlewares/auth/publicTenantMiddleware.js";
import { attachTenantContext } from "../../middlewares/auth/tenantMiddleware.js";
import {
  validatePhoenixFitnessCreate,
  validatePhoenixFitnessPublicCreate,
  validatePhoenixFitnessUpdate,
  validatePhoenixFitnessId,
  validatePhoenixFitnessList,
  validatePhoenixFitnessExport,
  validatePhoenixFitnessContext,
} from "../../middlewares/validation/phoenixFitnessValidation.js";

import { phoenixWebsiteSchema } from "./phoenixFitnessWebsite.validation.js";
import { createPhoenixFitnessWebsiteLead } from "./phoenixFitnessWebsite.service.js";

const router = express.Router();
const registerWebsiteLead = (options = {}) => async (req, res, next) => {
  const { error, value } = phoenixWebsiteSchema.validate(req.body, { abortEarly: false });
  if (error) return res.status(400).json({ success: false, message: "Invalid website enquiry", details: error.details.map((item) => item.message) });
  try {
    const result = await createPhoenixFitnessWebsiteLead(value, req.publicTenantId, options);
    return res.status(result.duplicate ? 200 : 201).json({ success: true, ...result });
  } catch (error) { return next(error); }
};

const branchLeadSchema = Joi.object({
  requestId: Joi.string().guid({ version: "uuidv4" }).required(),
  name: Joi.string().trim().min(2).max(150).required(),
  email: Joi.string().trim().email().max(254).allow("").optional(),
  mobile_number: Joi.string().pattern(/^\+91\d{10}$/).required(),
  branch: Joi.string().valid("Nallurhalli", "Kannamangala", "Budegere Cross").required(),
  ...Object.fromEntries(
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"]
      .map((field) => [field, Joi.string().trim().max(500).allow("").optional()]),
  ),
}).unknown(false).required();

router.post("/branch/register", resolvePublicTenantForModule("phoenix_fitness"), async (req, res, next) => {
  const { error, value } = branchLeadSchema.validate(req.body);
  if (error) return res.status(400).json({ success: false, message: "Invalid branch enquiry." });
  const { requestId, mobile_number, ...data } = value;
  try {
    const result = await createPhoenixFitnessWebsiteLead(
      { requestId, formType: "Free Trial", data: { ...data, utm_source: data.utm_source?.slice(0, 255), phone: mobile_number } },
      req.publicTenantId,
      { sourceProvider: BRANCH_LANDING_SOURCE },
    );
    return res.status(result.duplicate ? 200 : 201).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
});

router.post("/website/register", resolvePublicTenantForModule("phoenix_fitness"), registerWebsiteLead());
router.post(
  "/franchise/register",
  resolvePublicTenantForModule("phoenix_fitness"),
  (req, res, next) => req.body?.formType === "Franchise Enquiry"
    ? next()
    : res.status(400).json({ success: false, message: "Expected Franchise Enquiry" }),
  registerWebsiteLead({ sourceProvider: FRANCHISE_LANDING_SOURCE }),
);

router.post(
  "/register",
  resolvePublicTenantForModule("phoenix_fitness"),
  validatePhoenixFitnessPublicCreate,
  registerPhoenixFitnessPublicLead,
);

router.use(authenticateToken);
router.use(attachTenantContext);

router.get(
  "/summary",
  validatePhoenixFitnessContext,
  getPhoenixFitnessSummaryMetrics,
);
router.get("/export", validatePhoenixFitnessExport, exportPhoenixFitnessLeads);
router.get("/", validatePhoenixFitnessList, getPhoenixFitnessLeads);
router.get(
  "/:id",
  validatePhoenixFitnessId,
  validatePhoenixFitnessContext,
  getPhoenixFitnessLead,
);
router.post(
  "/",
  validatePhoenixFitnessContext,
  validatePhoenixFitnessCreate,
  createPhoenixFitnessLeadRecord,
);
router.patch(
  "/:id",
  validatePhoenixFitnessId,
  validatePhoenixFitnessContext,
  validatePhoenixFitnessUpdate,
  updatePhoenixFitnessLeadRecord,
);
router.delete(
  "/:id",
  authorizeManagementRole,
  validatePhoenixFitnessId,
  validatePhoenixFitnessContext,
  deletePhoenixFitnessLeadRecord,
);

export default router;
