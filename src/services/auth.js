import { sessionDurationMs } from "../config/http.js";
import { fail } from "../utils/http.js";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User.js";
import Session from "../models/Session.js";
const hashToken = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");
const isSessionToken = (value) =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

const newToken = () => crypto.randomBytes(32).toString("hex");

export async function createParticipant({ name, email, studentId, password }) {
  if (await User.exists({ $or: [{ email }, { studentId }] })) {
    throw fail(409, "Email or student ID already registered");
  }
  return User.create({
    name,
    email,
    studentId,
    passwordHash: await bcrypt.hash(password, 12),
    roles: ["Participant"],
  });
}

export async function authenticate(email, password) {
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw fail(401, "Invalid credentials");
  }
  const rawToken = newToken();
  const maxAge = sessionDurationMs();
  await Session.create({
    userId: user._id,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + maxAge),
  });
  return { user, rawToken, maxAge };
}

export async function removeSession(rawToken) {
  if (isSessionToken(rawToken))
    await Session.deleteOne({ tokenHash: hashToken(rawToken) });
}

export async function issuePasswordReset(email) {
  const user = await User.findOne({ email });
  if (!user) return null;
  const token = newToken();
  user.resetHash = hashToken(token);
  user.resetExpires = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();
  return token;
}

export async function resetPassword(token, password) {
  const resetHash = hashToken(token);
  if (!(await User.exists({ resetHash, resetExpires: { $gt: new Date() } })))
    throw fail(400, "Invalid or expired reset token");
  const passwordHash = await bcrypt.hash(password, 12);
  await mongoose.connection.transaction(async (session) => {
    const user = await User.findOneAndUpdate(
      { resetHash, resetExpires: { $gt: new Date() } },
      {
        $set: { passwordHash },
        $unset: { resetHash: 1, resetExpires: 1 },
      },
      { session },
    ).select("_id");
    if (!user) {
      throw fail(400, "Invalid or expired reset token");
    }
    await Session.deleteMany({ userId: user._id }, { session });
  });
}

export async function restoreSession(raw) {
  if (!isSessionToken(raw)) return null;
  const session = await Session.findOne({
    tokenHash: hashToken(raw),
    expiresAt: { $gt: new Date() },
  });
  if (!session) return null;
  const user = await User.findById(session.userId);
  return user ? { user, session } : null;
}
