import mongoose from "mongoose";
import Registration from "../models/Registration.js";
import {
  Team,
  Task,
  Schedule,
  Attendance,
  JoinCode,
} from "../models/Workspace.js";
import Event from "../models/Event.js";
import AuditLog from "../models/AuditLog.js";
import { canManage } from "../middleware/auth.js";
import { fail, validId } from "../utils/http.js";
const get = async (id) => {
  if (!validId(id)) throw fail(400, "Invalid event ID");
  const e = await Event.findById(id);
  if (!e) throw fail(404, "Event not found");
  return e;
};
export async function getEvents({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const page = Math.max(1, Math.min(100000, Number(query.page) || 1)),
    limit = Math.min(50, Math.max(1, Number(query.limit) || 12));
  const filter = { visibility: "Published" };
  if (query.category && query.category !== "All categories")
    filter.category = query.category;
  if (query.search)
    filter.$text = { $search: String(query.search).slice(0, 100) };
  if (query.status === "upcoming") filter.start = { $gte: new Date() };
  if (query.status === "past") filter.end = { $lt: new Date() };
  const [events, total] = await Promise.all([
    Event.find(filter)
      .select("-coOrganizers")
      .sort({ start: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Event.countDocuments(filter),
  ]);
  return { events, total, page, pages: Math.ceil(total / limit) };
}

export async function getEventById({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const event = await get(params.eventId);
  if (
    event.visibility !== "Published" &&
    (!user || !canManage(event, user, "edit"))
  )
    throw fail(404, "Event not found");
  if (canManage(event, user, "edit")) return { event };
  const publicEvent = event.toJSON();
  delete publicEvent.coOrganizers;
  return { event: publicEvent };
}

export async function addEvent({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  if (body.end <= body.start || body.deadline > body.start)
    throw fail(400, "Invalid event dates");
  const event = await Event.create({ ...body, ownerId: user._id });
  await AuditLog.create({
    actorId: user._id,
    eventId: event._id,
    action: "event.create",
  });
  return { event };
}

export async function updateEvent({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const event = await get(params.eventId);
  if (!canManage(event, user, "edit")) throw fail(403, "Forbidden");
  const parsed = body;
  // Defaults belong to creation; PATCH must preserve fields omitted by the caller.
  const updates = Object.fromEntries(
    Object.entries(parsed).filter(([key]) => Object.hasOwn(body, key)),
  );
  // Editors echo the workspace URL when the existing cover is unchanged.
  if (updates.cover?.startsWith(`/api/events/${event._id}/cover?v=`)) delete updates.cover;
  Object.assign(event, updates);
  if (
    event.end <= event.start ||
    event.deadline > event.start ||
    event.capacity < event.registeredCount
  )
    throw fail(400, "Invalid event dates or capacity");
  await event.save();
  await AuditLog.create({
    actorId: user._id,
    eventId: event._id,
    action: "event.update",
    details: { fields: Object.keys(updates) },
  });
  return { event };
}

export async function unpublishEvent({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const event = await get(params.eventId);
  if (!canManage(event, user, "publish")) throw fail(403, "Forbidden");
  event.visibility = "Draft";
  await event.save();
  await AuditLog.create({
    actorId: user._id,
    eventId: event._id,
    action: "event.unpublish",
  });
  return { event };
}

export async function publishEvent({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const event = await get(params.eventId);
  if (!canManage(event, user, "publish")) throw fail(403, "Forbidden");
  event.visibility = "Published";
  await event.save();
  await AuditLog.create({
    actorId: user._id,
    eventId: event._id,
    action: "event.publish",
  });
  return { event };
}

// Events with registration history are retained for participant records.
export async function deleteEvent({ params, user }) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const event = await Event.findById(params.eventId).session(session);
      if (!event) throw fail(404, "Event not found");
      if (
        !user.roles.includes("Admin") &&
        String(event.ownerId) !== String(user._id)
      )
        throw fail(403, "Forbidden");
      if (
        event.visibility !== "Draft" ||
        (await Registration.exists({ eventId: event._id }).session(session))
      )
        throw fail(
          409,
          "Only draft events without registration history can be deleted",
        );
      for (const model of [Team, Task, Schedule, Attendance, JoinCode])
        await model.deleteMany({ eventId: event._id }, { session });
      await Event.deleteOne({ _id: event._id }, { session });
      await AuditLog.create(
        [{ actorId: user._id, eventId: event._id, action: "event.delete" }],
        { session },
      );
    });
    return { message: "Event deleted" };
  } finally {
    await session.endSession();
  }
}
