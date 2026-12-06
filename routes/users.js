import { profileRules } from "../validators/user.js";
import { Router } from "express";
import { updateMe } from "../controllers/users.js";

const router = Router();
router.patch("/me", profileRules, updateMe);
export default router;
