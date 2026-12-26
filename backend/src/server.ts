import { env, SettingsError } from "./config/env";

async function main() {
  const port = env.PORT; // reads and checks all settings before anything else starts

  const { createApp } = await import("./app");
  const { recoverGeneration, stopGeneration } = await import("./services/generator.service");
  const { prepareStorage, startCleaner } = await import("./services/storage.service");
  const { prisma } = await import("./utils/prisma");

  await prepareStorage();
  await recoverGeneration();
  const stopCleaner = startCleaner();
  const lookAgain = setInterval(() => void recoverGeneration().catch(() => undefined), 5 * 60_000);
  const server = createApp().listen(port, () => console.log(`Proof of Impact backend listening on port ${port}`));

  // On a deploy: finish running requests, so an issue in progress is written
  // down. A half-made video is stopped. The next start makes it again.
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    stopCleaner();
    clearInterval(lookAgain);
    setTimeout(() => process.exit(1), 25_000).unref();
    await Promise.all([new Promise((done) => server.close(done)), stopGeneration()]);
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

main().catch((err) => {
  console.error(err instanceof SettingsError ? err.message : err);
  process.exit(1);
});
