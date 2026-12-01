import * as service from "./vlsAssessment.service.js";
const send = (fn, status = 200) => async (req, res, next) => { try { res.status(status).json({ success: true, data: await fn(req, res) }); } catch (error) { next(error); } };
export const register = send((req) => service.register(req.body, req.publicTenantId), 201);
export const resume = send((req) => service.resume(req.body, req.publicTenantId));
export const start = send((req) => service.start(req.body, req.publicTenantId));
export const saveAnswer = send((req) => service.saveAnswer(req.params.requestId, req.body.mobile, req.body, req.publicTenantId));
export const complete = send((req) => service.complete(req.params.requestId, req.body.mobile, req.publicTenantId, req.body.revision));
