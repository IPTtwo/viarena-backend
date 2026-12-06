import { checkValidation } from "../validators/common.js";
import { requireAuth } from "../src/middleware/auth.js";
import { asyncHandler } from "../src/utils/http.js";
import { updateProfile } from "../services/user.js";

export const updateMe = [
  requireAuth,
  asyncHandler(async (req, res) => {
    checkValidation(req);
    const updates = req.body;
    res.json({ user: await updateProfile(req.user._id, updates) });
  }),
];
