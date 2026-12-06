import { Router } from "express";
import { requireAuth } from "../src/middleware/auth.js";
import * as controller from "../controllers/registrations.js";
import * as rules from "../validators/registrations.js";
const router = Router();
router.post(
  "/events/:eventId/registrations",
  requireAuth,
  rules.addRegistration,
  controller.addRegistration,
);
router.delete(
  "/events/:eventId/registrations/me",
  requireAuth,
  rules.cancelRegistration,
  controller.cancelRegistration,
);
router.get(
  "/me/registrations",
  requireAuth,
  rules.getMyRegistrations,
  controller.getMyRegistrations,
);
router.get(
  "/events/:eventId/registrations",
  requireAuth,
  rules.getRegistrations,
  controller.getRegistrations,
);
router.delete(
  "/events/:eventId/registrations/:registrationId",
  requireAuth,
  rules.removeRegistration,
  controller.removeRegistration,
);
export default router;
