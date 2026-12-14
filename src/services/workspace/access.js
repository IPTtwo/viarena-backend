import { canManage } from "../event-permissions.js";
import { fail } from "../../utils/http.js";
export const canManageTeams = (event, user) =>
  canManage(event, user, "manage_teams");
export const isOwnerOrAdmin = (event, user) =>
  user.roles.includes("Admin") || String(event.ownerId) === String(user._id);
export const authorize = (allowed) => {
  if (!allowed) throw fail(403, "Forbidden");
};
