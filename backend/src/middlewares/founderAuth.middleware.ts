import { isCurrentLogin } from "../services/auth.service";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";
import { bearerToken } from "../utils/bearerToken";
import { FounderTokenPayload, verifyFounderToken } from "../utils/jwt";

// A login is valid for exactly one certificate, and only while the password it
// was made with is still the current one.
export const founderAuthMiddleware = asyncHandler(async (req, _res, next) => {
  const refused = new ApiError(401, "Please log in again");
  let login: FounderTokenPayload;
  try {
    login = verifyFounderToken(bearerToken(req) ?? "");
  } catch {
    throw refused;
  }
  const { certificateId } = req.params;
  if (login.certificateId !== certificateId || !(await isCurrentLogin(certificateId, login.pw))) throw refused;
  next();
});
