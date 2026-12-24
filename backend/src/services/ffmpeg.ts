import { execFile, ChildProcess } from "child_process";

/**
 * Every ffmpeg call goes through here. Uploaded files are hostile input:
 * a playlist renamed to .mp4 can make ffmpeg open other files or addresses,
 * so each input names the only formats and the only protocol it may use.
 */

export const MAX_VIDEO_SECONDS = 30;
const TIMEOUT_MS = 180_000;
const LONG_SIDE = 1280;

const VOICE_FORMATS = "mov,matroska,webm,mp3,ogg,wav,aac,flac";
const VIDEO_FORMATS = "mov,matroska,webm";
const PHOTO_FORMATS = "jpeg_pipe,png_pipe,webp_pipe,image2";

const running = new Set<ChildProcess>();

/** Used on shutdown, so a deploy never waits for a video. */
export function stopAll() {
  for (const child of running) child.kill("SIGKILL");
}

function run(program: "ffmpeg" | "ffprobe", args: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      program,
      args,
      { timeout: TIMEOUT_MS, killSignal: "SIGKILL", maxBuffer: 32 * 1024 * 1024, encoding: "buffer" },
      (err, stdout, stderr) => {
        running.delete(child);
        if (err) return reject(new Error(`${program} failed: ${stderr.toString().trim().slice(-500) || err.message}`));
        resolve(stdout);
      }
    );
    running.add(child);
  });
}

const input = (path: string, formats: string) => [
  "-protocol_whitelist", "file", "-format_whitelist", formats, "-max_pixels", "110000000", "-threads", "1", "-i", path,
];
const FFMPEG = ["-hide_banner", "-nostdin", "-v", "error"];

/**
 * Real length in seconds, found by decoding. Browser recordings have no length
 * in their header. Stops just after the limit, so a long file costs little.
 */
export async function voiceSeconds(path: string): Promise<number> {
  const out = await run("ffmpeg", [
    ...FFMPEG, ...input(path, VOICE_FORMATS), "-map", "0:a:0", "-t", String(MAX_VIDEO_SECONDS + 1),
    "-f", "null", "-progress", "pipe:1", "-",
  ]);
  const last = [...out.toString().matchAll(/out_time_us=(\d+)/g)].pop();
  if (!last) throw new Error("no sound could be decoded");
  return Number(last[1]) / 1_000_000;
}

/** Throws unless at least one picture can really be decoded. */
export async function checkPicture(path: string, isPhoto: boolean): Promise<void> {
  const out = await run("ffmpeg", [
    ...FFMPEG, ...input(path, isPhoto ? PHOTO_FORMATS : VIDEO_FORMATS), "-map", "0:V:0", "-frames:v", "1",
    "-f", "null", "-progress", "pipe:1", "-",
  ]);
  if (!/frame=[1-9]/.test(out.toString())) throw new Error("no picture could be decoded");
}

const SCALE =
  `scale=w='max(2,trunc(iw*sar*min(1,${LONG_SIDE}/max(iw*sar,ih))/2)*2)'` +
  `:h='max(2,trunc(ih*min(1,${LONG_SIDE}/max(iw*sar,ih))/2)*2)':out_range=tv:out_color_matrix=bt709,setsar=1`;
// A clip that is shorter than the voice stays on its last picture.
const VIDEO_FILTER = `setpts=PTS-STARTPTS,fps=30,${SCALE},format=yuv420p,tpad=stop=-1:stop_mode=clone`;
// Transparent parts become white. One decoded picture is repeated.
const PHOTO_FILTER =
  `${SCALE},format=rgba,split[a][b];[a]drawbox=c=white:t=fill:replace=1[bg];[bg][b]overlay=format=auto,` +
  `scale=out_range=tv:out_color_matrix=bt709,format=yuv420p,loop=loop=-1:size=1,setpts=N/30/TB,fps=30`;

/**
 * Voice over picture, as long as the voice, at most 30 seconds. H.264 and AAC
 * in MP4 with the index in front. All metadata is dropped, because phones
 * write the place of recording into their files. The clip's own sound is not used.
 */
export async function makeVideo(clip: string, isPhoto: boolean, voice: string, seconds: number, output: string) {
  await run("ffmpeg", [
    ...FFMPEG, "-n", "-filter_threads", "1",
    ...input(clip, isPhoto ? PHOTO_FORMATS : VIDEO_FORMATS),
    ...input(voice, VOICE_FORMATS),
    "-map", "0:V:0", "-map", "1:a:0", "-map_metadata", "-1", "-map_chapters", "-1",
    "-t", String(Math.min(seconds, MAX_VIDEO_SECONDS)),
    "-vf", isPhoto ? PHOTO_FILTER : VIDEO_FILTER,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "3M", "-bufsize", "6M",
    "-profile:v", "high", "-level:v", "4.0", "-g", "60", "-threads", "2",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-af", "aresample=48000:async=1:first_pts=0", "-c:a", "aac", "-b:a", "128k", "-ac", "2",
    "-fflags", "+bitexact", "-movflags", "+faststart", "-f", "mp4", output,
  ]);
  await checkVideo(output, Math.min(seconds, MAX_VIDEO_SECONDS));
}

/** ffmpeg can end without an error and still leave a file without a picture. */
async function checkVideo(path: string, seconds: number) {
  const out = await run("ffprobe", [
    "-v", "error", "-protocol_whitelist", "file", "-format_whitelist", "mov",
    "-show_entries", "stream=codec_name:format=duration", "-of", "json", path,
  ]);
  const info = JSON.parse(out.toString()) as { streams: { codec_name: string }[]; format: { duration?: string } };
  const codecs = info.streams.map((s) => s.codec_name).sort().join();
  if (codecs !== "aac,h264" || Math.abs(Number(info.format.duration) - seconds) > 0.5) {
    throw new Error(`unexpected result: ${codecs}, ${info.format.duration}s instead of ${seconds}s`);
  }
}

/**
 * Reduces the photo to 24 pixels across before enlarging it again. The detail
 * is thrown away, not only hidden, so the blur cannot be reversed.
 */
export function blurPhoto(path: string): Promise<Buffer> {
  return run("ffmpeg", [
    ...FFMPEG, ...input(path, PHOTO_FORMATS), "-map", "0:V:0", "-frames:v", "1", "-map_metadata", "-1",
    "-vf", "scale=24:-2:flags=area,gblur=sigma=0.6,scale=960:-2:flags=bicubic,gblur=sigma=12,format=yuvj420p",
    "-q:v", "4", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1",
  ]);
}
