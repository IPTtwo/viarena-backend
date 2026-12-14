import { jsonHandler } from "./json-handler.js";
import * as service from "../services/workspace.js";

export const getWorkspace = jsonHandler(service.getWorkspace);

export const getJoinCode = jsonHandler(service.getJoinCode);

export const performAction = jsonHandler(service.performAction);
