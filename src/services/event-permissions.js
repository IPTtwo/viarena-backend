const equivalent = {
  edit: ["edit", "manage_event"],
  publish: ["publish", "manage_event"],
  viewRegistrations: [
    "viewRegistrations",
    "manage_registrations",
    "manage_teams",
    "manage_participation",
  ],
  manageRegistrations: ["manageRegistrations", "manage_registrations"],
};

export function canManage(event, user, permission = "edit") {
  if (!user) return false;
  if (user.roles.includes("Admin")) return true;
  if (
    String(event.ownerId) === String(user._id) &&
    user.roles.includes("Organizer")
  )
    return true;
  const accepted = equivalent[permission] || [permission];
  return !!event.coOrganizers?.some(
    (c) =>
      String(c.userId) === String(user._id) &&
      c.permissions.some((value) => accepted.includes(value)),
  );
}
