import { Router } from "express";
import { Limits } from "../middlewares/rateLimit.middleware";
import { founderLoginSchema } from "../schemas/auth.schema";
import { authenticateFounder } from "../services/auth.service";
import { ApiError } from "../utils/ApiError";
import { sendResponse } from "../utils/ApiResponse";
import { asyncHandler } from "../utils/asyncHandler";

export function authRoutes(limits: Limits) {
  const router = Router();
  router.post(
    "/founder-login",
    limits.loginPerAddress,
    limits.loginPerCertificate,
    asyncHandler(async (req, res) => {
      const { certificateId, password } = founderLoginSchema.parse(req.body);
      if (!certificateId) throw new ApiError(404, "Certificate not found");
      const { token, expiresIn } = await authenticateFounder(certificateId, password);
      sendResponse(res, 200, "Login successful", { token, certificateId, expiresIn });
    })
  );
  return router;
}
