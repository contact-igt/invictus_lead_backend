import express from "express";
import { authenticateToken } from "../../middlewares/auth/authMiddlewares.js";
import { attachTenantContext } from "../../middlewares/auth/tenantMiddleware.js";
import { scopeSuperAdminToClient } from "../../middlewares/auth/clientContextMiddleware.js";
import * as service from "./vlsAssessmentAdmin.service.js";

const handle = (fn) => async (req, res, next) => { try { await fn(req, res); } catch (error) { next(error); } };
const router = express.Router();

router.use(authenticateToken, attachTenantContext, scopeSuperAdminToClient("vls_law"));

router.get("/summary", handle(async (req, res) => {
  res.json({ success: true, data: await service.getSummary(req.query, req.tenant.id) });
}));
router.get("/export", handle(async (req, res) => {
  const report = await service.exportApplications(req.query, req.tenant.id);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
  res.send(report.body);
}));
router.get("/", handle(async (req, res) => {
  res.json({ success: true, ...(await service.listApplications(req.query, req.tenant.id)) });
}));
router.get("/:id", handle(async (req, res) => {
  res.json({ success: true, data: await service.getApplication(req.params.id, req.tenant.id) });
}));
router.delete("/:id", handle(async (req, res) => {
  await service.deleteApplication(req.params.id, req.tenant.id);
  res.json({ success: true });
}));

export default router;
