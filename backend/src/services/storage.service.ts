import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import type { Prisma } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../utils/prisma";
import { describeError } from "../utils/log";

/**
 * All story media lives in one private folder that no route serves directly.
 *
 * The rule that keeps deleted media deleted: a file on disk is either named by
 * a saved story, or by a MediaDeletion row. New files get that row BEFORE they
 * are written, and lose it in the same transaction that saves the story. So a
 * crash, a failure or a deletion at any moment leaves a row that the cleaner
 * works through until the file is really gone.
 */

const RETRY_BASE_MS = 60_000;
const RETRY_MAX_MS = 6 * 60 * 60_000;
const CLEAN_EVERY_MS = 5 * 60_000;
const UNFINISHED_MS = 60 * 60_000;

type Db = Prisma.TransactionClient;

const mediaDir = () => path.resolve(env.STORAGE_LOCAL_DIR);
/** Uploads land here first. Nothing in it outlives its request. */
export const incomingDir = () => path.join(mediaDir(), "incoming");

export const pathOf = (key: string) => path.join(mediaDir(), path.basename(key));
/** The database keeps "/uploads/<key>" from the time the folder was public. */
export const keyFromUrl = (url: string) => path.basename(url);
export const urlFromKey = (key: string) => `/uploads/${key}`;

export async function prepareStorage() {
  await fs.mkdir(incomingDir(), { recursive: true });
}

export async function fileExists(key: string): Promise<boolean> {
  return fs.access(pathOf(key)).then(
    () => true,
    () => false
  );
}

/** A name for a file that does not exist yet, already marked for deletion unless it is kept. */
export async function reserveFile(extension: string): Promise<string> {
  const key = `${randomUUID()}${extension}`;
  await prisma.mediaDeletion.create({ data: { key, deleteAfter: new Date(Date.now() + UNFINISHED_MS) } });
  return key;
}

/** Call inside the transaction that makes a story point to these files. */
export async function keepFiles(db: Db, keys: string[]) {
  await db.mediaDeletion.deleteMany({ where: { key: { in: keys } } });
}

/** Call inside the transaction that makes a story forget these files. Then call deleteFiles(). */
export async function markForDeletion(db: Db, keys: string[]) {
  await db.mediaDeletion.createMany({ data: keys.map((key) => ({ key })), skipDuplicates: true });
}

/** Deletes marked files now. Returns the ones that are still there. The cleaner tries those again. */
export async function deleteFiles(keys: string[]): Promise<string[]> {
  const left: string[] = [];
  for (const key of keys) {
    try {
      await fs.rm(pathOf(key), { force: true });
      await prisma.mediaDeletion.deleteMany({ where: { key } });
    } catch (err) {
      left.push(key);
      const row = await prisma.mediaDeletion.findUnique({ where: { key } });
      const wait = Math.min(RETRY_BASE_MS * 2 ** (row?.attempts ?? 0), RETRY_MAX_MS);
      console.error(`[storage] could not delete ${key}, next try in ${Math.round(wait / 60_000)} min:`, describeError(err));
      const later = { deleteAfter: new Date(Date.now() + wait), lastError: describeError(err).slice(0, 500) };
      await prisma.mediaDeletion.upsert({
        where: { key },
        create: { key, attempts: 1, ...later },
        update: { attempts: { increment: 1 }, ...later },
      });
    }
  }
  return left;
}

/** Works through everything that is due, and through uploads whose request died. */
export async function cleanStorage(now = new Date()) {
  const due = await prisma.mediaDeletion.findMany({ where: { deleteAfter: { lte: now } }, take: 200 });
  await deleteFiles(due.map((d) => d.key));
  for (const name of await fs.readdir(incomingDir()).catch(() => [])) {
    const file = path.join(incomingDir(), name);
    const age = await fs.stat(file).then((s) => now.getTime() - s.mtimeMs, () => 0);
    if (age > UNFINISHED_MS) await fs.rm(file, { force: true });
  }
}

export function startCleaner(): () => void {
  const clean = () => void cleanStorage().catch((err) => console.error("[storage] cleaning failed:", describeError(err)));
  clean();
  const timer = setInterval(clean, CLEAN_EVERY_MS);
  timer.unref();
  return () => clearInterval(timer);
}
