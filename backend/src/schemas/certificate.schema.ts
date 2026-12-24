import { z } from "zod";

// What is written on-chain is public and cannot be edited, so nothing may be
// rejected after this point.
const publicText = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} can have at most ${max} characters`)
    .regex(/^[^\p{Cc}]*$/u, `${label} contains characters that cannot be used`)
    .refine((v) => !/@|(\d[\s-]?){7,}/.test(v), `${label} must not contain an e-mail address or a phone number`);

const DAY_MS = 24 * 60 * 60 * 1000;

export const issueCertificateSchema = z.object({
  issueId: z.uuid("Please reload this page and try again"),
  workshopName: publicText("Workshop name", 120),
  region: publicText("Region", 120),
  sdgIndicator: publicText("SDG goal", 60),
  milestoneDate: z
    .string({ error: "The date is required" })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "The date must look like 2026-03-10")
    .transform((day, ctx) => {
      const date = new Date(`${day}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
        ctx.addIssue({ code: "custom", message: "This date does not exist" });
      } else if (date.getTime() < 0) {
        ctx.addIssue({ code: "custom", message: "The date is too far in the past" });
      } else if (date.getTime() > Date.now() + DAY_MS) {
        // One day of room: it can already be tomorrow where the admin lives.
        ctx.addIssue({ code: "custom", message: "The date is in the future. A certificate is for something that happened" });
      }
      return date;
    }),
  coverageAmount: z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? null : v),
    z.coerce
      .number({ error: "Coverage must be a whole number" })
      .int("Coverage must be a whole number")
      .min(1, "Coverage must be at least 1")
      .max(2_147_483_647, "Coverage is too large")
      .nullable()
  ),
});

export type IssueRequest = z.infer<typeof issueCertificateSchema>;
