import { getEvent } from "../event-lookup.js";
import { fail } from "../../utils/http.js";
import { canManage } from "../event-permissions.js";
import { authorize } from "./access.js";
import { Schedule, Attendance } from "../../models/Workspace.js";
import Registration from "../../models/Registration.js";

export async function saveSchedule(body, user) {
  const { eventId, fields, scheduleId } = body;
  const event = await getEvent(eventId);
  authorize(canManage(event, user, "manage_event_schedule"));
  const resource = scheduleId
    ? await Schedule.findOneAndUpdate(
        { _id: scheduleId, eventId },
        { $set: fields },
        { new: true, runValidators: true },
      )
    : await Schedule.create({ ...fields, eventId });
  if (!resource) throw fail(404, "Schedule item not found");
  return { eventId: event._id, resource };
}

export async function removeSchedule(body, user) {
  const { eventId, scheduleId } = body;
  const event = await getEvent(eventId);
  authorize(canManage(event, user, "manage_event_schedule"));
  const resource = await Schedule.findOneAndDelete({
    _id: scheduleId,
    eventId,
  });
  if (!resource) throw fail(404, "Schedule item not found");
  return { eventId: event._id, resource };
}

export async function saveStream(body, user) {
  const { eventId, fields } = body;
  const event = await getEvent(eventId);
  authorize(canManage(event, user, "manage_stream"));
  event.stream = fields;
  const resource = await event.save();
  return { eventId: event._id, resource };
}

export async function confirmParticipation(body, user) {
  const { eventId, userId, verified } = body;
  const event = await getEvent(eventId);
  authorize(canManage(event, user, "manage_participation"));
  if (!(await Registration.exists({ eventId, userId, status: "Registered" })))
    throw fail(409, "Only registered participants can be verified");
  const resource = await Attendance.findOneAndUpdate(
    { eventId, userId },
    { $set: { verified, verifiedBy: user._id, verifiedAt: new Date() } },
    { new: true, upsert: true, runValidators: true },
  );
  return { eventId: event._id, resource };
}
