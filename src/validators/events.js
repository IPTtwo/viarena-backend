import { body, param, query } from "express-validator";
import { allowedFields, text, date, defaultText } from "./common.js";
const keys = [
  "title",
  "category",
  "description",
  "venue",
  "start",
  "end",
  "deadline",
  "capacity",
  "cover",
  "eligibility",
];
function eventFields(partial = false) {
  const rules = [
    text("title", 3, 200),
    text("category", 2, 80),
    text("venue", 2, 200),
    date("start"),
    date("end"),
    date("deadline"),
    body("capacity")
      .custom(
        (value) =>
          typeof value === "number" && Number.isSafeInteger(value) && value > 0,
      )
      .withMessage("Capacity must be a positive whole number"),
  ];
  if (partial)
    return [
      ...rules.map((rule) => rule.optional()),
      text("description", 0, 10000).optional(),
      text("cover", 0, 1500000).optional(),
      text("eligibility", 0, 10000).optional(),
    ];
  return [
    ...rules,
    defaultText("description", 10000),
    defaultText("cover", 1500000),
    defaultText("eligibility", 10000),
  ];
}
const eventId = () =>
  param("eventId").isMongoId().withMessage("Invalid event ID");
export const getEvents = [
  query("page").optional().isInt({ min: 1, max: 100000 }),
  query("limit").optional().isInt({ min: 1, max: 50 }),
  query("search").optional().isString().isLength({ max: 100 }),
  query("category").optional().isString().isLength({ max: 80 }),
  query("status").optional().isIn(["upcoming", "past", "all", ""]),
];
export const getEventById = [eventId()];
export const addEvent = [
  allowedFields(keys, { strip: true }),
  ...eventFields(),
];
export const updateEvent = [
  eventId(),
  allowedFields(keys),
  ...eventFields(true),
];
export const unpublishEvent = [eventId()];
export const publishEvent = [eventId()];
export const deleteEvent = [eventId()];
export const replaceEvent = [
  eventId(),
  allowedFields(keys, { strip: true }),
  ...eventFields(),
];
