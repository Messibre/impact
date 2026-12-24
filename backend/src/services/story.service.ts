import fs from "fs/promises";
import { Prisma, type Person, type StoryMedia } from "@prisma/client";
import { prisma } from "../utils/prisma";
import { ApiError } from "../utils/ApiError";
import { checkPicture, voiceSeconds } from "./ffmpeg";
import { detectFileType, FileType } from "./fileType";
import { enqueueGeneration, GenerationError } from "./generator.service";
import { mentions } from "./names";
import { deleteFiles, fileExists, keepFiles, keyFromUrl, markForDeletion, pathOf, reserveFile, urlFromKey } from "./storage.service";
import type { StoryRequest } from "../schemas/story.schema";

/**
 * IMPORTANT, architecture guardrail (spec section 3):
 * This file must NEVER import chain.service.ts, directly or indirectly, so
 * deleting a story can never touch the blockchain. test/architecture.test.ts
 * walks the imports and fails if that changes. The chain is read only in
 * proof.service.ts.
 */

const MIN_VOICE_SECONDS = 3;

export type VideoState =
  | { state: "making" }
  | { state: "ready"; key: string }
  | { state: "failed"; reason: GenerationError };

/** The one place that decides whether a story has a usable video. */
export async function videoState(story: StoryMedia): Promise<VideoState> {
  if (story.generationError) return { state: "failed", reason: story.generationError as GenerationError };
  // Zero attempts: made by the first version, may contain a GPS position. See recoverGeneration().
  if (!story.generatedClipUrl || story.generationAttempts === 0) return { state: "making" };
  const key = keyFromUrl(story.generatedClipUrl);
  return (await fileExists(key)) ? { state: "ready", key } : { state: "failed", reason: "FILES_MISSING" };
}

/** One private person hides the whole video, because we cannot remove a single face or voice. */
export const videoIsPublic = (people: Pick<Person, "consentPublic">[]) => people.every((p) => p.consentPublic === true);

/**
 * The sentence is free text and may name somebody. It is hidden when it
 * contains a name of a private person, and when nobody in the story is public.
 */
export function sentenceIsPublic(sentence: string, people: Pick<Person, "name" | "consentPublic">[]): boolean {
  if (people.length > 0 && people.every((p) => !p.consentPublic)) return false;
  return !people.some((p) => !p.consentPublic && mentions(sentence, p.name));
}

/** A role such as "Teacher of Lina" would name a private Lina. Then visitors get no role. */
export function publicRole(role: string | null, people: Pick<Person, "name" | "consentPublic">[]): string | null {
  return role && people.some((p) => !p.consentPublic && mentions(role, p.name)) ? null : role;
}

export async function assertNoStory(certificateId: string) {
  if (await prisma.storyMedia.count({ where: { certificateId } })) {
    throw new ApiError(409, "This certificate already has a story");
  }
}

export async function createStory(certificateId: string, voicePath: string, clipPath: string, story: StoryRequest) {
  if (story.people.some((p) => !p.consentPublic && mentions(story.milestoneText, p.name))) {
    throw new ApiError(400, "Your sentence contains the name of a person who wants to stay private. Please take the name out.");
  }
  if (story.people.some((p) => p.consentPublic && publicRole(p.role, story.people) !== p.role)) {
    throw new ApiError(400, "A role contains the name of a person who wants to stay private. Please take the name out.");
  }
  const [voiceType, clipType] = await checkMedia(voicePath, clipPath);
  const voice = await reserveFile(voiceType.extension);
  const clip = await reserveFile(clipType.extension);
  try {
    await fs.rename(voicePath, pathOf(voice));
    await fs.rename(clipPath, pathOf(clip));
    const saved = await prisma.$transaction(async (tx) => {
      await keepFiles(tx, [voice, clip]);
      return tx.storyMedia.create({
        data: {
          certificateId,
          voiceUrl: urlFromKey(voice),
          clipUrl: urlFromKey(clip),
          milestoneText: story.milestoneText,
          // consentPublic has no default anywhere. story.schema.ts refuses a
          // person without it, and so does the database.
          people: { create: story.people.map((p) => ({ name: p.name, role: p.role, consentPublic: p.consentPublic })) },
        },
      });
    });
    enqueueGeneration(saved.id);
    return saved;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      await deleteFiles([voice, clip]);
      throw new ApiError(409, "This certificate already has a story");
    }
    // Only the answer may have got lost, and then the story is saved. Its files
    // must stay. If it was not saved, they are still marked, and the cleaner removes them.
    const saved = await prisma.storyMedia.findFirst({ where: { certificateId, voiceUrl: urlFromKey(voice) } });
    if (!saved) throw err;
    enqueueGeneration(saved.id);
    return saved;
  }
}

