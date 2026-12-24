import type { IssueForm } from "../../hooks/useAdmin";
import { formatSize } from "../../lib/format";

/** The same limits as the server (certificate.schema.ts, upload.middleware.ts, fileType.ts), checked before anything is sent. */
export type IssueProblems = Partial<Record<keyof IssueForm, string>>;

export const emptyIssue: IssueForm = { workshopName: "", region: "", sdgIndicator: "", milestoneDate: "", coverageAmount: "", image: null };

export const GOALS = [
  "No poverty",
  "Zero hunger",
  "Good health and well-being",
  "Quality education",
  "Gender equality",
  "Clean water and sanitation",
  "Affordable and clean energy",
  "Decent work and economic growth",
  "Industry, innovation and infrastructure",
  "Reduced inequalities",
  "Sustainable cities and communities",
  "Responsible consumption and production",
  "Climate action",
  "Life below water",
  "Life on land",
  "Peace, justice and strong institutions",
  "Partnerships for the goals",
].map((goal, i) => `SDG ${i + 1}: ${goal}`);

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const MAX_COVERAGE = 2_147_483_647;

/** Today where the admin is. The server allows one day more than UTC, so this day always passes there. */
export function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function textProblem(value: string, label: string, max: number): string | undefined {
  const text = value.trim();
  if (!text) return `Please fill in the ${label}.`;
  if (text.length > max) return `This is too long. It has ${text.length} characters, and ${max} are allowed.`;
  if (/\p{Cc}/u.test(text)) return "This contains characters that cannot be used. Please type it again.";
  if (/@|(\d[\s-]?){7,}/.test(text)) return "Please take out the e-mail address or phone number.";
}

function dateProblem(day: string): string | undefined {
  if (!day) return "Please choose the full date.";
  const date = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return "This date does not exist.";
  if (date.getTime() < 0) return "This date is too far in the past.";
  if (day > today()) return "This date is in the future. A certificate is for something that already happened.";
}

function coverageProblem(typed: string): string | undefined {
  const text = typed.trim();
  if (!text) return;
  if (!/^\d+$/.test(text)) return "Please write a whole number, only digits, for example 24.";
  if (Number(text) < 1) return "The number must be at least 1. Leave the field empty if you have no number.";
  if (Number(text) > MAX_COVERAGE) return "This number is too large.";
}

export function issueProblems(form: IssueForm): IssueProblems {
  const problems: IssueProblems = {
    workshopName: textProblem(form.workshopName, "workshop name", 120),
    region: textProblem(form.region, "region", 120),
    sdgIndicator: textProblem(form.sdgIndicator, "goal", 60),
    milestoneDate: dateProblem(form.milestoneDate),
    coverageAmount: coverageProblem(form.coverageAmount),
  };
  return Object.fromEntries(Object.entries(problems).filter(([, problem]) => problem));
}

/** Decided by the first bytes, like on the server. Names and types of files are often wrong. */
export async function photoProblem(file: File): Promise<string | null> {
  if (file.size > MAX_PHOTO_BYTES) return `This photo is too large (${formatSize(file.size)}). The limit is 15 MB.`;
  const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (head.startsWith("\xff\xd8\xff") || head.startsWith("\x89PNG\r\n\x1a\n") || /^RIFF[^]{4}WEBP/.test(head)) return null;
  if (/^[^]{4}ftyp(hei|hev|mif1|msf1)/.test(head)) {
    return "This photo has the format HEIC, which cannot be used here. Save it as JPEG, or take a new photo. On an iPhone, first open Settings, Camera, Formats and choose “Most Compatible”.";
  }
  return "This file cannot be used. Please choose a photo in the format JPEG, PNG or WebP.";
}
