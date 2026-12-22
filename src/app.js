import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import ServerEnvironmentConfig from "./config/server.config.js";
import db from "./database/index.js";
import AuthRouter from "./modules/auth/auth.routes.js";
import UsersRouter from "./modules/users/users.routes.js";
import ClientRouter from "./modules/client/client.routes.js";
import DynamicRouter from "./modules/dynamic/dynamic.routes.js";
import PixelEyeRouter from "./modules/pixelEye/pixelEye.routes.js";
import PixelEyeWebsiteLeadRouter from "./modules/pixelEyeWebsiteLeads/pixelEyeWebsiteLead.routes.js";
import PixelEyeWebhookRouter from "./modules/pixelEye/webhook/pixelEyeWebhook.routes.js";
import { startPixelEyeScheduler } from "./modules/pixelEye/pixelEyeScheduler.js";
import { startPixelEyeFollowUpComplianceScheduler } from "./modules/pixelEye/pixelEyeFollowUpComplianceScheduler.js";
import PropertyLawRouter from "./modules/vls/propertyLaw/propertyLaw.routes.js";
import FamilyLawRouter from "./modules/vls/familyLaw/familyLaw.routes.js";
import VlsAibeRouter from "./modules/vls/vlsAibe/vlsAibe.routes.js";
import AaravEyeCareRouter from "./modules/aaravEyeCare/aaravEyeCare.routes.js";
import AntardrashtiNetralayaRouter from "./modules/antardrashtiNetralaya/antardrashtiNetralaya.routes.js";
import RioRouter from "./modules/rio/rio.routes.js";
import RioVaccineChartRouter from "./modules/rioVaccineChart/rioVaccineChart.routes.js";
import VlsMactMasterClassRouter from "./modules/vlsMactMasterClass/vlsMactMasterClass.routes.js";
import VlsConstitutionalBootcampRouter from "./modules/vlsConstitutionalBootcamp/vlsConstitutionalBootcamp.routes.js";
import VlsLawPracticeRouter from "./modules/vlsLawPractice/vlsLawPractice.routes.js";
import VlsConsumerProtectionLawMasterClassRouter from "./modules/vlsConsumerProtectionLawMasterClass/vlsConsumerProtectionLawMasterClass.routes.js";
import VlsDopAiAssistedRouter from "./modules/vls/vlsDopAiAssisted/vlsDopAiAssisted.routes.js";
import VlsAiForAdvocatesRouter from "./modules/vls/vlsAiForAdvocates/vlsAiForAdvocates.routes.js";
import VlsTaxationLawRouter from "./modules/vlsTaxationLaw/vlsTaxationLaw.routes.js";
import VlsBusinessLawRouter from "./modules/vlsBusinessLaw/vlsBusinessLaw.routes.js";
import VlsEconomicLawsRouter from "./modules/vlsEconomicLaws/vlsEconomicLaws.routes.js";
import VlsContactRouter from "./modules/vls/vlsContact/vlsContact.routes.js";
import VlsCourseDetailsRouter from "./modules/vls/vlsCourseDetails/vlsCourseDetails.routes.js";
import VlsAssessmentRouter from "./modules/vlsAssessment/vlsAssessment.routes.js";
import { startVlsAssessmentSheetSyncScheduler } from "./modules/vlsAssessment/vlsAssessmentSheetSync.service.js";
import { startVlsSheetSyncScheduler } from "./modules/vls/vlsSheetSync.service.js";
import { ensurePixelEyeLeadStateCurrentDayColumn } from "./database/migrations/ensurePixelEyeLeadStateCurrentDay.js";
import { ensurePixelEyeLeadStateLeadIdColumn } from "./database/migrations/ensurePixelEyeLeadStateLeadId.js";
import { ensurePixelEyeLeadStateCompletionSourceColumn } from "./database/migrations/ensurePixelEyeLeadStateCompletionSource.js";
import { ensurePixelEyeLeadStateScheduleTypes } from "./database/migrations/ensurePixelEyeLeadStateScheduleTypeManual.js";
import { ensurePixelEyeStatusEnums } from "./database/migrations/ensurePixelEyeDnpStatusEnums.js";
import { ensurePixelEyeFollowUpHistoryTable } from "./database/migrations/ensurePixelEyeFollowUpHistoryTable.js";
import { ensurePixelEyeCallLogTable } from "./database/migrations/ensurePixelEyeCallLogTable.js";
import { ensurePixelEyeFollowUpCallComplianceTable } from "./database/migrations/ensurePixelEyeFollowUpCallComplianceTable.js";
import { ensurePixelEyePhoneNormalization } from "./database/migrations/ensurePixelEyePhoneNormalization.js";
import ensureAddFollowUpHistoryMetadataColumn from "./database/migrations/ensureAddFollowUpHistoryMetadataColumn.js";
import { ensurePixelEyeLeadNotesColumn } from "./database/migrations/ensurePixelEyeLeadNotesColumn.js";
import { ensureVlsPaymentStatusColumns } from "./database/migrations/ensureVlsPaymentStatusColumns.js";
import { ensureVlsConstitutionalBootcampColumns } from "./database/migrations/ensureVlsConstitutionalBootcampColumns.js";
import { ensureVlsDopAiAssistedColumns } from "./database/migrations/ensureVlsDopAiAssistedColumns.js";
<<<<<<< Updated upstream
import { ensureVlsAssessmentCallPreferenceColumns } from "./database/migrations/ensureVlsAssessmentCallPreferenceColumns.js";
=======
import { ensureVlsPropertyLawAssessmentColumns } from "./database/migrations/ensureVlsPropertyLawAssessmentColumns.js";
>>>>>>> Stashed changes
import { ensureInvictusEnquiryColumns } from "./database/migrations/ensureInvictusEnquiryColumns.js";

