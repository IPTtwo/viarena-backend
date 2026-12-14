import { asyncHandler } from "../utils/http.js";
import { checkValidation } from "../validators/common.js";

export function jsonHandler(service, status = 200) {
  return asyncHandler(async (req, res) => {
    checkValidation(req);
    const { params, query, body, user } = req;
    const result = await service({ params, query, body, user });
    res.status(status).json(result);
  });
}
