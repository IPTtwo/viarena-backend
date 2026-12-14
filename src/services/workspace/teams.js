import { getEvent } from "../event-lookup.js";
import { fail } from "../../utils/http.js";
import { canManageTeams, authorize } from "./access.js";
import { Team, Task } from "../../models/Workspace.js";
import Registration from "../../models/Registration.js";

async function loadTeam(teamId) {
  const team = await Team.findById(teamId);
  if (!team) throw fail(404, "Team not found");
  return { team, event: await getEvent(team.eventId) };
}

function canEditTeam(team, event, user) {
  return (
    canManageTeams(event, user) || String(team.managerId) === String(user._id)
  );
}

export async function createTeam(body, user) {
  const event = await getEvent(body.eventId);
  authorize(canManageTeams(event, user));
  const resource = await Team.create(body);
  return { eventId: event._id, resource };
}

export async function placeMember(body, user) {
  const { teamId, userId, remove } = body;
  const { team, event } = await loadTeam(teamId);
  authorize(canEditTeam(team, event, user));
  if (
    !remove &&
    !(await Registration.exists({
      eventId: event._id,
      userId,
      status: "Registered",
    }))
  )
    throw fail(409, "Only registered participants can join an event team");
  if (remove) {
    team.memberIds = team.memberIds.filter((v) => String(v) !== userId);
    team.handlerIds = team.handlerIds.filter((v) => String(v) !== userId);
    if (String(team.managerId) === userId) team.managerId = null;
  } else if (!team.memberIds.some((v) => String(v) === userId))
    team.memberIds.push(userId);
  const resource = await team.save();
  return { eventId: event._id, resource };
}

export async function assignTeamRole(body, user) {
  const { teamId, userId, role, remove } = body;
  const { team, event } = await loadTeam(teamId);
  authorize(canManageTeams(event, user));
  if (!team.memberIds.some((v) => String(v) === userId))
    throw fail(409, "Assign the participant to the team first");
  if (role === "Manager") {
    if (!remove) team.managerId = userId;
    else if (String(team.managerId) === userId) team.managerId = null;
  } else if (remove) {
    team.handlerIds = team.handlerIds.filter((id) => String(id) !== userId);
  } else if (!team.handlerIds.some((id) => String(id) === userId)) {
    team.handlerIds.push(userId);
  }
  const resource = await team.save();
  return { eventId: event._id, resource };
}

export async function saveTask(body, user) {
  const { teamId, fields, taskId } = body;
  const { team, event } = await loadTeam(teamId);
  authorize(canEditTeam(team, event, user));
  if (!team.memberIds.some((v) => String(v) === fields.assigneeId))
    throw fail(409, "Choose a member of this team");
  const resource = taskId
    ? await Task.findOneAndUpdate(
        { _id: taskId, teamId },
        { $set: fields },
        { new: true, runValidators: true },
      )
    : await Task.create({ ...fields, eventId: event._id, teamId });
  if (!resource) throw fail(404, "Task not found");
  return { eventId: event._id, resource };
}

export async function updateTaskStatus(body, user) {
  const { taskId, status } = body;
  const task = await Task.findById(taskId);
  if (!task) throw fail(404, "Task not found");
  const { team, event } = await loadTeam(task.teamId);
  authorize(
    canEditTeam(team, event, user) ||
      (team.memberIds.some((v) => String(v) === String(user._id)) &&
        String(task.assigneeId) === String(user._id)),
  );
  task.status = status;
  const resource = await task.save();
  return { eventId: event._id, resource };
}
