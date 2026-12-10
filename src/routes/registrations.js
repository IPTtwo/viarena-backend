import { Router } from "express";
import { param } from "express-validator";
import { requireAuth } from "../middleware/auth.js";
import * as controller from "../controllers/registrations.js";

const router = Router();
const eventId = param("eventId").isMongoId().withMessage("Invalid eventId");
const registrationId = param("registrationId")
  .isMongoId()
  .withMessage("Invalid registrationId");

router.post(
  "/events/:eventId/registrations",
  requireAuth,
  eventId,
  controller.addRegistration,
);
router.delete(
  "/events/:eventId/registrations/me",
  requireAuth,
  eventId,
  controller.cancelRegistration,
);
router.get(
  "/me/registrations",
  requireAuth,
  controller.getMyRegistrations,
);
router.get(
  "/events/:eventId/registrations",
  requireAuth,
  eventId,
  controller.getRegistrations,
);
router.delete(
  "/events/:eventId/registrations/:registrationId",
  requireAuth,
  eventId,
  registrationId,
  controller.removeRegistration,
);
export default router;
