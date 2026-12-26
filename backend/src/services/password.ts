import { randomInt } from "crypto";

// No i, l, o, 0 or 1: they look alike on paper and on a small screen. One
// case only, so a phone keyboard never has to switch.
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const GROUPS = 3;
const GROUP_LENGTH = 4;

/** Three groups of four, for example "k7mp-x3qd-9wfh". 31^12 possibilities, about 59 bits. */
export function generatePassword(): string {
  return Array.from({ length: GROUPS }, () =>
    Array.from({ length: GROUP_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join("")
  ).join("-");
}

/**
 * What the founder may have meant: capitals from the phone keyboard, missing
 * or extra dashes and spaces. Returns null when it cannot be one of ours, so
 * older passwords are still compared exactly as typed.
 */
export function tidyTypedPassword(typed: string): string | null {
  const plain = typed.toLowerCase().replace(/[\s-]/g, "");
  if (plain.length !== GROUPS * GROUP_LENGTH) return null;
  return plain.match(new RegExp(`.{${GROUP_LENGTH}}`, "g"))!.join("-");
}
