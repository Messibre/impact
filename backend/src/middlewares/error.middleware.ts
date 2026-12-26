import { ErrorRequestHandler, Request } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { ApiError } from "../utils/ApiError";
import { sendResponse } from "../utils/ApiResponse";
import { describeError } from "../utils/log";

const LARGEST_UPLOAD = 110 * 1024 * 1024;

/**
 * An answer sent while a phone is still uploading arrives there as a broken
 * connection. So read the rest first, without keeping it, then answer.
 */
async function finishReading(req: Request) {
  if (req.complete || Number(req.headers["content-length"] ?? 0) > LARGEST_UPLOAD) return;
  await new Promise((done) => {
    req.once("end", done).once("close", done).once("error", done);
    req.unpipe();
    req.resume();
  });
}

// Every error in the app ends here.
export const errorMiddleware: ErrorRequestHandler = async (err, req, res, next) => {
  if (res.headersSent) return next(err);
  await finishReading(req);
  if (err instanceof ApiError) return void sendResponse(res, err.statusCode, err.message, null);
  if (err instanceof ZodError) return void sendResponse(res, 400, err.issues[0]?.message ?? "Invalid request", null);
  if (err instanceof MulterError) {
    return err.code === "LIMIT_FILE_SIZE"
      ? void sendResponse(res, 413, "This file is too large", null)
      : void sendResponse(res, 400, "The upload was not complete or has the wrong form", null);
  }
  // Broken JSON, a body that is too large, a broken address, a cut-off upload.
  const status = Number((err as { status?: number })?.status);
  if (status >= 400 && status < 500) return void sendResponse(res, status, "The request could not be read", null);
  if (/unexpected end of form|malformed part header|multipart: boundary/i.test(String((err as Error)?.message))) {
    return void sendResponse(res, 400, "The upload was not complete", null);
  }
  console.error("[unhandled error]", describeError(err));
  sendResponse(res, 500, "Something went wrong on our side. Please try again.", null);
};
