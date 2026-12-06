import { Router } from "express";
import { optionalAuth, requireAuth } from "../src/middleware/auth.js";
import * as controller from "../controllers/workspace.js";
import * as rules from "../validators/workspace.js";
const router = Router();
router.get("/", optionalAuth, rules.getWorkspace, controller.getWorkspace);
router.get("/join/:code", rules.getJoinCode, controller.getJoinCode);
router.post(
  "/actions/:action",
  requireAuth,
  rules.performAction,
  controller.performAction,
);
export default router;
