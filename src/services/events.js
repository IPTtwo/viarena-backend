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
import { canManage } from "./event-permissions.js";
import { fail } from "../utils/http.js";
import { getEvent } from "./event-lookup.js";

export async function getEvents({ query = {} } = {}) {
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

export async function getEventById({ params, user } = {}) {
  const event = await getEvent(params.eventId);
  if (canManage(event, user, "edit")) return { event };
  if (event.visibility !== "Published") throw fail(404, "Event not found");
  const publicEvent = event.toJSON();
  delete publicEvent.coOrganizers;
  return { event: publicEvent };
}

export async function addEvent({ body, user } = {}) {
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

export async function updateEvent({ params, body, user } = {}) {
  const event = await getEvent(params.eventId);
  if (!canManage(event, user, "edit")) throw fail(403, "Forbidden");
  const updates = { ...body };
  // Editors echo the workspace URL when the existing cover is unchanged.
  if (updates.cover?.startsWith(`/api/events/${event._id}/cover?v=`))
    delete updates.cover;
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

async function setVisibility({ params, user }, visibility) {
  const event = await getEvent(params.eventId);
  if (!canManage(event, user, "publish")) throw fail(403, "Forbidden");
  event.visibility = visibility;
  await event.save();
  await AuditLog.create({
    actorId: user._id,
    eventId: event._id,
    action: visibility === "Draft" ? "event.unpublish" : "event.publish",
  });
  return { event };
}
export const publishEvent = (input) => setVisibility(input, "Published");
export const unpublishEvent = (input) => setVisibility(input, "Draft");

// Events with registration history are retained for participant records.
export async function deleteEvent({ params, user }) {
  await mongoose.connection.transaction(async (session) => {
    const event = await getEvent(params.eventId, session);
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
}