async function checkMedia(voicePath: string, clipPath: string): Promise<[FileType, FileType]> {
  const [voice, clip] = [await detectFileType(voicePath), await detectFileType(clipPath)];
  if (clip === "heic") throw new ApiError(400, "This photo format (HEIC) is not supported. Please choose a JPEG photo or take a new one here.");
  if (!clip || clip.kind === "audio") throw new ApiError(400, "The clip must be a video (MP4, MOV, WebM) or a photo (JPEG, PNG, WebP).");
  if (!voice || voice === "heic" || voice.kind === "photo") {
    throw new ApiError(400, "The voice must be a sound recording (MP3, M4A, WAV, OGG, WebM).");
  }
  let seconds: number;
  try {
    seconds = await voiceSeconds(voicePath);
  } catch {
    throw new ApiError(400, "We could not hear anything in the voice file. Please record it again.");
  }
  if (seconds < MIN_VOICE_SECONDS) throw new ApiError(400, "The voice is too short. Please record at least 3 seconds.");
  try {
    await checkPicture(clipPath, clip.kind === "photo");
  } catch {
    throw new ApiError(400, "We could not open the clip. Please record it again or choose another file.");
  }
  return [voice, clip];
}

export const findStory = (certificateId: string) =>
  prisma.storyMedia.findUnique({
    where: { certificateId },
    // By name, never by last change: an order that moves would show who changed their mind.
    include: { people: { orderBy: [{ name: "asc" }, { id: "asc" }] } },
  });

/**
 * Everything the founder manages, private people included. Reads only our own
 * database, so consent can be changed while the blockchain is unreachable.
 */
export async function founderView(certificateId: string) {
  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId }, include: { founder: true } });
  if (!certificate) throw new ApiError(404, "Certificate not found");
  const story = await findStory(certificateId);
  const video = story && (await videoState(story));
  return {
    certificate: {
      id: certificate.id,
      workshopName: certificate.founder.workshopName,
      region: certificate.founder.region,
      sdgIndicator: certificate.sdgIndicator,
      milestoneDate: certificate.milestoneDate.toISOString(),
      coverageAmount: certificate.coverageAmount,
    },
    story: story && {
      milestoneText: story.milestoneText,
      sentencePublic: sentenceIsPublic(story.milestoneText, story.people),
      videoPublic: videoIsPublic(story.people),
      video: { state: video!.state, reason: video!.state === "failed" ? video!.reason : null },
      people: story.people.map(({ id, name, role, consentPublic }) => ({
        id,
        name,
        role,
        /** What visitors read. Null when the role names a private person. */
        publicRole: publicRole(role, story.people),
        consentPublic,
      })),
    },
  };
}

export async function setPersonConsent(certificateId: string, updates: { id: string; consentPublic: boolean }[]) {
  return prisma.$transaction(async (tx) => {
    const story = await tx.storyMedia.findUnique({ where: { certificateId } });
    if (!story) throw new ApiError(404, "Person not found");
    for (const { id, consentPublic } of updates) {
      // storyMediaId in the filter: a founder can never reach another story's people.
      const { count } = await tx.person.updateMany({ where: { id, storyMediaId: story.id }, data: { consentPublic } });
      if (!count) throw new ApiError(404, "Person not found");
    }
    return updates;
  });
}

export async function remakeVideo(certificateId: string) {
  const story = await findStory(certificateId);
  if (!story) throw new ApiError(404, "No story found");
  if ((await videoState(story)).state === "making") return;
  if (!(await fileExists(keyFromUrl(story.voiceUrl))) || !(await fileExists(keyFromUrl(story.clipUrl)))) {
    throw new ApiError(409, "The recordings are no longer on the server. Please delete this story and add it again.");
  }
  await prisma.storyMedia.updateMany({ where: { id: story.id }, data: { generationError: null, generationAttempts: 0 } });
  enqueueGeneration(story.id);
}

/**
 * Deletes everything a story consists of. The certificate row and the record
 * on the chain are untouched: this file has no import path to the chain.
 * Returns false when a file could not be removed yet. The cleaner continues.
 */
export async function deleteStory(certificateId: string): Promise<{ filesDeleted: boolean }> {
  const keys = await prisma.$transaction(async (tx) => {
    // Locked before reading: a video that is being saved right now is then
    // either already in the row, or its save finds no row and removes the file.
    await tx.$queryRaw`SELECT id FROM proof_of_impact."StoryMedia" WHERE "certificateId" = ${certificateId} FOR UPDATE`;
    const story = await tx.storyMedia.findUnique({ where: { certificateId } });
    if (!story) throw new ApiError(404, "No story found");
    const files = [story.voiceUrl, story.clipUrl, story.generatedClipUrl].filter((u) => u !== null).map(keyFromUrl);
    await markForDeletion(tx, files);
    const { count } = await tx.storyMedia.deleteMany({ where: { id: story.id } }); // people cascade
    if (!count) throw new ApiError(404, "No story found");
    return files;
  });
  return { filesDeleted: (await deleteFiles(keys)).length === 0 };
}
