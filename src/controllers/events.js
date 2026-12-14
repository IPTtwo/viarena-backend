import { fail } from "../utils/http.js";
import * as service from "../services/events.js";
import { checkValidation } from "../validators/common.js";

export async function getEvents(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getEvents({
      params: req.params,
      query: req.query,
      body: req.body,
      user: req.user,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getEventById(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getEventById({
      params: req.params,
      query: req.query,
      body: req.body,
      user: req.user,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getEventCover(req, res, next) {
  try {
    checkValidation(req);
    const { event } = await service.getEventById({ params: req.params, user: req.user });
    const prefix = /^data:image\/(png|jpeg|webp);base64,/.exec(event.cover);
    if (!prefix) throw fail(404, "Cover not found");
    res.set("Cache-Control", "private, no-cache")
      .type("image/" + prefix[1])
      .send(Buffer.from(event.cover.slice(prefix[0].length), "base64"));
  } catch (error) {
    next(error);
  }
}

export async function addEvent(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.addEvent({
      params: req.params,
      query: req.query,
      body: req.body,
      user: req.user,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function updateEvent(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.updateEvent({
      params: req.params,
      query: req.query,
      body: req.body,
      user: req.user,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function unpublishEvent(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.unpublishEvent({
      params: req.params,
      query: req.query,
      body: req.body,
      user: req.user,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function publishEvent(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.publishEvent({
      params: req.params,
      query: req.query,
      body: req.body,
      user: req.user,
    });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function deleteEvent(req, res, next) {
  try {
    checkValidation(req);
    res.json(await service.deleteEvent({ params: req.params, user: req.user }));
  } catch (error) {
    next(error);
  }
}
