import fs from "fs/promises";

export interface FileType {
  kind: "audio" | "video" | "photo";
  extension: string;
}

const AUDIO = (extension: string): FileType => ({ kind: "audio", extension });

/**
 * What a file is, decided by its first bytes. The name and the type the
 * browser sent are never used. MP4 and WebM can hold sound or pictures, so
 * they are reported as video, and ffmpeg then checks what is inside.
 */
export async function detectFileType(path: string): Promise<FileType | "heic" | null> {
  const handle = await fs.open(path, "r");
  const head = Buffer.alloc(16);
  try {
    await handle.read(head, 0, 16, 0);
  } finally {
    await handle.close();
  }
  const text = (from: number, to: number) => head.toString("latin1", from, to);

  if (head.readUIntBE(0, 3) === 0xffd8ff) return { kind: "photo", extension: ".jpg" };
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return { kind: "photo", extension: ".png" };
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return { kind: "photo", extension: ".webp" };
  if (text(4, 8) === "ftyp") {
    if (/^(hei|hev|mif1|msf1|avi)/.test(text(8, 12))) return "heic";
    return { kind: "video", extension: ".mp4" };
  }
  if (head.readUInt32BE(0) === 0x1a45dfa3) return { kind: "video", extension: ".webm" };
  if (text(0, 4) === "RIFF" && text(8, 12) === "WAVE") return AUDIO(".wav");
  if (text(0, 4) === "OggS") return AUDIO(".ogg");
  if (text(0, 4) === "fLaC") return AUDIO(".flac");
  if (text(0, 3) === "ID3") return AUDIO(".mp3");
  if (head[0] === 0xff && (head[1] & 0xf6) === 0xf0) return AUDIO(".aac");
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return AUDIO(".mp3");
  return null;
}
