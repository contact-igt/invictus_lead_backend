import express from "express";
import { resolvePublicTenantForModule } from "../../middlewares/auth/publicTenantMiddleware.js";
import { register, resume, start, saveAnswer, complete } from "./vlsAssessment.controller.js";
import adminRouter from "./vlsAssessmentAdmin.routes.js";
const router = express.Router();
// Signed-in admin routes must stay above the public tenant middleware.
router.use("/admin", adminRouter);
router.use(resolvePublicTenantForModule("vls_law"));
router.post("/register", register);
router.post("/resume", resume);
router.post("/start", start);
router.put("/:requestId/answers", saveAnswer);
router.post("/:requestId/complete", complete);
export default router;
