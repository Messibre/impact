import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const src = path.join(__dirname, "../src");
const files = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith(".ts"));

function imports(file: string): string[] {
  const text = fs.readFileSync(path.join(src, file), "utf8");
  return [...text.matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)].map((m) => m[1]);
}
function reachable(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const target of imports(file).filter((i) => i.startsWith("."))) {
    reachable(path.normalize(path.join(path.dirname(file), target)) + ".ts", seen);
  }
  return seen;
}

describe("architecture rules", () => {
  it("lets only chain.service.ts talk to the blockchain", () => {
    const users = files.filter((f) => imports(f).some((i) => i === "ethers" || i.includes("eas.config")));
    expect(users.sort()).toEqual(["config/eas.config.ts", "services/chain.service.ts"]);
  });
  it("gives story.service.ts no path to the chain, direct or indirect", () => {
    expect([...reachable("services/story.service.ts")].filter((f) => /chain|eas\./.test(f))).toEqual([]);
    expect([...reachable("services/proof.service.ts")]).toContain("services/chain.service.ts"); // the walk works
  });
  it("has no default for consent", () => {
    const schema = fs.readFileSync(path.join(src, "../prisma/schema.prisma"), "utf8");
    expect(schema).toMatch(/consentPublic\s+Boolean\n/);
  });
});
