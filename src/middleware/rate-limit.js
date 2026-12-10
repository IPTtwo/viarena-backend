import rateLimit from "express-rate-limit";

export function limitRequests(limit, windowMs) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Try again later." },
  });
}
