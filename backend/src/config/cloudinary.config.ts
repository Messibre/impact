import { v2 as cloudinary } from "cloudinary";
import { env } from "./env";

// Central place for Cloudinary config. Only image.service.ts should import
// this, the same rule that chain.service.ts and eas.config.ts follow.
cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

export { cloudinary };
