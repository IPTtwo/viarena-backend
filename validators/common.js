import { body, validationResult } from "express-validator";
import { fail } from "../src/utils/http.js";

// Reject unexpected fields on edits; ignore server-owned fields on signup/create.
export function allowedFields(keys, { path = "", strip = false } = {}) {
  const rule = body(path)
    .isObject({ strict: true })
    .withMessage("Expected a JSON object")
    .bail();
  if (strip)
    return rule.customSanitizer((value) =>
      Object.fromEntries(
        Object.entries(value).filter(([key]) => keys.includes(key)),
      ),
    );
  return rule.custom((value) => {
    const extra = Object.keys(value).filter((key) => !keys.includes(key));
    if (extra.length) throw new Error("Unexpected fields: " + extra.join(", "));
    return true;
  });
}

export const text = (path, min, max) =>
  body(path)
    .isString()
    .withMessage("Must be text")
    .bail()
    .isLength({ min, max })
    .withMessage("Must contain " + min + " to " + max + " characters");
export const identifier = (path) =>
  body(path).isString().bail().isMongoId().withMessage("Invalid identifier");
export const boolean = (path) =>
  body(path)
    .custom((value) => typeof value === "boolean")
    .withMessage("Must be true or false");
export const date = (path) =>
  body(path)
    .custom(
      (value) =>
        ((typeof value === "string" && value.length > 0) ||
          value instanceof Date) &&
        Number.isFinite(new Date(value).getTime()),
    )
    .withMessage("Use a valid date")
    .bail()
    .toDate();
export const defaultText = (path, max) =>
  body(path)
    .customSanitizer((value) => (value === undefined ? "" : value))
    .isString()
    .bail()
    .isLength({ max })
    .withMessage("Text is too long");

export function checkValidation(req) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const error = fail(400, "Validation failed");
    error.details = { fieldErrors: {} };
    for (const item of errors.array()) {
      const key = item.path || "body";
      (error.details.fieldErrors[key] ||= []).push(item.msg);
    }
    throw error;
  }
}
