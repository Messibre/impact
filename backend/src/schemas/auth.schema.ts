import { z } from "zod";
import { normalizeCertificateId } from "../utils/certificateId";

export const founderLoginSchema = z.object({
  certificateId: z.string().transform((v) => normalizeCertificateId(v)),
  password: z.string().min(1, "Please type the password").max(200, "Wrong password"),
});
