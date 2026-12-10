import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { updateProfile } from "../services/user.js";
import { asyncHandler } from "../utils/http.js";
import { checkValidation } from "../validators/common.js";
import { profileRules } from "../validators/user.js";

const router = Router();
router.patch(
  "/me",
  profileRules,
  requireAuth,
  asyncHandler(async (req, res) => {
    checkValidation(req);
    res.json({ user: await updateProfile(req.user._id, req.body) });
  }),
);
export default router;
