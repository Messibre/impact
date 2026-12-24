import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { deleteFiles, keyFromUrl } from "../src/services/storage.service";
import { prisma } from "../src/utils/prisma";

/**
 * Lists story files that no story uses. The first version of the app could
 * leave such files behind, also after a founder deleted a story.
 *
 *   npm run media:orphans              only lists
 *   npm run media:orphans -- --delete  deletes them
 */
async function main() {
  const dir = path.resolve(process.env.STORAGE_LOCAL_DIR || "./uploads");
  const stories = await prisma.storyMedia.findMany();
  const waiting = await prisma.mediaDeletion.findMany();
  const known = new Set([
    ...stories.flatMap((s) => [s.voiceUrl, s.clipUrl, s.generatedClipUrl ?? ""]).map(keyFromUrl),
    ...waiting.map((w) => w.key),
  ]);
  const files = (await fs.readdir(dir, { withFileTypes: true })).filter((f) => f.isFile() && !known.has(f.name)).map((f) => f.name);
  console.log(`${files.length} files in ${dir} belong to no story`);
  files.forEach((f) => console.log("  " + f));
  if (process.argv.includes("--delete")) {
    const left = await deleteFiles(files);
    console.log(`deleted ${files.length - left.length}, still there ${left.length}`);
  }
}
main().finally(() => prisma.$disconnect());
