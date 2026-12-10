import { Router } from "express";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { limitRequests } from "../middleware/rate-limit.js";
import * as controller from "../controllers/workspace.js";
import * as rules from "../validators/workspace.js";
const router = Router();
router.get(
  "/",
  limitRequests(120, 60_000),
  optionalAuth,
  rules.getWorkspace,
  controller.getWorkspace,
);
router.get(
  "/join/:code",
  limitRequests(30, 60_000),
  rules.getJoinCode,
  controller.getJoinCode,
);
router.post(
  "/actions/:action",
  requireAuth,
  rules.performAction,
  controller.performAction,
);
export default router;
