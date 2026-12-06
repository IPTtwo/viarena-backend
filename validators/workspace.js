import { body, param } from "express-validator";
import {
  allowedFields,
  identifier,
  boolean,
  text,
  date,
  defaultText,
} from "./common.js";
import { fail } from "../src/utils/http.js";
const permissions = [
  "manage_event",
  "manage_registrations",
  "manage_teams",
  "manage_event_schedule",
  "manage_stream",
  "manage_participation",
];
const shortText = (path) =>
  body(path)
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage("Enter 1 to 200 characters");
const nullableId = (path) =>
  body(path)
    .custom(
      (value) =>
        value === null ||
        (typeof value === "string" && /^[a-f\d]{24}$/i.test(value)),
    )
    .withMessage("Use a valid identifier or null");
const fields = (keys) => allowedFields(keys, { path: "fields", strip: true });
const secureUrl = (path) =>
  text(path, 0, 1500000)
    .custom((value) => !value || /^https:\/\//i.test(value))
    .withMessage("Use an HTTPS URL");
const taskFields = () => [
  fields(["title", "description", "assigneeId", "due"]),
  shortText("fields.title"),
  defaultText("fields.description", 10000),
  identifier("fields.assigneeId"),
  date("fields.due"),
];
const scheduleFields = () => [
  fields(["title", "startsAt", "endsAt", "venue", "description"]),
  shortText("fields.title"),
  date("fields.startsAt"),
  date("fields.endsAt"),
  shortText("fields.venue"),
  defaultText("fields.description", 10000),
  body("fields.endsAt")
    .custom((value, { req }) => value > req.body.fields.startsAt)
    .withMessage("End time must be after start time"),
];
const streamFields = () => [
  fields(["url", "replayUrl", "provider", "status", "scheduledAt"]),
  secureUrl("fields.url"),
  secureUrl("fields.replayUrl"),
  body("fields.provider")
    .isString()
    .bail()
    .isIn(["YouTube", "Twitch", "Facebook", "Other"]),
  body("fields.status").isString().bail().isIn(["Scheduled", "Live", "Ended"]),
  body("fields.scheduledAt")
    .custom(
      (value) =>
        value === "" ||
        (typeof value === "string" &&
          value.length > 0 &&
          Number.isFinite(new Date(value).getTime())),
    )
    .withMessage("Use a valid scheduled date or leave it empty")
    .bail()
    .customSanitizer((value) => (value === "" ? "" : new Date(value))),
];

export const getWorkspace = [];
export const getJoinCode = [
  param("code")
    .isString()
    .bail()
    .matches(/^[A-F\d]{8}$/i)
    .withMessage("Invalid event code"),
];
const actionRules = {
  createTeam: [
    allowedFields(["eventId", "name"]),
    identifier("eventId"),
    shortText("name"),
  ],
  placeMember: [
    allowedFields(["teamId", "userId", "remove"]),
    identifier("teamId"),
    identifier("userId"),
    boolean("remove"),
  ],
  assignTeamRole: [
    allowedFields(["teamId", "userId", "role", "remove"]),
    identifier("teamId"),
    identifier("userId"),
    body("role").isString().bail().isIn(["Manager", "Handler"]),
    boolean("remove"),
  ],
  saveTask: [
    allowedFields(["teamId", "fields", "taskId"]),
    identifier("teamId"),
    ...taskFields(),
    nullableId("taskId"),
  ],
  updateTaskStatus: [
    allowedFields(["taskId", "status"]),
    identifier("taskId"),
    body("status").isString().bail().isIn(["To Do", "In Progress", "Done"]),
  ],
  saveSchedule: [
    allowedFields(["eventId", "fields", "scheduleId"]),
    identifier("eventId"),
    ...scheduleFields(),
    nullableId("scheduleId"),
  ],
  removeSchedule: [
    allowedFields(["eventId", "scheduleId"]),
    identifier("eventId"),
    identifier("scheduleId"),
  ],
  saveStream: [
    allowedFields(["eventId", "fields"]),
    identifier("eventId"),
    ...streamFields(),
  ],
  confirmParticipation: [
    allowedFields(["eventId", "userId", "verified"]),
    identifier("eventId"),
    identifier("userId"),
    boolean("verified"),
  ],
  setCoOrganizer: [
    allowedFields(["eventId", "userId", "permissions", "remove"]),
    identifier("eventId"),
    identifier("userId"),
    body("permissions")
      .custom(
        (value) =>
          Array.isArray(value) &&
          value.length <= 6 &&
          value.every((item) => permissions.includes(item)),
      )
      .withMessage("Choose up to six valid permissions"),
    boolean("remove"),
  ],
  reassignEventOwner: [
    allowedFields(["eventId", "userId"]),
    identifier("eventId"),
    identifier("userId"),
  ],
  disableJoinCode: [allowedFields(["eventId"]), identifier("eventId")],
  generateJoinCode: [allowedFields(["eventId"]), identifier("eventId")],
};
// Only the selected action's fields are checked; controllers report validation errors.
export const performAction = async (req, _res, next) => {
  try {
    if (!Object.hasOwn(actionRules, req.params.action))
      throw fail(400, "Unknown workspace action");
    for (const rule of actionRules[req.params.action]) await rule.run(req);
    next();
  } catch (error) {
    next(error);
  }
};
