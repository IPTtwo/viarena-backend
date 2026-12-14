import Event from "../models/Event.js";
import { fail, validId } from "../utils/http.js";

export async function getEvent(id, session = null) {
  if (!validId(id)) throw fail(400, "Invalid event ID");
  const event = await Event.findById(id).session(session);
  if (!event) throw fail(404, "Event not found");
  return event;
}
