export type TypedCertificate =
  | { kind: "certificate"; id: string }
  | { kind: "transaction" }
  | { kind: "empty" }
  | { kind: "invalid"; message: string };

const ID = /^0x[0-9a-f]{64}$/i;

/** Understands a bare certificate ID, a story link, a founder link and a link to the public record. */
export function readCertificateInput(raw: string): TypedCertificate {
  const text = raw.trim();
  if (!text) return { kind: "empty" };
  if (/\/tx\/0x/i.test(text)) return { kind: "transaction" };
  if (/\s/.test(text)) return { kind: "invalid", message: "Paste only the ID or the link, without other text." };
  const candidate = text.includes("/") ? text.split(/[?#]/)[0].split("/").find((part) => ID.test(part)) : text;
  if (candidate && ID.test(candidate)) return { kind: "certificate", id: candidate.toLowerCase() };
  if (/^0x[0-9a-f]*$/i.test(text)) {
    return {
      kind: "invalid",
      message:
        text.length < 66
          ? "This ID is too short. Part of it is missing. A full ID has 66 characters."
          : "This ID is too long. A full ID has 66 characters.",
    };
  }
  return { kind: "invalid", message: "This is not a certificate ID or story link. An ID starts with 0x and has 66 characters." };
}

export const isCertificateId = (id: string | undefined): id is string => !!id && ID.test(id);
