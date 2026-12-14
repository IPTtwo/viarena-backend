export const cookieName = () => process.env.COOKIE_NAME || "viarena_session";
export const sessionDurationMs = () =>
  (Number(process.env.SESSION_DAYS) || 7) * 86400000;

export function getClientOrigins() {
  return (process.env.CLIENT_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}
