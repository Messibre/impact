import { Response } from "express";
import { uploadedFiles } from "../middlewares/upload.middleware";
import { consentUpdateSchema, storySchema } from "../schemas/story.schema";
import { getProof } from "../services/proof.service";
import { pathOf } from "../services/storage.service";
import * as stories from "../services/story.service";
import { certificateOfTransaction, publicClipKey, publicStory } from "../services/storyView.service";
import { ApiError } from "../utils/ApiError";
import { sendResponse } from "../utils/ApiResponse";
import { asyncHandler } from "../utils/asyncHandler";

export const getPublicStory = asyncHandler(async (req, res) => {
  const view = await publicStory(req.params.certificateId);
  if (view) return void sendResponse(res, 200, "Story retrieved", view);
  const certificateId = await certificateOfTransaction(req.params.certificateId);
  if (!certificateId) throw new ApiError(404, "Certificate not found");
  sendResponse(res, 404, "This is a transaction number, not a certificate ID", { certificateId });
});

export const getStoryProof = asyncHandler(async (req, res) => {
  if (!(await publicStory(req.params.certificateId))) throw new ApiError(404, "Certificate not found");
  sendResponse(res, 200, "Proof checked", await getProof(req.params.certificateId));
});

/** Streams a video with seeking (byte ranges). Nothing in between may keep a copy. */
function sendVideo(res: Response, key: string) {
  res.sendFile(
    pathOf(key),
    {
      cacheControl: false,
      etag: false,
      lastModified: false,
      headers: { "Cache-Control": "private, no-store", "Content-Type": "video/mp4", "Content-Disposition": "inline" },
    },
    (err) => {
      if (err && !res.headersSent) sendResponse(res, 404, "This video is not available", null);
    }
  );
}

// Consent is read again for every single request, also for every seek.
export const getPublicClip = asyncHandler(async (req, res) => {
  const key = await publicClipKey(req.params.certificateId);
  if (!key) throw new ApiError(404, "This video is not available");
  sendVideo(res, key);
});

export const getFounderClip = asyncHandler(async (req, res) => {
  const story = await stories.findStory(req.params.certificateId);
  const video = story && (await stories.videoState(story));
  if (video?.state !== "ready") throw new ApiError(404, "There is no video yet");
  sendVideo(res, video.key);
});

export const uploadStory = asyncHandler(async (req, res) => {
  const { certificateId } = req.params;
  const { voice, clip } = uploadedFiles(req);
  if (!voice || !clip) throw new ApiError(400, "Voice and clip are both required");
  let people: unknown;
  try {
    people = JSON.parse(req.body.people);
  } catch {
    throw new ApiError(400, "Please say who is in the story");
  }
  const story = storySchema.parse({
    milestoneText: req.body.milestoneText,
    people,
    nobodyRecognisable: req.body.nobodyRecognisable === "true",
  });
  await stories.createStory(certificateId, voice.path, clip.path, story);
  sendResponse(res, 201, "Story saved, the video is being made", { certificateId, status: "generating" });
});

export const getFounderStory = asyncHandler(async (req, res) => {
  sendResponse(res, 200, "Story retrieved", await stories.founderView(req.params.certificateId));
});

export const updateConsent = asyncHandler(async (req, res) => {
  const { people } = consentUpdateSchema.parse(req.body);
  sendResponse(res, 200, "Consent updated", { updated: await stories.setPersonConsent(req.params.certificateId, people) });
});

export const remakeVideo = asyncHandler(async (req, res) => {
  await stories.remakeVideo(req.params.certificateId);
  sendResponse(res, 202, "The video is being made", null);
});

export const deleteStory = asyncHandler(async (req, res) => {
  const { filesDeleted } = await stories.deleteStory(req.params.certificateId);
  sendResponse(res, 200, "Story deleted, the certificate is unchanged", { filesDeleted });
});
