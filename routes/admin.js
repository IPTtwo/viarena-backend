import { Router } from "express";
import { requireAuth, requireRole } from "../src/middleware/auth.js";
import * as controller from "../controllers/admin.js";
import * as rules from "../validators/admin.js";
const router = Router();
router.use(requireAuth, requireRole("Admin"));
router.get("/users", rules.getUsers, controller.getUsers);
router.get("/users/:userId", rules.getUserById, controller.getUserById);
router.post(
  "/users/:userId/organizer-role",
  rules.setOrganizerRole,
  controller.setOrganizerRole,
);
router.get(
  "/users/:userId/role-history",
  rules.getRoleHistory,
  controller.getRoleHistory,
);
export default router;
