import { jsonHandler } from "./json-handler.js";
import * as service from "../services/registrations.js";

export const addRegistration = jsonHandler(service.addRegistration, 201);

export const cancelRegistration = jsonHandler(service.cancelRegistration);

export const getMyRegistrations = jsonHandler(service.getMyRegistrations);

export const getRegistrations = jsonHandler(service.getRegistrations);

export const removeRegistration = jsonHandler(service.removeRegistration);
