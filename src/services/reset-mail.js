import { getClientOrigins } from "../config/http.js";
import { fail } from "../utils/http.js";
import { issuePasswordReset } from "./auth.js";

export async function sendReset(email) {
  const {
    NODE_ENV,
    LOG_DEV_RESET_LINKS,
    RESEND_API_KEY,
    RESET_FROM,
    RESET_BASE_URL,
  } = process.env;
  const preview = NODE_ENV === "development" && LOG_DEV_RESET_LINKS === "true";
  const unavailable = () =>
    fail(503, "Password recovery is unavailable. Try again later.");
  if (!preview && (!RESEND_API_KEY || !RESET_FROM || !RESET_BASE_URL))
    throw unavailable();
  let link;
  try {
    link = new URL(RESET_BASE_URL || "http://localhost:5173/reset-password");
  } catch {
    throw unavailable();
  }
  const origins = getClientOrigins();
  if (
    !origins.includes(link.origin) ||
    link.username ||
    link.password ||
    link.pathname !== "/reset-password" ||
    (!preview && link.protocol !== "https:")
  )
    throw unavailable();
  const token = await issuePasswordReset(email);
  if (!token) return;
  link.searchParams.set("token", token);
  if (preview) {
    console.log("DEV RESET LINK:", link.href);
    return;
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from: RESET_FROM,
        to: [email],
        subject: "Reset your ViArena password",
        text:
          "Use this link within 15 minutes to reset your ViArena password. If you did not request this, ignore this email.\n\n" +
          link.href,
      }),
    });
    if (!response.ok || !(await response.json()).id) throw unavailable();
  } catch {
    throw unavailable();
  }
}
