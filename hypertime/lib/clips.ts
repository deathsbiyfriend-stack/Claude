import { randomUUID } from "node:crypto";
import { mkdir, open, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "./api";
import { db } from "./db";
import { CLIP } from "./phone/words";
import { uploadDir } from "./uploads";

/**
 * Short videos, next to the pictures. They are never shown by this server as they came: everything but the film and its
 * sound is left behind, and with it where and when somebody was standing with their phone.
 */
/** A database that runs out of disk takes the whole forum down with it, so clips have a limit of their own. */
const LIMIT_MB = Number(process.env.VIDEO_LIMIT_MB) || 150;
export async function clipSpace(): Promise<{ usedMb: number; limitMb: number } | null> {
  if (uploadDir()) return null;
  const [{ bytes }] = await db.$queryRaw<{ bytes: bigint }[]>`SELECT coalesce(sum(octet_length(data)), 0)::bigint AS bytes FROM uploads WHERE name NOT LIKE '%.webp'`;
  return { usedMb: Number(bytes) / 1024 / 1024, limitMb: LIMIT_MB };
}

/** What every phone and every browser can play. Newer iPhones film in something else, and the browser turns that into the first of these. */
const PLAYS = ["avc", "vp9", "vp8", "av1"];
const CANNOT = "That file could not be read as a video. Try another one, or paste a link to YouTube.";

/** One at a time: a clip is held in memory while it is looked at, and there is not much of that. */
let line: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = line.then(work, work);
  line = next.catch(() => undefined);
  return next;
}

/** Copies the film and the sound into a new file, without looking at a single frame of it. That takes a few hundredths of a second. */
async function clean(bytes: Uint8Array) {
  const { BufferSource, BufferTarget, Conversion, Input, MATROSKA, MP4, Mp4OutputFormat, Output, QTFF, WEBM, WebMOutputFormat } = await import("mediabunny");
  const input = new Input({ source: new BufferSource(bytes), formats: [MP4, QTFF, WEBM, MATROSKA] });
  const film = await input.getPrimaryVideoTrack();
  if (!film) throw new ApiError(415, "There is no film in that file, only sound.");
  const codec = await film.getCodec();
  if (!codec || !PLAYS.includes(codec)) throw new ApiError(415, "Not every phone can play this kind of video, and your browser did not turn it into one that they can. Try it in Chrome or Safari, or paste a link to YouTube.");
  const [seconds, width, height] = await Promise.all([input.computeDuration(), film.getDisplayWidth(), film.getDisplayHeight()]);
  if (!(seconds > 0.2) || !(width >= 64) || !(height >= 64)) throw new ApiError(422, CANNOT);
  // A second of grace, for the last bit of sound.
  if (seconds > CLIP.seconds + 1) throw new ApiError(422, `A video can be at most ${CLIP.seconds} seconds long.`);
  const web = codec === "vp8" || codec === "vp9";
  const target = new BufferTarget();
  const output = new Output({ format: web ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const copy = await Conversion.init({ input, output, tracks: "primary", tags: {}, copy: { mode: "forced", shiftTolerance: Infinity }, showWarnings: false });
  if (!copy.isValid || !copy.utilizedTracks.includes(film)) throw new ApiError(415, CANNOT);
  await copy.execute();
  return { data: new Uint8Array(target.buffer!), kind: web ? "webm" : "mp4", seconds: Math.max(1, Math.round(seconds)), width, height };
}

export async function storeClip(file: File): Promise<{ url: string; seconds: number; width: number; height: number }> {
  if (file.size > CLIP.bytes) throw new ApiError(413, `A video can be at most ${CLIP.bytes / 1024 / 1024} MB.`);
  const space = await clipSpace();
  if (space && space.usedMb >= space.limitMb) throw new ApiError(507, "The forum has run out of room for videos. Paste a link to YouTube instead, and let an admin know.");
  return inTurn(async () => {
    const { data, kind, ...about } = await clean(new Uint8Array(await file.arrayBuffer())).catch((e) => {
      throw e instanceof ApiError ? e : new ApiError(415, CANNOT);
    });
    const name = `${randomUUID()}.${kind}`;
    const folder = uploadDir();
    if (folder) {
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, name), data);
    } else await db.upload.create({ data: { name, data }, select: { name: true } });
    return { url: `/api/files/${name}`, ...about };
  });
}

export const isClip = (name: string) => /^[a-f0-9-]{36}\.(mp4|webm)$/.test(name);
async function sizeOf(name: string): Promise<number | null> {
  const folder = uploadDir();
  if (folder) return stat(path.join(folder, name)).then((s) => s.size, () => null);
  const [row] = await db.$queryRaw<{ size: number }[]>`SELECT octet_length(data) AS size FROM uploads WHERE name = ${name}`;
  return row?.size ?? null;
}
async function piece(name: string, from: number, length: number): Promise<Uint8Array> {
  const folder = uploadDir();
  if (!folder) return (await db.$queryRaw<{ part: Uint8Array }[]>`SELECT substring(data FROM ${from + 1}::int FOR ${length}::int) AS part FROM uploads WHERE name = ${name}`)[0]?.part ?? new Uint8Array();
  const file = await open(path.join(folder, name));
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, from);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

/** "bytes=0-", "bytes=100-199" and "bytes=-500". Null when it makes no sense for a file of this size. */
export function rangeOf(asked: string, size: number): [number, number] | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(asked.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return from <= to && from < size ? [from, to] : null;
}

const PIECE = 256 * 1024;
/** Sends a clip a piece at a time. An iPhone does not play one from a server that cannot send just a part of it. */
export async function sendClip(req: Request, name: string): Promise<Response> {
  const size = await sizeOf(name);
  if (!size) return new Response("Not found", { status: 404 });
  const asked = req.headers.get("range");
  const range = asked ? rangeOf(asked, size) : ([0, size - 1] as const);
  // Names are random and files never change, so they can be cached for good.
  const headers: Record<string, string> = { "Content-Type": name.endsWith(".webm") ? "video/webm" : "video/mp4", "Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes" };
  if (!range) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
  let [at] = range;
  const [, last] = range;
  const body = new ReadableStream<Uint8Array>({
    async pull(stream) {
      const part = await piece(name, at, Math.min(PIECE, last - at + 1));
      if (part.length === 0) return stream.error(new Error("The clip is gone"));
      stream.enqueue(new Uint8Array(part));
      at += part.length;
      if (at > last) stream.close();
    },
  });
  return new Response(body, { status: asked ? 206 : 200, headers: { ...headers, "Content-Length": String(last - range[0] + 1), ...(asked && { "Content-Range": `bytes ${range[0]}-${last}/${size}` }) } });
}
