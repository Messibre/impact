import { createHash } from "crypto";
import type { UploadApiResponse } from "cloudinary";
import { cloudinary } from "../config/cloudinary.config";
import { ApiError } from "../utils/ApiError";
import { describeError } from "../utils/log";
import { blurPhoto } from "./ffmpeg";

/**
 * ARCHITECTURE RULE (mirrors chain.service.ts): this is the ONLY file in the
 * codebase allowed to talk to Cloudinary.
 *
 * PRIVACY: the photo is blurred here, on our own server, before anything is
 * sent. Cloudinary never receives the original, and we never write it to a
 * permanent place.
 */

export interface StoredImage {
  url: string;
  publicId: string;
  /** SHA-256 of exactly the bytes that were stored, recorded with the certificate. */
  hash: string;
}

export async function storeBlurredPhoto(photoPath: string): Promise<StoredImage> {
  let blurred: Buffer;
  try {
    blurred = await blurPhoto(photoPath);
  } catch (err) {
    console.error("[image] could not blur a photo:", describeError(err));
    throw new ApiError(400, "This photo could not be read. Please choose a JPEG or PNG photo.");
  }
  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: "proof-of-impact/certificates", resource_type: "image" },
        (error, uploaded) => (uploaded ? resolve(uploaded) : reject(error))
      );
      stream.on("error", reject);
      stream.end(blurred);
    });
    return {
      url: result.secure_url,
      publicId: result.public_id,
      hash: "0x" + createHash("sha256").update(blurred).digest("hex"),
    };
  } catch (err) {
    console.error("[image] upload failed:", describeError(err));
    throw new ApiError(502, "The photo could not be stored. Nothing was issued.");
  }
}

/** Removes a photo whose certificate was never issued. A failure only wastes space. */
export async function discardPhoto(publicId: string): Promise<void> {
  await cloudinary.uploader
    .destroy(publicId)
    .catch((err: unknown) => console.error("[image] could not remove an unused photo:", describeError(err)));
}
