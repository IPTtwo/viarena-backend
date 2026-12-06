import {
  signupRules,
  loginRules,
  forgotPasswordRules,
  resetPasswordRules,
} from "../validators/auth.js";
import { Router } from "express";
import {
  signup,
  login,
  logout,
  me,
  forgotPassword,
  reset,
} from "../controllers/auth.js";

const router = Router();
router.post("/signup", signupRules, signup);
router.post("/login", loginRules, login);
router.post("/logout", logout);
router.get("/me", me);
router.post("/forgot-password", forgotPasswordRules, forgotPassword);
router.post("/reset-password", resetPasswordRules, reset);

export default router;
