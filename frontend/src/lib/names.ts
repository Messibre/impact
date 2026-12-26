/**
 * Finds a private person's name in free text: the sentence and the roles.
 * backend/src/services/names.ts holds the same rules and decides. Here they
 * show the problem before sending. A test keeps both the same.
 *
 * This is a help, not a guarantee. It knows endings ("Annas"), accents and
 * hidden characters, but no nicknames and no other spellings.
 */

const LETTERS_WITHOUT_ACCENT: Record<string, string> = { ı: "i", ø: "o", ł: "l", đ: "d", ß: "ss", æ: "ae", œ: "oe" };

/** One spelling for "José", "JOSE" and a name with an invisible character inside. */
const simple = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\p{M}\p{Default_Ignorable_Code_Point}]/gu, "")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[ıøłđßæœ]/g, (letter) => LETTERS_WITHOUT_ACCENT[letter]);

const words = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function mentions(text: string, name: string): boolean {
  const said = simple(text);
  const parts = words(simple(name));
  // "LinaBekele" for Lina Bekele
  if (parts.length > 1 && words(said).some((word) => word.includes(parts.join("")))) return true;
  return parts.some((part) => {
    // The "B." in "Lina B." says nothing. A name of one letter does.
    if (part.length < 2 && parts.length > 1) return false;
    // Amharic and other scripts attach endings and prefixes to names, so any appearance counts.
    if (!/^[\p{Script=Latin}\p{N}]+$/u.test(part)) return said.includes(part);
    // In Latin script "Annas" is Anna, but "annual" and "banner" are not Ann.
    const ending = part.length > 2 ? 2 : 0;
    return words(said).some((word) => word.startsWith(part) && word.length <= part.length + ending);
  });
}
