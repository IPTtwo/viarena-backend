import { Router } from "express";
import {
  optionalAuth,
  requireAuth,
  requireRole,
} from "../middleware/auth.js";
import * as controller from "../controllers/events.js";
import * as rules from "../validators/events.js";
const router = Router();
router.get("/", rules.getEvents, controller.getEvents);
router.get(
  "/:eventId",
  optionalAuth,
  rules.getEventById,
  controller.getEventById,
);
router.get(
  "/:eventId/cover",
  optionalAuth,
  rules.getEventById,
  controller.getEventCover,
);
router.post(
  "/",
  requireAuth,
  requireRole("Organizer"),
  rules.addEvent,
  controller.addEvent,
);
router.patch(
  "/:eventId",
  requireAuth,
  rules.updateEvent,
  controller.updateEvent,
);
router.post(
  "/:eventId/unpublish",
  requireAuth,
  rules.unpublishEvent,
  controller.unpublishEvent,
);
router.post(
  "/:eventId/publish",
  requireAuth,
  rules.publishEvent,
  controller.publishEvent,
);
router.put(
  "/:eventId",
  requireAuth,
  rules.replaceEvent,
  controller.updateEvent,
);
router.delete(
  "/:eventId",
  requireAuth,
  rules.deleteEvent,
  controller.deleteEvent,
);
export default router;
