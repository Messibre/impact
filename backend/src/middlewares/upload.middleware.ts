import { randomUUID } from "crypto";
import fs from "fs/promises";
import { RequestHandler } from "express";
import multer from "multer";
import { incomingDir } from "../services/storage.service";

const MB = 1024 * 1024;

// Straight to disk: two 50 MB files in memory would be enough to stop a small
// server. The names the browser sent are dropped here and never used.
const toDisk = multer.diskStorage({
  destination: (_req, _file, done) => done(null, incomingDir()),
  filename: (_req, _file, done) => done(null, randomUUID()),
});
const limits = { fields: 10, fieldSize: 100 * 1024, fieldNameSize: 100, headerPairs: 50 };

export const storyFiles = multer({ storage: toDisk, limits: { ...limits, fileSize: 50 * MB, files: 2 } }).fields([
  { name: "voice", maxCount: 1 },
  { name: "clip", maxCount: 1 },
]);

export const photoFile = multer({ storage: toDisk, limits: { ...limits, fileSize: 15 * MB, files: 1 } }).single("image");

export function uploadedFiles(req: Parameters<RequestHandler>[0]): Record<string, Express.Multer.File | undefined> {
  if (req.file) return { [req.file.fieldname]: req.file };
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  return Object.fromEntries(Object.entries(files).map(([name, list]) => [name, list[0]]));
}

/** Uploaded files never outlive their request. What is kept was moved away before. */
export const removeUploadsAfterwards: RequestHandler = (req, res, next) => {
  res.on("close", () => {
    for (const file of Object.values(uploadedFiles(req))) void fs.rm(file!.path, { force: true }).catch(() => undefined);
  });
  next();
};
