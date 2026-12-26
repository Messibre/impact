import { Router } from "express";
import * as story from "../controllers/story.controller";
import { founderAuthMiddleware } from "../middlewares/founderAuth.middleware";
import { Limits } from "../middlewares/rateLimit.middleware";
import { removeUploadsAfterwards, storyFiles } from "../middlewares/upload.middleware";
import { assertNoStory } from "../services/story.service";
import { asyncHandler } from "../utils/asyncHandler";
import { certificateIdParam } from "../utils/certificateId";

export function storyRoutes(limits: Limits) {
  const router = Router();
  router.param("certificateId", certificateIdParam);

  router.get("/story/:certificateId", limits.visitor, story.getPublicStory);
  router.get("/story/:certificateId/proof", limits.visitor, story.getStoryProof);
  router.get("/story/:certificateId/clip", limits.video, story.getPublicClip);

  const founder = [limits.founder, founderAuthMiddleware];
  router.get("/certificates/:certificateId/story", founder, story.getFounderStory);
  router.get("/certificates/:certificateId/story/clip", founder, story.getFounderClip);
  router.post(
    "/certificates/:certificateId/story",
    founder,
    // Before the files are read: a second story is refused without an upload.
    asyncHandler(async (req, _res, next) => {
      await assertNoStory(req.params.certificateId);
      next();
    }),
    removeUploadsAfterwards,
    storyFiles,
    story.uploadStory
  );
  router.post("/certificates/:certificateId/story/video", founder, story.remakeVideo);
  router.patch("/certificates/:certificateId/consent", founder, story.updateConsent);
  router.delete("/certificates/:certificateId/story", founder, story.deleteStory);
  return router;
}
