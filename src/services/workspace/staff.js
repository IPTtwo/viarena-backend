import { getEvent } from "../event-lookup.js";
import { fail } from "../../utils/http.js";
import { isOwnerOrAdmin, authorize } from "./access.js";
import User from "../../models/User.js";

export async function setCoOrganizer(body, user) {
  const { eventId, userId, permissions: grants, remove } = body;
  const event = await getEvent(eventId);
  authorize(isOwnerOrAdmin(event, user));
  if (String(event.ownerId) === userId)
    throw fail(409, "The owner already manages this event");
  if (!(await User.exists({ _id: userId }))) throw fail(404, "User not found");
  event.coOrganizers = event.coOrganizers.filter(
    (v) => String(v.userId) !== userId,
  );
  if (!remove)
    event.coOrganizers.push({ userId, permissions: [...new Set(grants)] });
  const resource = await event.save();
  return { eventId: event._id, resource };
}

export async function reassignEventOwner(body, user) {
  const { eventId, userId } = body;
  authorize(user.roles.includes("Admin"));
  const event = await getEvent(eventId);
  if (!(await User.exists({ _id: userId, roles: "Organizer" })))
    throw fail(409, "New owner must be an active Organizer");
  event.ownerId = userId;
  event.coOrganizers = event.coOrganizers.filter(
    (v) => String(v.userId) !== userId,
  );
  const resource = await event.save();
  return { eventId: event._id, resource };
}
