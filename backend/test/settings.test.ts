import fs from "fs";
import path from "path";
import { ethers } from "ethers";
import { describe, expect, it } from "vitest";
import { readSettings } from "../src/config/env";
import { generatePassword } from "../src/services/password";
import { settings } from "./helpers";

const good = () => settings("http://127.0.0.1:1", "http://127.0.0.1:2");

describe("settings at start", () => {
  it("names every missing or broken setting at once", () => {
    const { PUBLIC_APP_BASE_URL: _a, EAS_SCHEMA_UID: _b, ...rest } = good();
    let message = "";
    try {
      readSettings({ ...rest, ADMIN_TOKEN: "short", JWT_EXPIRES_IN_SECONDS: "1h" });
    } catch (err) {
      message = (err as Error).message;
    }
    for (const name of ["PUBLIC_APP_BASE_URL", "EAS_SCHEMA_UID", "ADMIN_TOKEN", "JWT_EXPIRES_IN_SECONDS"]) expect(message).toContain(name);
    expect(message).not.toContain("DATABASE_URL");
  });
  it("accepts complete settings and never prints a value", () => {
    expect(readSettings(good()).PUBLIC_APP_BASE_URL).toBe("https://impact.example");
    expect(() => readSettings({ ...good(), SIGNER_PRIVATE_KEY: "0xsecretvalue" })).toThrow(/^(?!.*secretvalue)/s);
  });
  it("finds correct contract addresses in .env.example", () => {
    const example = fs.readFileSync(path.join(__dirname, "../.env.example"), "utf8");
    for (const name of ["EAS_CONTRACT_ADDRESS", "EAS_SCHEMA_REGISTRY_ADDRESS"]) {
      expect(ethers.isAddress(example.match(new RegExp(`^${name}=(.*)$`, "m"))![1])).toBe(true);
    }
  });
});

describe("generated passwords", () => {
  it("always have 12 clear characters", () => {
    const many = Array.from({ length: 5000 }, generatePassword);
    for (const p of many) expect(p).toMatch(/^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){2}$/);
    expect(new Set(many).size).toBe(many.length);
  });
});
