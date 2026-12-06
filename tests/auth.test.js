import test from "node:test";
import assert from "node:assert/strict";
import { canManage, requireRole } from "../src/middleware/auth.js";
import { profileRules } from "../validators/user.js";
import { checkValidation } from "../validators/common.js";

test("frontend staff permissions authorize matching routes without granting unrelated access", () => {
  const user = { _id: "staff", roles: ["Participant"] };
  const event = {
    ownerId: "owner",
    coOrganizers: [{ userId: "staff", permissions: ["manage_event"] }],
  };
  assert.equal(canManage(event, user, "edit"), true);
  assert.equal(canManage(event, user, "publish"), true);
  assert.equal(canManage(event, user, "manageRegistrations"), false);
  event.coOrganizers[0].permissions = ["manage_registrations"];
  assert.equal(canManage(event, user, "viewRegistrations"), true);
  assert.equal(canManage(event, user, "manageRegistrations"), true);
  assert.equal(canManage(event, user, "edit"), false);
  event.coOrganizers[0].permissions = ["viewRegistrations"];
  assert.equal(canManage(event, user, "viewRegistrations"), true);
  assert.equal(canManage(event, user, "manageRegistrations"), false);
  assert.equal(canManage(event, null), false);
});

test("Admin satisfies Organizer checks while Participants cannot manage owned events", () => {
  let error;
  requireRole("Organizer")({ user: { roles: ["Admin"] } }, {}, (value) => {
    error = value;
  });
  assert.equal(error, undefined);
  requireRole("Organizer")(
    { user: { roles: ["Participant"] } },
    {},
    (value) => {
      error = value;
    },
  );
  assert.equal(error.status, 403);
  const event = { ownerId: "owner", coOrganizers: [] };
  assert.equal(
    canManage(event, { _id: "owner", roles: ["Participant"] }),
    false,
  );
  assert.equal(canManage(event, { _id: "owner", roles: ["Organizer"] }), true);
  assert.equal(
    canManage({ ownerId: "owner" }, { _id: "other", roles: ["Participant"] }),
    false,
  );
});

test("team and participation staff can read rosters without canceling registrations", () => {
  const user = { _id: "staff", roles: ["Participant"] };
  for (const permission of ["manage_teams", "manage_participation"]) {
    const event = {
      ownerId: "owner",
      coOrganizers: [{ userId: "staff", permissions: [permission] }],
    };
    assert.equal(canManage(event, user, "viewRegistrations"), true);
    assert.equal(canManage(event, user, "manageRegistrations"), false);
    assert.equal(canManage(event, user, "edit"), false);
  }
});

test("profile student IDs match signup limits and reject privilege fields", async () => {
  const validate = async (body) => {
    const request = { body };
    for (const rule of profileRules) await rule.run(request);
    checkValidation(request);
    return request.body;
  };
  assert.equal(
    (await validate({ studentId: "  ID-001  " })).studentId,
    "ID-001",
  );
  for (const body of [
    { studentId: "AB" },
    { studentId: "A".repeat(41) },
    { roles: ["Admin"] },
  ])
    await assert.rejects(validate(body), (error) => error.status === 400);
});

// Exercise validation without a database so malformed input cannot reach services.
test("workspace validation preserves dates and rejects invalid values and extra fields", async () => {
  const { performAction } = await import("../validators/workspace.js");
  const id = "0123456789abcdef01234567";
  const validate = async (action, body) => {
    const request = { params: { action }, body };
    await performAction(request, {}, (error) => {
      if (error) throw error;
    });
    checkValidation(request);
    return request.body;
  };
  const stream = {
    eventId: id,
    fields: {
      url: "",
      replayUrl: "",
      provider: "YouTube",
      status: "Scheduled",
      scheduledAt: "",
    },
  };
  assert.equal(
    (await validate("saveStream", structuredClone(stream))).fields.scheduledAt,
    "",
  );
  const scheduled = await validate("saveStream", {
    ...stream,
    fields: { ...stream.fields, scheduledAt: "2035-06-15T09:00:00Z" },
  });
  assert.ok(scheduled.fields.scheduledAt instanceof Date);
  const task = await validate("saveTask", {
    teamId: id,
    taskId: null,
    fields: {
      title: " Equipment ",
      assigneeId: id,
      due: "2035-06-14T12:00:00Z",
    },
  });
  assert.equal(task.fields.title, "Equipment");
  assert.equal(task.fields.description, "");
  assert.ok(task.fields.due instanceof Date);
  for (const [action, body] of [
    ["createTeam", { eventId: id, name: "Team", roles: ["Admin"] }],
    ["createTeam", { eventId: "invalid", name: "Team" }],
    ["placeMember", { teamId: id, userId: id, remove: "false" }],
    [
      "setCoOrganizer",
      { eventId: id, userId: id, permissions: ["unknown"], remove: false },
    ],
    [
      "saveTask",
      {
        teamId: id,
        taskId: null,
        fields: { title: "Task", assigneeId: id, due: null },
      },
    ],
    [
      "saveStream",
      { ...stream, fields: { ...stream.fields, scheduledAt: null } },
    ],
    [
      "saveStream",
      { ...stream, fields: { ...stream.fields, provider: ["YouTube"] } },
    ],
    [
      "saveStream",
      { ...stream, fields: { ...stream.fields, url: "http://example.com" } },
    ],
    [
      "saveSchedule",
      {
        eventId: id,
        scheduleId: null,
        fields: {
          title: "Agenda",
          venue: "Hall",
          startsAt: "2035-06-15T10:00:00Z",
          endsAt: "2035-06-15T09:00:00Z",
        },
      },
    ],
    ["unknown", {}],
  ])
    await assert.rejects(
      validate(action, body),
      (error) => error.status === 400,
    );
});

test("event validation rejects coercible invalid types and keeps PATCH fields unchanged", async () => {
  const { updateEvent, addEvent } = await import("../validators/events.js");
  const validate = async (rules, body) => {
    const request = { params: { eventId: "0123456789abcdef01234567" }, body };
    for (const rule of rules) await rule.run(request);
    checkValidation(request);
    return request.body;
  };
  assert.deepEqual(await validate(updateEvent, { title: "Updated event" }), {
    title: "Updated event",
  });
  const event = {
    title: "Valid event",
    category: "Esports",
    venue: "Campus",
    start: "2035-06-15T09:00:00Z",
    end: "2035-06-15T10:00:00Z",
    deadline: "2035-06-14T09:00:00Z",
    capacity: 10,
  };
  for (const change of [
    { capacity: "10" },
    { capacity: true },
    { start: null },
    { start: "" },
    { title: ["Valid event"] },
  ])
    await assert.rejects(
      validate(addEvent, { ...event, ...change }),
      (error) => error.status === 400,
    );
});
