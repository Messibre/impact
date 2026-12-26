import { Router } from "express";
import { checkIssue, issueCertificate, newPassword, overview } from "../controllers/admin.controller";
import { adminAuthMiddleware } from "../middlewares/adminAuth.middleware";
import { Limits } from "../middlewares/rateLimit.middleware";
import { photoFile, removeUploadsAfterwards } from "../middlewares/upload.middleware";
import { certificateIdParam } from "../utils/certificateId";

export function adminRoutes(limits: Limits) {
  const router = Router();
  router.param("certificateId", certificateIdParam);
  router.use(limits.admin, adminAuthMiddleware);
  router.get("/overview", overview);
  router.post("/certificates", removeUploadsAfterwards, photoFile, issueCertificate);
  router.post("/issues/:issueId/check", checkIssue);
  router.post("/certificates/:certificateId/password", newPassword);
  return router;
}
