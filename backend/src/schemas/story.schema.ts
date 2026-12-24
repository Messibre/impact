import { z } from "zod";

const text = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, min > 1 ? `${label} needs at least ${min} characters` : `${label} is required`)
    .max(max, `${label} can have at most ${max} characters`)
    .regex(/^[^\p{Cc}]*$/u, `${label} contains characters that cannot be used`);

// NO-DEFAULT-CONSENT GUARDRAIL: consentPublic has no default and is required
// on every person. A missing value fails here, before it reaches the database.
const personSchema = z.object({
  name: text("Every name", 1, 100),
  role: z
    .string()
    .trim()
    .max(100, "A role can have at most 100 characters")
    .regex(/^[^\p{Cc}]*$/u, "A role contains characters that cannot be used")
    .nullish()
    .transform((v) => v || null),
  consentPublic: z.boolean({ error: "Choose public or private for every person" }),
});

export const storySchema = z
  .object({
    milestoneText: text("The sentence", 5, 300),
    people: z.array(personSchema, { error: "Please say who is in the story" }).max(50, "You can add at most 50 people"),
    /** Must be said out loud: an empty list alone could be a mistake, and it makes the video public. */
    nobodyRecognisable: z.boolean(),
  })
  .refine((s) => s.people.length > 0 !== s.nobodyRecognisable, {
    error: "Add the people in the story, or confirm that nobody can be recognised",
  });

export type StoryRequest = z.infer<typeof storySchema>;

export const consentUpdateSchema = z.object({
  people: z
    .array(z.object({ id: z.uuid(), consentPublic: z.boolean({ error: "Choose public or private" }) }))
    .min(1)
    .max(50)
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, { error: "Each person can appear only once" }),
});