import ShantiEyeTechRouter from './modules/shantiEyeTech/shantiEyeTech.routes.js';
import NeyaniRouter from './modules/neyani/neyani.routes.js';
import { startNeyaniDeliveryScheduler } from './modules/neyani/neyani.delivery.js';
import PhoenixFitnessRouter from './modules/phoenixFitness/phoenixFitness.routes.js';
import ApiLogsRouter from "./modules/apiLogs/apiLogs.routes.js";
import InvictusEnquiryRouter from "./modules/invictusEnquiry/invictusEnquiry.routes.js";
import BirthwaveRouter from "./modules/birthwave/birthwave.routes.js";
import BirthwavePublicRouter from "./modules/birthwave/birthwavePublic.routes.js";
import CrmRouter from "./modules/birthwave/crm.routes.js";
import BirthwaveClinicRegistrationRouter from "./modules/birthwave/birthwaveClinicRegistration.routes.js";
import RepliWebhookRouter from "./modules/integrations/repli/repliWebhook.routes.js";
import NamokarRouter from "./modules/namokar/namokar.routes.js";
import NamokarOculoplastyRouter from "./modules/namokarOculoplasty/namokarOculoplasty.routes.js";
import { ensureBirthwaveLeadIntegrationColumns } from "./database/migrations/ensureBirthwaveLeadIntegrationColumns.js";
import { ensureBirthwavePrenatalYogaColumns } from "./database/migrations/ensureBirthwavePrenatalYogaColumns.js";
import { ensureIntegrationWebhookEventsTable } from "./database/migrations/ensureIntegrationWebhookEventsTable.js";
import { ensureRioSheetSyncColumns } from "./database/migrations/ensureRioSheetSyncColumns.js";
import { ensurePixelEyeWebsiteLeadSheetSyncColumns } from "./database/migrations/ensurePixelEyeWebsiteLeadSheetSyncColumns.js";
import { startPixelEyeSheetSyncScheduler } from "./modules/pixelEyeWebsiteLeads/pixelEyeSheetSync.service.js";
import { ensureAaravEyeCareSheetSyncColumns } from "./database/migrations/ensureAaravEyeCareSheetSyncColumns.js";
import { ensurePhoenixFitnessWebsiteColumns } from "./database/migrations/ensurePhoenixFitnessWebsiteColumns.js";
import { ensurePhoenixFitnessSheetSyncColumns } from "./database/migrations/ensurePhoenixFitnessSheetSyncColumns.js";
import { ensurePhoenixFitnessChatNotifyColumns } from "./database/migrations/ensurePhoenixFitnessChatNotifyColumns.js";
import { ensureNamokarOculoplastyDeliveryColumns } from "./database/migrations/ensureNamokarOculoplastyDeliveryColumns.js";
import { ensureNamokarWebsiteLeadEmailColumn } from "./database/migrations/ensureNamokarWebsiteLeadEmailColumn.js";
import { startRioSheetSyncScheduler } from "./modules/rio/rioSheetSync.service.js";
import { startAaravEyeCareSheetSyncScheduler } from "./modules/aaravEyeCare/aaravEyeCareSheetSync.service.js";
import { startPhoenixFitnessSheetSyncScheduler } from "./modules/phoenixFitness/phoenixFitnessSheetSync.service.js";
import { ensureBirthwavePulseOSColumns, startBirthwavePulseOSSyncScheduler } from "./modules/birthwave/birthwavePulseOSSync.service.js";
import { startBirthwaveSheetSyncScheduler } from "./modules/birthwave/birthwaveSheetSync.service.js";
import { startBirthwaveAttentionScheduler } from "./modules/birthwave/birthwaveAttentionScheduler.js";
import { startInvictusSheetSyncScheduler } from "./modules/invictusEnquiry/invictusSheetSync.service.js";
import { apiAuditLogger } from "./middlewares/apiAuditLogger.js";

