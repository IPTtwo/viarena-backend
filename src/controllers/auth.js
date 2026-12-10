import { checkValidation } from "../validators/common.js";
import { asyncHandler, fail } from "../utils/http.js";
import { requireAuth } from "../middleware/auth.js";
import {
  authenticate,
  createParticipant,
  issuePasswordReset,
  removeSession,
  resetPassword,
} from "../services/auth.js";

const cookieName = () => process.env.COOKIE_NAME || "viarena_session";
const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
});

export const signup = asyncHandler(async (req, res) => {
  checkValidation(req);
  const body = req.body;
  const domain = process.env.SCHOOL_EMAIL_DOMAIN || "adnu.edu.ph";
  if (!body.email.endsWith(`@${domain}`))
    throw fail(400, "School email required");
  res.status(201).json({ user: await createParticipant(body) });
});

export const login = asyncHandler(async (req, res) => {
  checkValidation(req);
  const { email, password } = req.body;
  const { user, rawToken, days } = await authenticate(email, password);
  res.cookie(cookieName(), rawToken, {
    ...cookieOptions(),
    maxAge: days * 86400000,
  });
  res.json({ user: user.toJSON() });
});

export const logout = asyncHandler(async (req, res) => {
  await removeSession(req.cookies?.[cookieName()]);
  res.clearCookie(cookieName(), cookieOptions());
  res.json({ message: "Logged out" });
});

export const me = [requireAuth, (req, res) => res.json({ user: req.user })];

export const forgotPassword = asyncHandler(async (req, res) => {
  checkValidation(req);
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.LOG_DEV_RESET_LINKS !== "true"
  )
    return res.status(503).json({ error: "Password recovery is unavailable" });
  const { email } = req.body;
  const token = await issuePasswordReset(email);
  if (token)
    console.log(
      "DEV RESET LINK:",
      `${process.env.RESET_BASE_URL || "http://localhost:5173/reset-password"}?token=${token}`,
    );
  res.json({
    message: "If the account exists, a recovery link is available in the local development logs.",
  });
});

export const reset = asyncHandler(async (req, res) => {
  checkValidation(req);
  const { token, password } = req.body;
  await resetPassword(token, password);
  res.json({ message: "Password updated" });
});
