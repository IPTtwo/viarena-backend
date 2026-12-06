import * as service from "../services/workspace.js";
import { checkValidation } from "../validators/common.js";

export async function getWorkspace(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getWorkspace({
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

export async function getJoinCode(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.getJoinCode({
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

export async function performAction(req, res, next) {
  try {
    checkValidation(req);
    const result = await service.performAction({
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
