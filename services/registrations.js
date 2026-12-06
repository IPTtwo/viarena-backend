import mongoose from "mongoose";
import Event from "../models/Event.js";
import Registration from "../models/Registration.js";
import AuditLog from "../models/AuditLog.js";
import { Team, Task, Attendance } from "../models/Workspace.js";
import { canManage } from "../src/middleware/auth.js";
import { fail, validId } from "../src/utils/http.js";

const eventFor = async (id, session = null) => {
  if (!validId(id)) throw fail(400, "Invalid event ID");
  const e = await Event.findById(id).session(session);
  if (!e) throw fail(404, "Event not found");
  return e;
};
const removeMembership = async (eventId, userId, session) => {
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
};

export async function addRegistration({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const session = await mongoose.startSession();
  let registration;
  try {
    await session.withTransaction(async () => {
      const event = await eventFor(params.eventId, session);
      if (
        event.visibility !== "Published" ||
        event.deadline < new Date() ||
        event.start < new Date()
      )
        throw fail(409, "Registration closed");
      const existing = await Registration.findOne({
        eventId: event._id,
        userId: user._id,
      }).session(session);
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
        registration = existing;
      } else {
        [registration] = await Registration.create(
          [{ eventId: event._id, userId: user._id }],
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }
  return { registration };
}

export async function cancelRegistration({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const event = await eventFor(params.eventId, session);
      if (event.start <= new Date()) throw fail(409, "Event already started");
      const r = await Registration.findOneAndUpdate(
        { eventId: event._id, userId: user._id, status: "Registered" },
        { $set: { status: "Cancelled" } },
        { new: true, session },
      );
      if (!r) throw fail(404, "Active registration not found");
      await removeMembership(event._id, user._id, session);
      await Event.updateOne(
        { _id: event._id },
        { $inc: { registeredCount: -1 } },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  return { message: "Registration cancelled" };
}

export async function getMyRegistrations({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const registrations = await Registration.find({
    userId: user._id,
    status: "Registered",
  })
    .populate("eventId", "title category venue start end visibility")
    .sort({ createdAt: -1 });
  return { registrations };
}

export async function getRegistrations({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const event = await eventFor(params.eventId);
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

export async function removeRegistration({
  params = {},
  query = {},
  body = {},
  user,
} = {}) {
  const event = await eventFor(params.eventId);
  if (!canManage(event, user, "manageRegistrations"))
    throw fail(403, "Forbidden");
  if (!validId(params.registrationId))
    throw fail(400, "Invalid registration ID");
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const r = await Registration.findOneAndUpdate(
        {
          _id: params.registrationId,
          eventId: event._id,
          status: "Registered",
        },
        { $set: { status: "Cancelled" } },
        { new: true, session },
      );
      if (!r) throw fail(404, "Active registration not found");
      await removeMembership(event._id, r.userId, session);
      await Event.updateOne(
        { _id: event._id },
        { $inc: { registeredCount: -1 } },
        { session },
      );
      await AuditLog.create(
        [
          {
            actorId: user._id,
            eventId: event._id,
            targetUserId: r.userId,
            action: "registration.remove",
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  return { message: "Registration removed" };
}
