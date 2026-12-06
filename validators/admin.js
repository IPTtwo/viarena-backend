import { param, query, body } from "express-validator";
import { allowedFields, boolean } from "./common.js";
const userId = () => param("userId").isMongoId().withMessage("Invalid user ID");
export const getUsers = [
  query("page").optional().isInt({ min: 1, max: 100000 }),
];
export const getUserById = [userId()];
export const setOrganizerRole = [
  userId(),
  allowedFields(["grant", "reason"]),
  boolean("grant"),
  body("reason")
    .isString()
    .bail()
    .trim()
    .isLength({ min: 5, max: 500 })
    .withMessage("Reason must contain 5 to 500 characters"),
];
export const getRoleHistory = [userId()];
