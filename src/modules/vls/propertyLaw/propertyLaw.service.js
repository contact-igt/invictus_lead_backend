import { Op } from "sequelize";
import db from "../../../database/index.js";
import { tenantSafe } from "../../../utils/tenantContext.js";
import { normalizeClientKey, extractClientModuleKey } from "../../../utils/clientKey.js";
import { attemptSheetSync } from "../vlsSheetSync.service.js";

/**
 * Resolve a client_id from a raw client key string (for super-admin context).
 * Mirrors the same resolution logic used in the dynamic module.
 */
const resolveClientIdFromKey = async (clientKeyRaw) => {
  const clientKey = normalizeClientKey(clientKeyRaw);
  if (!clientKey) return null;

  const exactClient = await db.Client.findOne({ where: { client_key: clientKey } });
  if (exactClient) return exactClient.id;

  const moduleKey = extractClientModuleKey(clientKey);
  if (!moduleKey || moduleKey !== clientKey) return null;

  const matchedClients = await db.Client.findAll({
    where: { client_key: { [Op.like]: `${moduleKey}_%` } },
    order: [["id", "ASC"]],
  });

  return matchedClients.length === 1 ? matchedClients[0].id : null;
};

/**
 * Register a new property law record (public — called from landing page after payment).
 * @param {object} data - Validated payload from the public POST endpoint.
 * @param {number} clientId - Resolved client_id from X-Client-Key.
 */
export const registerPropertyLaw = async (data, clientId) => {
  const {
    name,
    email,
    mobile,
    yearsOfPractice,
    years_of_practice,
    professional_status,
    advisor_call_requested,
    preferred_call_time,
    amount,
    programm_date,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    payment_status,
    assessment_answers,
    assessment_score,
    assessment_total,
    page_name,
    ip_address,
    utm_source,
    utm_medium,
    utm_campaign,
    utm_term,
    utm_content,
  } = data;

  const record = await db.VlsPropertyLaw.create({
    // The schema's historical default can be "synced" on existing installs.
    // Explicitly queue public submissions so attemptSheetSync claims the row.
    sheet_sync_status: "pending",
    sheet_sync_attempts: 0,
    client_id: clientId,
    name,
    email,
    mobile,
    program_type: "Course",
    years_of_practice: yearsOfPractice ?? years_of_practice ?? null,
    professional_status: professional_status ?? null,
    advisor_call_requested: advisor_call_requested ?? null,
    preferred_call_time: preferred_call_time ?? null,
    amount: amount ?? null,
    programm_date: programm_date ?? null,
    registered_date: new Date(),
    razorpay_order_id: razorpay_order_id ?? null,
    razorpay_payment_id: razorpay_payment_id ?? null,
    razorpay_signature: razorpay_signature ?? null,
    payment_status,
    assessment_answers: assessment_answers ?? null,
    assessment_score: assessment_score ?? null,
    assessment_total: assessment_total ?? null,
    page_name: page_name ?? null,
    ip_address: ip_address ?? null,
    utm_source: utm_source ?? null,
    utm_medium: utm_medium ?? null,
    utm_campaign: utm_campaign ?? null,
    utm_term: utm_term ?? null,
    utm_content: utm_content ?? null,
  });
  attemptSheetSync(record, "propertyLaw").catch(() => {});
  return record;
};

/** Save assessment answers onto the registration created by the first form. */
export const savePropertyLawAssessment = async (id, data, clientId) => {
  const record = await db.VlsPropertyLaw.findOne({ where: { id, client_id: clientId, mobile: data.mobile } });
  if (!record) throw Object.assign(new Error("Registration not found"), { status: 404 });
  await record.update({
    assessment_answers: data.assessment_answers,
    assessment_score: data.assessment_score,
    assessment_total: data.assessment_total,
    sheet_sync_status: "pending",
    sheet_sync_attempts: 0,
    sheet_sync_last_error: null,
    sheet_sync_next_attempt_at: null,
  });
  attemptSheetSync(record, "propertyLaw").catch(() => {});
  return record;
};

