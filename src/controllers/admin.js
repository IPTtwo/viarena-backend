import * as service from "../services/admin.js";
import { checkValidation } from "../validators/common.js";

export async function getUsers(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getUsers({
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

export async function getUserById(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getUserById({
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

export async function setOrganizerRole(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.setOrganizerRole({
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

export async function getRoleHistory(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getRoleHistory({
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
