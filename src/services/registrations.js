import mongoose from "mongoose";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import AuditLog from "../models/AuditLog.js";
import { Team, Task, Attendance } from "../models/Workspace.js";
import { canManage } from "./event-permissions.js";
import { fail, validId } from "../utils/http.js";
import { getEvent } from "./event-lookup.js";

export async function addRegistration({ params, user }) {
  return mongoose.connection.transaction(async (session) => {
    const event = await getEvent(params.eventId, session);
    const now = new Date();
    if (
      event.visibility !== "Published" ||
      event.deadline < now ||
      event.start < now
    )
      throw fail(409, "Registration closed");

    const identity = { eventId: event._id, userId: user._id };
    const existing = await Registration.findOne(identity).session(session);
    if (existing?.status === "Registered")
      throw fail(409, "Already registered");

    const update = await Event.updateOne(
      { _id: event._id, registeredCount: { $lt: event.capacity } },
      { $inc: { registeredCount: 1 } },
      { session },
    );
    if (update.modifiedCount !== 1) throw fail(409, "Event full");
    if (existing) {
      existing.status = "Registered";
      await existing.save({ session });
      return { registration: existing };
    }
    const [registration] = await Registration.create([identity], { session });
    return { registration };
  });
}

async function cancelActive(eventId, selector, session) {
  const registration = await Registration.findOneAndUpdate(
    { eventId, ...selector, status: "Registered" },
    { $set: { status: "Cancelled" } },
    { new: true, session },
  );
  if (!registration) throw fail(404, "Active registration not found");
  const { userId } = registration;
  await Team.updateMany(
    { eventId, memberIds: userId },
    { $pull: { memberIds: userId, handlerIds: userId } },
    { session },
  );
  await Team.updateMany(
    { eventId, managerId: userId },
    { $set: { managerId: null } },
    { session },
  );
  await Task.deleteMany({ eventId, assigneeId: userId }, { session });
  await Attendance.deleteMany({ eventId, userId }, { session });
  await Event.updateOne(
    { _id: eventId },
    { $inc: { registeredCount: -1 } },
    { session },
  );
  return userId;
}

export async function cancelRegistration({ params, user }) {
  await mongoose.connection.transaction(async (session) => {
    const event = await getEvent(params.eventId, session);
    if (event.start <= new Date()) throw fail(409, "Event already started");
    await cancelActive(event._id, { userId: user._id }, session);
  });
  return { message: "Registration cancelled" };
}

export async function removeRegistration({ params, user }) {
  await mongoose.connection.transaction(async (session) => {
    const event = await getEvent(params.eventId, session);
    if (!canManage(event, user, "manageRegistrations"))
      throw fail(403, "Forbidden");
    if (!validId(params.registrationId))
      throw fail(400, "Invalid registration ID");
    const targetUserId = await cancelActive(
      event._id,
      { _id: params.registrationId },
      session,
    );
    await AuditLog.create(
      [
        {
          actorId: user._id,
          eventId: event._id,
          targetUserId,
          action: "registration.remove",
        },
      ],
      { session },
    );
  });
  return { message: "Registration removed" };
}

export async function getMyRegistrations({ user }) {
  const registrations = await Registration.find({
    userId: user._id,
    status: "Registered",
  })
    .populate("eventId", "title category venue start end visibility")
    .sort({ createdAt: -1 });
  return { registrations };
}

export async function getRegistrations({ params, user }) {
  const event = await getEvent(params.eventId);
  if (!canManage(event, user, "viewRegistrations"))
    throw fail(403, "Forbidden");
  const registrations = await Registration.find({
    eventId: event._id,
    status: "Registered",
  })
    .populate("userId", "name studentId")
    .select("userId status createdAt");
  return { registrations };
}
