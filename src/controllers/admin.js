import { jsonHandler } from "./json-handler.js";
import * as service from "../services/admin.js";

export const getUsers = jsonHandler(service.getUsers);

export const getUserById = jsonHandler(service.getUserById);

export const setOrganizerRole = jsonHandler(service.setOrganizerRole);

export const getRoleHistory = jsonHandler(service.getRoleHistory);
