import type { Draft, DraftPerson } from "./draft";
import { formatSize } from "./format";

/** The same limits as the server, checked before anything is uploaded. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_SECONDS = 30;
export const MIN_VOICE_SECONDS = 3;
export const MIN_SENTENCE = 5;
export const MAX_SENTENCE = 300;
export const MAX_NAME = 100;

export const isPhoto = (file: File) => file.type.startsWith("image/");

export function voiceProblem(file: File, seconds: number | null): string | null {
  if (!file.size) return "This file is empty. Please record again.";
  if (file.size > MAX_FILE_BYTES) return `This file is too large (${formatSize(file.size)}). The limit is 50 MB.`;
  if (file.type && !/^(audio|video)\//.test(file.type)) return "This is not a sound file.";
  if (seconds !== null && seconds < MIN_VOICE_SECONDS) return "This is too short. Please speak for at least 3 seconds.";
  return null;
}

export function clipProblem(file: File): string | null {
  if (!file.size) return "This file is empty. Please choose another one.";
  if (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
    return "This photo format (HEIC) is not supported. Take a new photo here, or choose a JPEG photo.";
  }
  if (file.type && !/^video\/|^image\/(jpeg|png|webp)$/.test(file.type)) return "Please choose a video or a photo (JPEG, PNG or WebP).";
  if (file.size > MAX_FILE_BYTES) {
    return `This file is too large (${formatSize(file.size)}). The limit is 50 MB. Record a shorter clip, or use a photo.`;
  }
  return null;
}

/** Private people whose name stands in the sentence. Everybody can read the sentence. */
export function privateNamesIn(sentence: string, people: Pick<DraftPerson, "name" | "consentPublic">[]): string[] {
  const text = sentence.normalize("NFKC").toLowerCase();
  const mentions = (name: string) =>
    name.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).some((part) => {
      if (part.length < 2) return false;
      if (!/^[\p{Script=Latin}\p{N}\p{M}]+$/u.test(part)) return text.includes(part);
      return new RegExp(`(?<![\\p{L}\\p{N}])${part}(?![\\p{L}\\p{N}])`, "u").test(text);
    });
  return people.filter((p) => p.consentPublic === false && mentions(p.name)).map((p) => p.name.trim());
}

/** What still stops this story from being sent, by step. Empty means ready. */
export interface DraftProblems {
  voice?: string;
  clip?: string;
  sentence?: string;
  people?: string;
}

export function draftProblems(d: Draft): DraftProblems {
  const problems: DraftProblems = {};
  if (!d.voice) problems.voice = "Record or choose a voice message first.";
  if (!d.clip) problems.clip = "Record or choose a clip or a photo first.";
  if (d.sentence.trim().length < MIN_SENTENCE) problems.sentence = "Write one short sentence, at least 5 characters.";
  if (d.people.length === 0) {
    if (!d.nobodyRecognisable) problems.people = "Add each person, or confirm that nobody can be recognised.";
  } else if (d.people.some((p) => !p.name.trim())) {
    problems.people = "Write a name for every person, or remove the empty row.";
  } else if (d.people.some((p) => p.consentPublic === null)) {
    problems.people = "Choose public or private for every person.";
  }
  if (!problems.people && !problems.sentence) {
    const names = privateNamesIn(d.sentence, d.people);
    if (names.length) problems.sentence = `Your sentence names ${names.join(" and ")}, who chose private. Take the name out.`;
  }
  return problems;
}
