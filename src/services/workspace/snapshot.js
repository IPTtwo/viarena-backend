import Event from "../../models/Event.js";
import User from "../../models/User.js";
import AuditLog from "../../models/AuditLog.js";
import Registration from "../../models/Registration.js";
import {
  Team,
  Task,
  Schedule,
  Attendance,
  JoinCode,
} from "../../models/Workspace.js";
import { canManage } from "../event-permissions.js";
import { canManageTeams, isOwnerOrAdmin } from "./access.js";

function visibleEvents(admin, managedIds) {
  // Keep inline images out of the database transfer as well as the login response.
  return Event.aggregate([
    {
      $match: admin
        ? {}
        : {
            $or: [{ visibility: "Published" }, { _id: { $in: managedIds } }],
          },
    },
    { $sort: { start: 1 } },
    {
      $set: {
        cover: {
          $cond: [
            {
              $regexMatch: {
                input: { $ifNull: ["$cover", ""] },
                regex: /^data:image\/(png|jpeg|webp);base64,/,
              },
            },
            {
              $concat: [
                "/api/events/",
                { $toString: "$_id" },
                "/cover?v=",
                { $toString: { $ifNull: ["$updatedAt", ""] } },
              ],
            },
            "$cover",
          ],
        },
      },
    },
  ]);
}

async function loadRoster(user, admin, managed) {
  if (!user)
    return { teams: [], registrations: [], attendance: [], rosterEvents: [] };
  const teamEvents = managed
    .filter((e) => canManageTeams(e, user))
    .map((e) => e._id);
  const rosterEvents = managed
    .filter((event) => canManage(event, user, "viewRegistrations"))
    .map((event) => event._id);
  const teamFilter = admin
    ? {}
    : {
        $or: [{ eventId: { $in: teamEvents } }, { memberIds: user._id }],
      };
  const teams = await Team.find(teamFilter).lean();
  for (const team of teams) {
    if (String(team.managerId) === String(user._id))
      rosterEvents.push(team.eventId);
  }
  const filter = admin
    ? {}
    : {
        $or: [{ userId: user._id }, { eventId: { $in: rosterEvents } }],
      };
  const [registrations, attendance] = await Promise.all([
    Registration.find(filter).lean(),
    Attendance.find(filter).lean(),
  ]);
  return { teams, registrations, attendance, rosterEvents };
}

async function visibleUsers(
  user,
  admin,
  managed,
  { teams, registrations, rosterEvents },
) {
  if (!user) return [];
  if (admin) return User.find().select("-resetHash -resetExpires").lean();

  const participantIds = registrations.map((r) => r.userId);
  const canFindStaff = managed.some((event) => isOwnerOrAdmin(event, user));
  const filter = canFindStaff
    ? {}
    : {
        _id: {
          $in: [
            user._id,
            ...participantIds,
            ...teams.flatMap((team) => team.memberIds),
          ],
        },
      };
  const users = await User.find(filter)
    .select("_id name roles studentId")
    .lean();
  // Team peers can see names and roles. Only roster staff can see other student IDs.
  const visibleIds = new Set(
    rosterEvents.length ? participantIds.map(String) : [],
  );
  visibleIds.add(String(user._id));
  for (const member of users) {
    if (!visibleIds.has(String(member._id))) delete member.studentId;
  }
  return users;
}

export async function getWorkspace({ user } = {}) {
  const admin = user?.roles.includes("Admin");
  const staffFilter = user
    ? { $or: [{ ownerId: user._id }, { "coOrganizers.userId": user._id }] }
    : null;
  const managed = user
    ? await Event.find(admin ? {} : staffFilter)
        .select("ownerId coOrganizers")
        .lean()
    : [];
  const managedIds = managed.map((e) => e._id);

  const [events, roster] = await Promise.all([
    visibleEvents(admin, managedIds),
    loadRoster(user, admin, managed),
  ]);
  const { teams, registrations, attendance } = roster;
  const eventIds = events.map((e) => e._id);
  const [users, tasks, schedules, joinCodes, logs] = await Promise.all([
    visibleUsers(user, admin, managed, roster),
    Task.find({ teamId: { $in: teams.map((t) => t._id) } }).lean(),
    Schedule.find({ eventId: { $in: eventIds } }).lean(),
    JoinCode.find({ eventId: { $in: managedIds } }).lean(),
    admin
      ? AuditLog.find()
          .sort({ createdAt: -1 })
          .limit(500)
          .populate("actorId", "name")
          .lean()
      : [],
  ]);
  const managedSet = new Set(managedIds.map(String));
  for (const event of events) {
    if (!managedSet.has(String(event._id))) delete event.coOrganizers;
  }
  return {
    user: user || null,
    users,
    events,
    registrations,
    teams,
    tasks,
    schedules,
    attendance,
    joinCodes,
    logs,
  };
}
