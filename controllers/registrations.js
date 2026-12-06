import * as service from "../services/registrations.js";
import { checkValidation } from "../validators/common.js";

export async function addRegistration(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.addRegistration({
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

export async function cancelRegistration(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.cancelRegistration({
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

export async function getMyRegistrations(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getMyRegistrations({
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

export async function getRegistrations(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getRegistrations({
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

export async function removeRegistration(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.removeRegistration({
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