/**
 * Create a property law record from the admin panel (authenticated, tenant-scoped).
 * Super-admin resolves client_id from _client_key sent by DynamicSection.
 * @param {object} data - Validated payload from the admin POST endpoint.
 * @param {TenantContext} tenant - Authenticated tenant context.
 */
export const createPropertyLawByAdmin = async (data, tenant) => {
  // Resolve client_id: regular clients use tenant.id; super-admin resolves from _client_key
  let clientId = tenant.id;
  if (tenant.isSuperAdmin) {
    const clientKeyRaw = data._client_key || data.client_key;
    clientId = clientKeyRaw ? await resolveClientIdFromKey(clientKeyRaw) : null;
  }
  if (!clientId) throw new Error("Unable to resolve client_id for this record");

  const {
    // Strip internal key fields before saving
    /* eslint-disable no-unused-vars */
    _client_key: _ck,
    client_key: _ckey,
    /* eslint-enable no-unused-vars */
    name,
    email,
    mobile,
    yearsOfPractice,
    program_type,
    years_of_practice,
    professional_status,
    advisor_call_requested,
    preferred_call_time,
    amount,
    programm_date,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    payment_status,
    assessment_answers,
    assessment_score,
    assessment_total,
    page_name,
    ip_address,
    utm_source,
    utm_medium,
    utm_campaign,
    utm_term,
    utm_content,
  } = data;

  return await db.VlsPropertyLaw.create({
    sheet_sync_status: "skipped",
    client_id: clientId,
    name,
    email,
    mobile,
    program_type: program_type ?? "Course",
    years_of_practice: yearsOfPractice ?? years_of_practice ?? null,
    professional_status: professional_status ?? null,
    advisor_call_requested: advisor_call_requested ?? null,
    preferred_call_time: preferred_call_time ?? null,
    amount: amount ?? null,
    programm_date: programm_date ?? null,
    registered_date: new Date(),
    razorpay_order_id: razorpay_order_id ?? null,
    razorpay_payment_id: razorpay_payment_id ?? null,
    razorpay_signature: razorpay_signature ?? null,
    payment_status,
    assessment_answers: assessment_answers ?? null,
    assessment_score: assessment_score ?? null,
    assessment_total: assessment_total ?? null,
    page_name: page_name ?? null,
    ip_address: ip_address ?? null,
    utm_source: utm_source ?? null,
    utm_medium: utm_medium ?? null,
    utm_campaign: utm_campaign ?? null,
    utm_term: utm_term ?? null,
    utm_content: utm_content ?? null,
  });
};

/**
 * Update an existing property law record by id, scoped to the authenticated tenant.
 */
export const updatePropertyLawById = async (id, data, tenant) => {
  const safeModel = tenantSafe(db.VlsPropertyLaw, tenant);
  const record = await safeModel.findOne({ where: { id } });
  if (!record) throw new Error("Record not found");
  return await record.update(data);
};

/**
 * List all property law records scoped to the authenticated tenant.
 */
export const listPropertyLaw = async (tenant) => {
  const safeModel = tenantSafe(db.VlsPropertyLaw, tenant);
  return await safeModel.findAll({ order: [["createdAt", "DESC"]] });
};

/**
 * Fetch a single property law record by id, scoped to the authenticated tenant.
 */
export const getPropertyLawById = async (id, tenant) => {
  const safeModel = tenantSafe(db.VlsPropertyLaw, tenant);
  return await safeModel.findOne({ where: { id } });
};

/**
 * Delete a property law record by id, scoped to the authenticated tenant.
 */
export const deletePropertyLawById = async (id, tenant) => {
  const safeModel = tenantSafe(db.VlsPropertyLaw, tenant);
  const deleted = await safeModel.destroy({ where: { id } });
  if (!deleted) throw new Error("Record not found");
  return true;
};