const app = express();

// Set security HTTP headers
app.use(helmet());
app.set("trust proxy", 1);

// API clients expect fresh JSON data; avoid conditional cache 304 responses.
app.disable("etag");

// const whitelist = (process.env.CORS_ALLOWED_ORIGINS || "http://localhost:4000")
//   .split(",")
//   .map((origin) => origin.trim())
//   .filter(Boolean);

const corsOptions = {
  origin: true,
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
  credentials: true,
  preflightContinue: false,
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
// Preserve the exact webhook bytes for HMAC verification before JSON parsing.
app.use("/api/v1/integrations/repli/birthwave/webhook", express.raw({ type: "application/json" }));
app.use(express.urlencoded({ extended: false }));
app.use(
  express.json({
    // The clinic-registration intake verifies an HMAC over the exact raw bytes.
    verify: (req, res, buf) => {
      if (req.originalUrl.startsWith("/api/v1/integrations/birthwave/clinic-registrations")) {
        req.rawBody = buf;
      }
    },
  }),
);
app.use(apiAuditLogger);

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  // This is the shared, pre-authentication API limiter. A low per-IP ceiling
  // penalizes every admin behind the same office/NAT address and is exhausted
  // quickly by normal SPA navigation and background refreshes.
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply the API rate limiter
app.use("/api/v1/", (req, res, next) => {
  if (req.path.startsWith("/pixeleye/webhook")) return next();
  if (req.path.startsWith("/integrations/birthwave/clinic-registrations")) return next();
  return apiLimiter(req, res, next);
});

app.use("/api/v1", (req, res, next) => {
  res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate",
  );
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

const connect_mysql = async () => {
  try {
    await ensureInvictusEnquiryColumns();
    await ensureRioSheetSyncColumns();
    await ensurePixelEyeWebsiteLeadSheetSyncColumns();
    await ensureAaravEyeCareSheetSyncColumns();
    await ensurePhoenixFitnessSheetSyncColumns();
    await ensureNamokarOculoplastyDeliveryColumns();
    await ensureNamokarWebsiteLeadEmailColumn();
    await ensureVlsConstitutionalBootcampColumns();
    await ensureVlsDopAiAssistedColumns();
    await ensureVlsAssessmentCallPreferenceColumns();
    await ensurePhoenixFitnessWebsiteColumns();
    await ensurePhoenixFitnessChatNotifyColumns();
    await db.sequelize.sync();
    await ensureVlsPropertyLawAssessmentColumns();
    await ensureBirthwaveLeadIntegrationColumns();
    await ensureBirthwavePrenatalYogaColumns();
    await ensureBirthwavePulseOSColumns();
    await ensureIntegrationWebhookEventsTable();
    await ensurePixelEyeLeadStateCurrentDayColumn();
    await ensurePixelEyeLeadStateLeadIdColumn();
    await ensurePixelEyeLeadStateCompletionSourceColumn();
    await ensurePixelEyeLeadStateScheduleTypes();
    await ensurePixelEyeStatusEnums();
    await ensurePixelEyeFollowUpHistoryTable();
    await ensurePixelEyeCallLogTable();
    await ensurePixelEyeFollowUpCallComplianceTable();
    await ensurePixelEyePhoneNormalization();
    await ensurePixelEyeLeadNotesColumn();
    await ensureAddFollowUpHistoryMetadataColumn();
    await ensureVlsPaymentStatusColumns();
    console.log("Database synchronized for Multi-Tenant architecture");
    startPixelEyeScheduler();
    startPixelEyeFollowUpComplianceScheduler();
    startInvictusSheetSyncScheduler();
    startBirthwaveSheetSyncScheduler();
    startBirthwavePulseOSSyncScheduler();
    startBirthwaveAttentionScheduler();
    startRioSheetSyncScheduler();
    startPixelEyeSheetSyncScheduler();
    startVlsSheetSyncScheduler();
    startVlsAssessmentSheetSyncScheduler();
    startAaravEyeCareSheetSyncScheduler();
    startNeyaniDeliveryScheduler();
    startPhoenixFitnessSheetSyncScheduler();
  } catch (error) {
    console.error("Failed to synchronize database:", error);
    process.exit(1);
  }
};

// Routes
app.use("/api/v1/auth", AuthRouter);
app.use("/api/v1/users", UsersRouter);
app.use("/api/v1/dynamic", DynamicRouter);
app.use("/api/v1/clients", ClientRouter);
app.use("/api/v1/pixeleye", PixelEyeWebhookRouter);
app.use("/api/v1/pixeleye/website-leads", PixelEyeWebsiteLeadRouter);
app.use("/api/v1/pixeleye", PixelEyeRouter);
app.use("/api/v1/property-law", PropertyLawRouter);
app.use("/api/v1/family-law", FamilyLawRouter);
app.use("/api/v1/vls-aibe", VlsAibeRouter);
app.use("/api/v1/vls-mact-master-class", VlsMactMasterClassRouter);
app.use("/api/v1/vls-constitutional-bootcamp", VlsConstitutionalBootcampRouter);
app.use("/api/v1/vls-law-practice", VlsLawPracticeRouter);
app.use("/api/v1/vls-consumer-protection-law-master-class", VlsConsumerProtectionLawMasterClassRouter);
app.use("/api/v1/vls-dop-ai-assisted", VlsDopAiAssistedRouter);
app.use("/api/v1/vls-ai-for-advocates", VlsAiForAdvocatesRouter);
app.use("/api/v1/vls-taxation-law", VlsTaxationLawRouter);
app.use("/api/v1/vls-business-law", VlsBusinessLawRouter);
app.use("/api/v1/vls-economic-laws", VlsEconomicLawsRouter);
app.use("/api/v1/vls-contact", VlsContactRouter);
app.use("/api/v1/vls-course-details", VlsCourseDetailsRouter);
app.use("/api/v1/vls-assessment", VlsAssessmentRouter);
app.use("/api/v1/aarav-eye-care", AaravEyeCareRouter);
app.use("/api/v1/antardrashti-netralaya", AntardrashtiNetralayaRouter);
app.use("/api/v1/rio", RioRouter);
app.use("/api/v1/rio-vaccine-chart", RioVaccineChartRouter);

app.use('/api/v1/shanti-eye-tech', ShantiEyeTechRouter);
app.use('/api/v1/neyani', NeyaniRouter);
app.use('/api/v1/phoenix-fitness', PhoenixFitnessRouter);
app.use("/api/v1/api-logs", ApiLogsRouter);
app.use("/api/v1/invictus-enquiries", InvictusEnquiryRouter);
app.use("/api/v1/birthwave-public", BirthwavePublicRouter);
app.use("/api/v1/birthwave", BirthwaveRouter);
app.use("/api/v1/namokar", NamokarRouter);
app.use("/api/v1/namokar-oculoplasty", NamokarOculoplastyRouter);
app.use("/api/v1/crm", CrmRouter);
app.use("/api/v1/integrations/repli", RepliWebhookRouter);
app.use("/api/v1/integrations/birthwave/clinic-registrations", BirthwaveClinicRegistrationRouter);

// Base route
app.get("/", (req, res) => {
  res.json({ message: "Invictus SaaS API v1.0 - Multi-Tenant" });
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(err);

  const status = Number.isInteger(err.status) ? err.status : 500;
  const message =
    status >= 400 && status < 500 && err.message
      ? err.message
      : "Internal Server Error";

  res.status(status).json({ message });
});

const { line, live, development, local } =
  ServerEnvironmentConfig?.server ?? {};

const rawPort =
  line === "production" ? live : line === "development" ? development : local;

const PORT = parseInt(rawPort, 10) || 8000;

await connect_mysql();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} [${line ?? "local"} mode]`);
});







