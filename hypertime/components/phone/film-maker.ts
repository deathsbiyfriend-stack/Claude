"use client";
import { CLIP } from "@/lib/phone/words";

/**
 * Turns whatever somebody filmed into something small that every phone can play. It happens in their own browser, so the
 * long and heavy original never leaves their phone, and neither does the place it was filmed.
 */
export type Filmed = { seconds: number; width: number; height: number; sound: boolean };
export type Cut = { start: number; sound: boolean };
/** Something whoever is holding the phone can read. */
export class FilmError extends Error {}

const ROOM = 6 * 1024 * 1024;
const PLAYS = ["avc", "vp9", "vp8", "av1"];
const UNREAD = "That file could not be read as a video.";
const NO_TOOLS = "This browser cannot make the video small enough to send. Try Chrome or Safari, or a shorter video.";

const open = async (file: File) => {
  const tools = await import("mediabunny");
  const input = new tools.Input({ source: new tools.BlobSource(file), formats: tools.ALL_FORMATS });
  const [film, sound] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]).catch(() => [null, null]);
  if (!film) throw new FilmError(UNREAD);
  return { tools, input, film, sound };
};

/** How long and how large it is, without playing any of it. */
export async function lookAt(file: File): Promise<Filmed> {
  const { input, film, sound } = await open(file);
  const [seconds, width, height] = await Promise.all([input.computeDuration(), film.getDisplayWidth(), film.getDisplayHeight()]);
  if (!(seconds > 0.2)) throw new FilmError(UNREAD);
  return { seconds, width, height, sound: sound !== null };
}

const jpeg = (canvas: HTMLCanvasElement | OffscreenCanvas) => ("convertToBlob" in canvas ? canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 }) : new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9)));
/** What is on the screen of the preview right now, for a browser that will not say what is in a frame. */
async function onScreen(video: HTMLVideoElement | null) {
  if (!video?.videoWidth) return null;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1080 / Math.max(video.videoWidth, video.videoHeight));
  [canvas.width, canvas.height] = [Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale)];
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return jpeg(canvas).catch(() => null);
}

export async function makeFilm(file: File, cut: Cut, preview: HTMLVideoElement | null, tell: (share: number) => void): Promise<{ film: Blob; cover: Blob | null; /** The sound could not come along. */ silent: boolean }> {
  const { tools: t, input, film, sound } = await open(file);
  const [length, codec, width, height] = await Promise.all([input.computeDuration(), film.getCodec(), film.getDisplayWidth(), film.getDisplayHeight()]);
  const seconds = Math.min(CLIP.seconds, length - cut.start);
  const cover = await (async () => {
    if (!(await film.canDecode())) return null;
    const scale = Math.min(1, 1080 / Math.max(width, height));
    const shot = await new t.CanvasSink(film, { width: Math.round(width * scale), height: Math.round(height * scale), fit: "fill" }).getCanvas((await film.getFirstTimestamp()) + cut.start + Math.min(0.6, seconds / 3));
    return shot && jpeg(shot.canvas);
  })().catch(() => null).then((c) => c ?? onScreen(preview));

  // Short, small and playable everywhere as it is. The server still takes out what does not belong in it.
  if (cut.start === 0 && length <= CLIP.seconds + 0.5 && (cut.sound || !sound) && codec && PLAYS.includes(codec) && file.size <= ROOM && Math.max(width, height) <= 1920) return { film: file, cover, silent: false };
  if (!("VideoEncoder" in window) || !(await film.canDecode())) throw new FilmError(NO_TOOLS);

  const heard = cut.sound ? sound : null;
  const rate = Math.round(Math.min(2_200_000, (ROOM * 8 * 0.9) / seconds - (heard ? 140_000 : 0)));
  const short = rate >= 1_500_000 ? 720 : rate >= 1_000_000 ? 600 : 480;
  const scale = Math.min(1, short / Math.min(width, height));
  const [w, h] = [width, height].map((n) => Math.max(2, Math.round((n * scale) / 2) * 2));
  const quality = new t.Quality({ bitrate: rate, bitrateMode: "variable" });
  const made = (await t.canEncodeVideo("avc", { width: w, height: h, quality })) ? "avc" : await t.getFirstEncodableVideoCodec(["vp9", "vp8"], { width: w, height: h, quality });
  if (!made) throw new FilmError(NO_TOOLS);
  const mp4 = made === "avc";
  const spoken = heard && (await heard.getCodec());
  const fast = (await film.computePacketStats(60)).averagePacketRate > 33;
  const target = new t.BufferTarget();
  const job = await t.Conversion.init({
    input,
    output: new t.Output({ format: mp4 ? new t.Mp4OutputFormat({ fastStart: "in-memory" }) : new t.WebMOutputFormat(), target }),
    tracks: "primary",
    tags: {},
    trim: { start: cut.start, end: cut.start + seconds },
    video: { width: w, height: h, fit: "fill", codec: made, quality, forceTranscode: true, allowTransformationMetadata: false, ...(fast && { frameRate: 30 }) },
    audio: !heard ? { discard: true } : mp4 && spoken !== "aac" && spoken !== "mp3" ? { codec: "aac", quality: new t.Quality({ bitrate: 112_000 }) } : {},
    showWarnings: false,
  });
  if (!job.isValid) throw new FilmError(NO_TOOLS);
  job.onProgress = tell;
  await job.execute().catch(() => {
    throw new FilmError(NO_TOOLS);
  });
  const out = new Blob([target.buffer!], { type: mp4 ? "video/mp4" : "video/webm" });
  if (out.size > CLIP.bytes) throw new FilmError("It is still too large to send. Choose a shorter video.");
  return { film: out, cover, silent: heard !== null && !job.utilizedTracks.includes(heard) };
}
