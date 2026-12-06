import { body } from "express-validator";
import { allowedFields, text } from "./common.js";
export const profileRules = [
  allowedFields(["name", "studentId", "bio", "avatar"]),
  text("name", 2, 100).optional(),
  body("studentId")
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ min: 3, max: 40 })
    .withMessage("Student ID must contain 3 to 40 characters"),
  text("bio", 0, 1000).optional(),
  text("avatar", 0, 1500000).optional(),
];
