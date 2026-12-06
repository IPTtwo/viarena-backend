import { param } from "express-validator";
export const addRegistration = [
  param("eventId").isMongoId().withMessage("Invalid eventId"),
];

export const cancelRegistration = [
  param("eventId").isMongoId().withMessage("Invalid eventId"),
];

export const getMyRegistrations = [];

export const getRegistrations = [
  param("eventId").isMongoId().withMessage("Invalid eventId"),
];

export const removeRegistration = [
  param("eventId").isMongoId().withMessage("Invalid eventId"),
  param("registrationId").isMongoId().withMessage("Invalid registrationId"),
];
