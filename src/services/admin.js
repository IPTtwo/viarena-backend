import User from "../models/User.js";
import Event from "../models/Event.js";
import AuditLog from "../models/AuditLog.js";

import { fail, validId } from "../utils/http.js";
async function findUser(id) {
  if (!validId(id)) throw fail(400, "Invalid user ID");
  const user = await User.findById(id);
  if (!user) throw fail(404, "User not found");
  return user;
}

export async function getUsers({ query = {} } = {}) {
  const page = Math.max(1, Number(query.page) || 1),
    limit = 20;
  const [users, total] = await Promise.all([
    User.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(),
  ]);
  return { users, total, page };
}

export async function getUserById({ params } = {}) {
  const user = await findUser(params.userId);
  return { user };
}

export async function setOrganizerRole({ params, body, user: actor } = {}) {
  const { grant, reason } = body;
  const user = await findUser(params.userId);
  if (String(user._id) === String(actor._id) || user.roles.includes("Admin"))
    throw fail(403, "This account cannot be changed");
  if (!grant && (await Event.exists({ ownerId: user._id })))
    throw fail(409, "Reassign owned events before revoking Organizer");
  const previousRoles = [...user.roles];
  if (grant && !user.roles.includes("Organizer")) user.roles.push("Organizer");
  if (!grant) user.roles = user.roles.filter((r) => r !== "Organizer");
  await user.save();
  await AuditLog.create({
    actorId: actor._id,
    targetUserId: user._id,
    action: grant ? "role.organizer.grant" : "role.organizer.revoke",
    reason,
    details: { previousRoles, nextRoles: [...user.roles] },
  });
  return { user };
}

export async function getRoleHistory({ params } = {}) {
  if (!validId(params.userId)) throw fail(400, "Invalid user ID");
  const logs = await AuditLog.find({
    targetUserId: params.userId,
    action: /^role\./,
  })
    .sort({ createdAt: -1 })
    .limit(100);
  return { logs };
}
