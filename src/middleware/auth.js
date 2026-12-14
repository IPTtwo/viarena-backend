import { cookieName } from "../config/http.js";
import { restoreSession as findSession } from "../services/auth.js";
import { asyncHandler, fail } from "../utils/http.js";
async function restoreSession(req) {
  const raw = req.cookies?.[cookieName()];
  if (!raw) return;
  const restored = await findSession(raw);
  if (!restored) return;
  req.user = restored.user;
  req.sessionRecord = restored.session;
}
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  await restoreSession(req);
  next();
});
export const requireAuth = asyncHandler(async (req, _res, next) => {
  await restoreSession(req);
  if (!req.user) throw fail(401, "Authentication required");
  next();
});
export const requireRole = (role) => (req, _res, next) =>
  req.user?.roles.some((value) => value === role || value === "Admin")
    ? next()
    : next(fail(403, "Forbidden"));

export { canManage } from "../services/event-permissions.js";
