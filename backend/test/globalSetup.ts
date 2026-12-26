import { execFileSync } from "child_process";
import { testDatabaseUrl } from "./testDatabase";

/** Migrates one empty database. Every test file then works on its own copy of it. */
export default function setup() {
  execFileSync("npx", ["prisma", "migrate", "reset", "--force", "--skip-generate", "--skip-seed"], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: "pipe",
  });
}
