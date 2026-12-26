import "dotenv/config";
import { z } from "zod";

/**
 * Every setting the server needs, checked once at start. A missing or broken
 * value stops the start with one message that names all of them, instead of
 * surfacing later as "undefined" in a printed QR code.
 */

const required = (hint: string) => z.string({ error: `is missing. ${hint}` }).trim().min(1, `is missing. ${hint}`);
const secret = (hint: string) =>
  required(hint)
    .min(16, "is too short. Use at least 32 random characters")
    .refine((v) => !/^replace-with/i.test(v), "still has the example value");
const wholeNumber = (fallback: number, min: number) =>
  z.preprocess(
    (v) => (v === undefined || v === "" ? fallback : v),
    z.coerce.number({ error: "must be a whole number" }).int("must be a whole number").min(min, `must be at least ${min}`)
  );

const settings = z.object({
  PORT: wholeNumber(4000, 1),
  DATABASE_URL: required("The PostgreSQL address").regex(/^postgres(ql)?:\/\//, "must start with postgresql://"),
  JWT_SECRET: secret("A long random text that signs founder logins"),
  JWT_EXPIRES_IN_SECONDS: wholeNumber(3600, 60),
  ADMIN_TOKEN: secret("A long random text that protects the admin page"),
  SEPOLIA_RPC_URL: required("The address of a Sepolia node").regex(/^https?:\/\//, "must start with https://"),
  SIGNER_PRIVATE_KEY: required("The key of the wallet that signs certificates").regex(
    /^(0x)?[0-9a-fA-F]{64}$/,
    "must be 64 hexadecimal characters"
  ),
  EAS_SCHEMA_UID: required("The id printed by npm run eas:register-schema").regex(
    /^0x[0-9a-fA-F]{64}$/,
    "must be 0x followed by 64 hexadecimal characters"
  ),
  // Both have a safe fallback in eas.config.ts.
  EAS_CONTRACT_ADDRESS: z.string().optional(),
  EAS_SCHEMA_REGISTRY_ADDRESS: z.string().optional(),
  /** Wallets that signed older certificates and are still trusted. */
  EAS_PREVIOUS_SIGNERS: z
    .string()
    .default("")
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(z.string().regex(/^0x[0-9a-fA-F]{40}$/, "must be a comma separated list of wallet addresses"))),
  CLOUDINARY_CLOUD_NAME: required("Cloudinary stores the blurred workshop photos"),
  CLOUDINARY_API_KEY: required("Cloudinary stores the blurred workshop photos"),
  CLOUDINARY_API_SECRET: required("Cloudinary stores the blurred workshop photos"),
  STORAGE_MODE: z.literal("local", { error: 'only "local" is supported' }).default("local"),
  STORAGE_LOCAL_DIR: z.string().trim().min(1).default("./uploads"),
  PUBLIC_APP_BASE_URL: required("The public address of the website, used in QR codes")
    .regex(/^https?:\/\/[^\s/]+/, "must be a full address such as https://example.org")
    .transform((v) => v.replace(/\/+$/, "")),
  /** How many proxies stand in front of the server. Decides whose address the limits count. */
  TRUST_PROXY_HOPS: wholeNumber(0, 0),
  /** Shown to visitors as the organisation behind the certificates. */
  ISSUER_NAME: z.string().trim().default(""),
  FRONTEND_DIST_DIR: z.string().optional(),
});

export type Env = z.infer<typeof settings>;

export class SettingsError extends Error {}

export function readSettings(source: NodeJS.ProcessEnv): Env {
  const result = settings.safeParse(source);
  if (result.success) return result.data;
  const lines = new Map<string, string>();
  for (const issue of result.error.issues) {
    const name = String(issue.path[0]);
    if (!lines.has(name)) lines.set(name, `  ${name} ${issue.message}`);
  }
  throw new SettingsError(
    `The server cannot start. Fix these settings (see backend/.env.example):\n${[...lines.values()].join("\n")}`
  );
}

let cached: Env | null = null;

/** The checked settings. Read on first use, so scripts and tests can set them first. */
export const env = new Proxy({} as Env, {
  get(_target, name: string) {
    cached ??= readSettings(process.env);
    return cached[name as keyof Env];
  },
});
