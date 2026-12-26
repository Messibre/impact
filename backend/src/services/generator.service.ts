import path from "path";
import { prisma } from "../utils/prisma";
import { describeError } from "../utils/log";
import { makeVideo, stopAll, voiceSeconds } from "./ffmpeg";
import { deleteFiles, fileExists, keepFiles, keyFromUrl, markForDeletion, pathOf, reserveFile, urlFromKey } from "./storage.service";

/**
 * Makes the narrated video from the voice and the clip or photo, one at a
 * time: each needs up to 400 MB, and the server is small.
 *
 * The queue itself is only in memory. What is still to be made is always
 * readable from the database, so recoverGeneration() rebuilds it at start.
 */

/** Why there is no video. The founder page turns each into a sentence. */
export type GenerationError = "FILES_MISSING" | "FAILED";

// A file that crashes the whole server would otherwise do so at every start.
const MAX_ATTEMPTS = 3;

const queue: string[] = [];
let current: string | null = null;
let working: Promise<void> | null = null;
let stopping = false;

export function enqueueGeneration(storyMediaId: string) {
  if (stopping) return;
  if (!queue.includes(storyMediaId)) queue.push(storyMediaId);
  working ??= work().finally(() => {
    working = null;
    if (queue.length && !stopping) enqueueGeneration(queue[0]);
  });
}

/** Resolves when nothing is left to do. For tests and shutdown. */
export async function generationIdle() {
  while (working) await working;
}

export async function stopGeneration() {
  stopping = true;
  queue.length = 0;
  stopAll();
  await generationIdle();
}

async function work() {
  while (queue.length) {
    const id = queue.shift()!;
    current = id;
    try {
      await generate(id);
    } catch (err) {
      console.error(`[generator] story ${id}:`, describeError(err));
    } finally {
      current = null;
    }
  }
}

async function generate(id: string) {
  const story = await prisma.storyMedia.findUnique({ where: { id } });
  if (!story) return; // deleted while waiting
  const voice = keyFromUrl(story.voiceUrl);
  const clip = keyFromUrl(story.clipUrl);
  if (!(await fileExists(voice)) || !(await fileExists(clip))) return fail(id, "FILES_MISSING");

  // From here the old video, if any, is no longer offered.
  const old = story.generatedClipUrl ? [keyFromUrl(story.generatedClipUrl)] : [];
  await prisma.$transaction(async (tx) => {
    await markForDeletion(tx, old);
    await tx.storyMedia.updateMany({
      where: { id },
      data: { generatedClipUrl: null, generationError: null, generationAttempts: { increment: 1 } },
    });
  });
  await deleteFiles(old);

  const output = await reserveFile(".mp4");
  try {
    const isPhoto = [".jpg", ".jpeg", ".png", ".webp"].includes(path.extname(clip).toLowerCase());
    await makeVideo(pathOf(clip), isPhoto, pathOf(voice), await voiceSeconds(pathOf(voice)), pathOf(output));
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.storyMedia.updateMany({ where: { id }, data: { generatedClipUrl: urlFromKey(output) } });
      // No row: the story was deleted meanwhile. The file stays marked for deletion.
      if (count) await keepFiles(tx, [output]);
    });
  } catch (err) {
    // A deploy stopped us. The next start continues with this story.
    if (!stopping) {
      console.error(`[generator] could not make the video for story ${id}:`, describeError(err));
      await fail(id, "FAILED");
    }
  } finally {
    const kept = await prisma.storyMedia.count({ where: { id, generatedClipUrl: urlFromKey(output) } });
    if (!kept) await deleteFiles([output]);
  }
}

async function fail(id: string, reason: GenerationError) {
  await prisma.storyMedia.updateMany({ where: { id }, data: { generationError: reason } });
}

/**
 * At start, and from time to time, because a story whose saving was not
 * confirmed never reached the queue: continue with every story that has no video and no failure. A
 * video with zero attempts was made by the first version of this app. Those
 * can contain the GPS position of the phone, so they are made again.
 */
export async function recoverGeneration() {
  const unfinished = await prisma.storyMedia.findMany({
    where: { generationError: null, OR: [{ generatedClipUrl: null }, { generationAttempts: 0 }] },
    orderBy: { createdAt: "asc" },
  });
  for (const story of unfinished) {
    if (story.id === current) continue;
    if (story.generationAttempts >= MAX_ATTEMPTS) await fail(story.id, "FAILED");
    else enqueueGeneration(story.id);
  }
}
