import {
  signupRules,
  loginRules,
  forgotPasswordRules,
  resetPasswordRules,
} from "../validators/auth.js";
import { Router } from "express";
import { limitRequests } from "../middleware/rate-limit.js";
import {
  signup,
  login,
  logout,
  me,
  forgotPassword,
  reset,
} from "../controllers/auth.js";

const router = Router();
const quarterHour = 15 * 60 * 1000;
router.post("/signup", limitRequests(10, quarterHour), signupRules, signup);
router.post("/login", limitRequests(20, quarterHour), loginRules, login);
router.post("/logout", logout);
router.get("/me", me);
router.post(
  "/forgot-password",
  limitRequests(5, quarterHour),
  forgotPasswordRules,
  forgotPassword,
);
router.post(
  "/reset-password",
  limitRequests(10, quarterHour),
  resetPasswordRules,
  reset,
);

export default router;
