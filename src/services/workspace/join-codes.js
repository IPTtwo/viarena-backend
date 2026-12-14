import crypto from "node:crypto";
import { JoinCode } from "../../models/Workspace.js";
import Event from "../../models/Event.js";
import { getEvent } from "../event-lookup.js";
import { fail } from "../../utils/http.js";
import { canManageTeams, authorize } from "./access.js";
export async function getJoinCode({ params }) {
  const code = params.code.toUpperCase();
  const entry = await JoinCode.findOne({ code, enabled: true });
  const event =
    entry &&
    (await Event.exists({ _id: entry.eventId, visibility: "Published" }));
  if (!event) throw fail(404, "This event code is invalid or unavailable");
  return { eventId: event._id };
}

async function setCode({ eventId }, user, enabled) {
  const event = await getEvent(eventId);
  authorize(canManageTeams(event, user));
  const changes = enabled
    ? { code: crypto.randomBytes(4).toString("hex").toUpperCase(), enabled }
    : { enabled };
  const resource = await JoinCode.findOneAndUpdate(
    { eventId },
    { $set: changes },
    { upsert: enabled, new: true },
  );
  return { eventId: event._id, resource };
}
export const generateJoinCode = (body, user) => setCode(body, user, true);
export const disableJoinCode = (body, user) => setCode(body, user, false);
