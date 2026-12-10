import { body } from "express-validator";
import { allowedFields, text } from "./common.js";
const email = () =>
  body("email")
    .isString()
    .bail()
    .trim()
    .isEmail()
    .withMessage("Use a valid email address")
    .bail()
    .toLowerCase();
const password = () =>
  text("password", 8, 128)
    .bail()
    .custom((value) => Buffer.byteLength(value, "utf8") <= 72)
    .withMessage("Password must use at most 72 UTF-8 bytes")
    .matches(/[a-z]/)
    .withMessage("Password needs a lowercase letter")
    .matches(/[A-Z]/)
    .withMessage("Password needs an uppercase letter")
    .matches(/[0-9]/)
    .withMessage("Password needs a digit");
export const signupRules = [
  allowedFields(["name", "email", "studentId", "password"], { strip: true }),
  text("name", 2, 100),
  email(),
  text("studentId", 3, 40),
  password(),
];
export const loginRules = [
  allowedFields(["email", "password"], { strip: true }),
  email(),
  body("password").isString().withMessage("Password must be text"),
];
export const forgotPasswordRules = [
  allowedFields(["email"], { strip: true }),
  email(),
];
export const resetPasswordRules = [
  allowedFields(["token", "password"], { strip: true }),
  text("token", 64, 64).matches(/^[a-f0-9]{64}$/),
  password(),
];
