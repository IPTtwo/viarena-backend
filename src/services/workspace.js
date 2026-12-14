import AuditLog from "../models/AuditLog.js";
import { fail } from "../utils/http.js";
import {
  createTeam,
  placeMember,
  assignTeamRole,
  saveTask,
  updateTaskStatus,
} from "./workspace/teams.js";
import {
  saveSchedule,
  removeSchedule,
  saveStream,
  confirmParticipation,
} from "./workspace/program.js";
import { setCoOrganizer, reassignEventOwner } from "./workspace/staff.js";
import { generateJoinCode, disableJoinCode } from "./workspace/join-codes.js";
export { getWorkspace } from "./workspace/snapshot.js";
export { getJoinCode } from "./workspace/join-codes.js";

const actions = {
  createTeam,
  placeMember,
  assignTeamRole,
  saveTask,
  updateTaskStatus,
  saveSchedule,
  removeSchedule,
  saveStream,
  confirmParticipation,
  setCoOrganizer,
  reassignEventOwner,
  generateJoinCode,
  disableJoinCode,
};

export async function performAction({ params, body, user }) {
  const { action } = params;
  if (!Object.hasOwn(actions, action))
    throw fail(404, "Unknown workspace action");
  const { eventId, resource } = await actions[action](body, user);
  await AuditLog.create({
    actorId: user._id,
    eventId,
    action,
    details: { resourceId: resource?._id },
  });
  return { resource };
}
