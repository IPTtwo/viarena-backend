import crypto from "node:crypto";
import Event from "../models/Event.js";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import Registration from "../models/Registration.js";
import {
  Team,
  Task,
  Schedule,
  Attendance,
  JoinCode,
} from "../models/Workspace.js";
import { canManage } from "../middleware/auth.js";
import { fail } from "../utils/http.js";

const manager = (event, user) => canManage(event, user, "manage_teams");
const owner = (event, user) =>
  user.roles.includes("Admin") || String(event.ownerId) === String(user._id);
const getEvent = async (eventId) => {
  const event = await Event.findById(eventId);
  if (!event) throw fail(404, "Event not found");
  return event;
};
const getTeam = async (teamId) => {
  const team = await Team.findById(teamId);
  if (!team) throw fail(404, "Team not found");
  return team;
};
const authorize = (allowed) => {
  if (!allowed) throw fail(403, "Forbidden");
};

// One permission-filtered snapshot keeps the existing frontend store contract intact.
export async function getWorkspace({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const admin = user?.roles.includes("Admin");
  const staffFilter = user
    ? { $or: [{ ownerId: user._id }, { "coOrganizers.userId": user._id }] }
    : null;
  const managed = user
    ? await Event.find(admin ? {} : staffFilter).select('ownerId coOrganizers').lean()
    : [];
  const managedIds = managed.map((e) => e._id);
  // Keep inline images out of the database transfer as well as the login response.
  const events = await Event.aggregate([
    { $match: admin ? {} : {
      $or: [{ visibility: 'Published' }, { _id: { $in: managedIds } }],
    } },
    { $sort: { start: 1 } },
    { $set: { cover: { $cond: [
      { $regexMatch: { input: { $ifNull: ['$cover', ''] }, regex: /^data:image\/(png|jpeg|webp);base64,/ } },
      { $concat: ['/api/events/', { $toString: '$_id' }, '/cover?v=', { $toString: { $ifNull: ['$updatedAt', ''] } }] },
      '$cover',
    ] } } },
  ]);
  const eventIds = events.map((e) => e._id);
  const teamEvents = managed.filter((e) => manager(e, user)).map((e) => e._id);
  const rosterEvents = managed
    .filter(
      (e) =>
        canManage(e, user, "viewRegistrations") ||
        canManage(e, user, "manage_participation") ||
        manager(e, user),
    )
    .map((e) => e._id);
  const teams = user
    ? await Team.find(
        admin
          ? {}
          : {
              $or: [{ eventId: { $in: teamEvents } }, { memberIds: user._id }],
            },
      ).lean()
    : [];
  for (const team of teams) {
    if (String(team.managerId) === String(user?._id))
      rosterEvents.push(team.eventId);
  }
  const registrations = user
    ? await Registration.find(
        admin
          ? {}
          : { $or: [{ userId: user._id }, { eventId: { $in: rosterEvents } }] },
      ).lean()
    : [];
  const participantIds = registrations.map((r) => r.userId);
  const teamMemberIds = teams.flatMap((t) => t.memberIds);
  const canFindStaff = admin || managed.some((e) => owner(e, user));
  const users = !user
    ? []
    : await User.find(
        canFindStaff
          ? {}
          : { _id: { $in: [user._id, ...participantIds, ...teamMemberIds] } },
      )
        .select(admin ? "-resetHash -resetExpires" : "_id name roles studentId")
        .lean();
  if (user && !admin) {
    for (const member of users) {
      // Only event staff may see roster student IDs; team peers receive names and roles.
      if (
        String(member._id) !== String(user._id) &&
        (!rosterEvents.length ||
          !participantIds.some((value) => String(value) === String(member._id)))
      )
        delete member.studentId;
    }
  }
  const [tasks, schedules, attendance, joinCodes, logs] = await Promise.all([
    Task.find({ teamId: { $in: teams.map((t) => t._id) } }).lean(),
    Schedule.find({ eventId: { $in: eventIds } }).lean(),
    user
      ? Attendance.find(
          admin
            ? {}
            : {
                $or: [{ userId: user._id }, { eventId: { $in: rosterEvents } }],
              },
        ).lean()
      : [],
    JoinCode.find({ eventId: { $in: managedIds } }).lean(),
    admin
      ? AuditLog.find()
          .sort({ createdAt: -1 })
          .limit(500)
          .populate("actorId", "name")
          .lean()
      : [],
  ]);
  const safeEvents = events.map((event) => {
    if (!managedIds.some((value) => String(value) === String(event._id)))
      delete event.coOrganizers;
    return event;
  });
  return {
    user: user || null,
    users,
    events: safeEvents,
    registrations,
    teams,
    tasks,
    schedules,
    attendance,
    joinCodes,
    logs,
  };
}

export async function getJoinCode({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const code = params.code.toUpperCase();
  const entry = await JoinCode.findOne({ code, enabled: true });
  const event =
    entry &&
    (await Event.findOne({ _id: entry.eventId, visibility: "Published" }));
  if (!event) throw fail(404, "This event code is invalid or unavailable");
  return { eventId: event._id };
}

export async function performAction({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  let event, resource;
  switch (params.action) {
    case "createTeam": {
      const value = body;
      event = await getEvent(value.eventId);
      authorize(manager(event, user));
      resource = await Team.create(value);
      break;
    }
    case "placeMember": {
      const { teamId, userId, remove } = body;
      const team = await getTeam(teamId);
      event = await getEvent(team.eventId.toString());
      authorize(
        manager(event, user) || String(team.managerId) === String(user._id),
      );
      if (
        !remove &&
        !(await Registration.exists({
          eventId: event._id,
          userId,
          status: "Registered",
        }))
      )
        throw fail(409, "Only registered participants can join an event team");
      if (remove) {
        team.memberIds = team.memberIds.filter((v) => String(v) !== userId);
        team.handlerIds = team.handlerIds.filter((v) => String(v) !== userId);
        if (String(team.managerId) === userId) team.managerId = null;
      } else if (!team.memberIds.some((v) => String(v) === userId))
        team.memberIds.push(userId);
      resource = await team.save();
      break;
    }
    case "assignTeamRole": {
      const { teamId, userId, role, remove } = body;
      const team = await getTeam(teamId);
      event = await getEvent(team.eventId.toString());
      authorize(manager(event, user));
      if (!team.memberIds.some((v) => String(v) === userId))
        throw fail(409, "Assign the participant to the team first");
      if (role === "Manager")
        team.managerId = remove
          ? String(team.managerId) === userId
            ? null
            : team.managerId
          : userId;
      else
        team.handlerIds = remove
          ? team.handlerIds.filter((v) => String(v) !== userId)
          : [...new Set([...team.handlerIds.map(String), userId])];
      resource = await team.save();
      break;
    }
    case "saveTask": {
      const { teamId, fields, taskId } = body;
      const team = await getTeam(teamId);
      event = await getEvent(team.eventId.toString());
      authorize(
        manager(event, user) || String(team.managerId) === String(user._id),
      );
      if (!team.memberIds.some((v) => String(v) === fields.assigneeId))
        throw fail(409, "Choose a member of this team");
      resource = taskId
        ? await Task.findOneAndUpdate(
            { _id: taskId, teamId },
            { $set: fields },
            { new: true, runValidators: true },
          )
        : await Task.create({ ...fields, eventId: event._id, teamId });
      if (!resource) throw fail(404, "Task not found");
      break;
    }
    case "updateTaskStatus": {
      const { taskId, status } = body;
      const task = await Task.findById(taskId);
      if (!task) throw fail(404, "Task not found");
      const team = await getTeam(task.teamId.toString());
      event = await getEvent(team.eventId.toString());
      authorize(
        manager(event, user) ||
          String(team.managerId) === String(user._id) ||
          (team.memberIds.some((v) => String(v) === String(user._id)) &&
            String(task.assigneeId) === String(user._id)),
      );
      task.status = status;
      resource = await task.save();
      break;
    }
    case "saveSchedule": {
      const { eventId, fields, scheduleId } = body;
      event = await getEvent(eventId);
      authorize(canManage(event, user, "manage_event_schedule"));
      resource = scheduleId
        ? await Schedule.findOneAndUpdate(
            { _id: scheduleId, eventId },
            { $set: fields },
            { new: true, runValidators: true },
          )
        : await Schedule.create({ ...fields, eventId });
      if (!resource) throw fail(404, "Schedule item not found");
      break;
    }
    case "removeSchedule": {
      const { eventId, scheduleId } = body;
      event = await getEvent(eventId);
      authorize(canManage(event, user, "manage_event_schedule"));
      resource = await Schedule.findOneAndDelete({ _id: scheduleId, eventId });
      if (!resource) throw fail(404, "Schedule item not found");
      break;
    }
    case "saveStream": {
      const { eventId, fields } = body;
      event = await getEvent(eventId);
      authorize(canManage(event, user, "manage_stream"));
      event.stream = fields;
      resource = await event.save();
      break;
    }
    case "confirmParticipation": {
      const { eventId, userId, verified } = body;
      event = await getEvent(eventId);
      authorize(canManage(event, user, "manage_participation"));
      if (
        !(await Registration.exists({ eventId, userId, status: "Registered" }))
      )
        throw fail(409, "Only registered participants can be verified");
      resource = await Attendance.findOneAndUpdate(
        { eventId, userId },
        { $set: { verified, verifiedBy: user._id, verifiedAt: new Date() } },
        { new: true, upsert: true, runValidators: true },
      );
      break;
    }
    case "setCoOrganizer": {
      const { eventId, userId, permissions: grants, remove } = body;
      event = await getEvent(eventId);
      authorize(owner(event, user));
      if (String(event.ownerId) === userId)
        throw fail(409, "The owner already manages this event");
      if (!(await User.exists({ _id: userId })))
        throw fail(404, "User not found");
      event.coOrganizers = event.coOrganizers.filter(
        (v) => String(v.userId) !== userId,
      );
      if (!remove)
        event.coOrganizers.push({ userId, permissions: [...new Set(grants)] });
      resource = await event.save();
      break;
    }
    case "reassignEventOwner": {
      const { eventId, userId } = body;
      authorize(user.roles.includes("Admin"));
      event = await getEvent(eventId);
      if (!(await User.exists({ _id: userId, roles: "Organizer" })))
        throw fail(409, "New owner must be an active Organizer");
      event.ownerId = userId;
      event.coOrganizers = event.coOrganizers.filter(
        (v) => String(v.userId) !== userId,
      );
      resource = await event.save();
      break;
    }
    case "generateJoinCode":
    case "disableJoinCode": {
      const { eventId } = body;
      event = await getEvent(eventId);
      authorize(manager(event, user));
      if (params.action === "generateJoinCode")
        resource = await JoinCode.findOneAndUpdate(
          { eventId },
          {
            $set: {
              code: crypto.randomBytes(4).toString("hex").toUpperCase(),
              enabled: true,
            },
          },
          { upsert: true, new: true },
        );
      else
        resource = await JoinCode.findOneAndUpdate(
          { eventId },
          { $set: { enabled: false } },
          { new: true },
        );
      break;
    }
    default:
      throw fail(404, "Unknown workspace action");
  }
  await AuditLog.create({
    actorId: user._id,
    eventId: event._id,
    action: params.action,
    details: { resourceId: resource?._id },
  });
  return { resource };
}
