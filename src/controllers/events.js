import { jsonHandler } from "./json-handler.js";
import { fail } from "../utils/http.js";
import * as service from "../services/events.js";
import { checkValidation } from "../validators/common.js";

export const getEvents = jsonHandler(service.getEvents);

export const getEventById = jsonHandler(service.getEventById);

export async function getEventCover(req, res, next) {
  try {
    checkValidation(req);
    const { event } = await service.getEventById({
      params: req.params,
      user: req.user,
    });
    const prefix = /^data:image\/(png|jpeg|webp);base64,/.exec(event.cover);
    if (!prefix) throw fail(404, "Cover not found");
    res
      .set("Cache-Control", "private, no-cache")
      .type("image/" + prefix[1])
      .send(Buffer.from(event.cover.slice(prefix[0].length), "base64"));
  } catch (error) {
    next(error);
  }
}

export const addEvent = jsonHandler(service.addEvent, 201);

export const updateEvent = jsonHandler(service.updateEvent);

export const unpublishEvent = jsonHandler(service.unpublishEvent);

export const publishEvent = jsonHandler(service.publishEvent);

export const deleteEvent = jsonHandler(service.deleteEvent);
