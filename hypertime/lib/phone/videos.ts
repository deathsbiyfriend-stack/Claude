import sharp from "sharp";
import { ApiError } from "../api";
import { storeClip } from "../clips";
import { db } from "../db";
import { takeToken } from "../rate-limit";
import { aboutVideo } from "../song-check";
import { removeImage, storeImage } from "../uploads";
import { youtubeVideo } from "../youtube";
import type { Me } from "./accounts";
import { pictureSelect, toPicture, type Picture } from "./view";

const DAY = 24 * 60 * 60_000;
const slowDown = (me: Me) => {
  if (!takeToken(`phone-video:${me.userId}`, 12, DAY)) throw new ApiError(429, "That is a lot of videos for one day. Try again tomorrow.");
};
/** Dark, in the shape of the video. For when there is no still to show. */
const blank = async (width: number, height: number) => new File([new Uint8Array(await sharp({ create: { width, height, channels: 3, background: "#12121c" } }).png().toBuffer())], "cover.png");

/** A video is kept as its cover with the film behind it, so that it turns up wherever a picture does. */
async function save(me: Me, cover: File | null, size: { width: number; height: number }, film: { clip: string; seconds: number } | { youtube: string; alt: string }): Promise<Picture> {
  // The cover takes the shape of the film, whatever was sent along with it.
  const scale = Math.min(1, 1080 / Math.max(size.width, size.height));
  const [width, height] = [size.width, size.height].map((n) => Math.max(2, Math.round(n * scale)));
  const shaped = cover && (await cover.arrayBuffer().then((b) => sharp(Buffer.from(b), { limitInputPixels: 40_000_000 }).rotate().resize({ width, height, fit: "cover" }).jpeg({ quality: 90 }).toBuffer()).catch(() => null));
  const { url, ...rest } = await storeImage(shaped ? new File([new Uint8Array(shaped)], "cover.jpg") : await blank(width, height), "phone");
  return toPicture(await db.pulseImage.create({ data: { ...rest, file: url, slot: "VIDEO", accountId: me.id, ...film }, select: pictureSelect }));
}

/** A clip from somebody's own phone. It waits, like a picture, until something uses it. */
export async function saveClip(me: Me, film: File, cover: File | null): Promise<Picture> {
  slowDown(me);
  const { url, seconds, width, height } = await storeClip(film);
  return save(me, cover, { width, height }, { clip: url, seconds }).catch(async (e) => {
    await removeImage(url);
    throw e;
  });
}

const still = async (id: string) => {
  // The large one is not there for every video. The small one always is, with black bars above and below a wide film.
  for (const [name, top, height] of [["maxresdefault", 0, 0], ["hqdefault", 45, 270]] as const) {
    const file = await fetch(`https://i.ytimg.com/vi/${id}/${name}.jpg`, { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.arrayBuffer() : null), () => null);
    if (!file) continue;
    const image = sharp(Buffer.from(file));
    const cut = await (height ? image.extract({ left: 0, top, width: 480, height }) : image).jpeg({ quality: 92 }).toBuffer().catch(() => null);
    if (cut) return new File([new Uint8Array(cut)], "cover.jpg");
  }
  return null;
};
/** One on YouTube. Its cover is fetched once and kept here, so that nobody's browser talks to YouTube before they press play. */
export async function saveYouTube(me: Me, link: string): Promise<Picture> {
  const video = youtubeVideo(link);
  if (!video) throw new ApiError(422, "That is not a link to a video on YouTube.");
  slowDown(me);
  const { title, problem } = await aboutVideo(video);
  if (problem) throw new ApiError(422, problem);
  return save(me, await still(video.id), { width: 1280, height: 720 }, { youtube: video.start ? `${video.id}:${video.start}` : video.id, alt: (title ?? "A video on YouTube").slice(0, 200) });
}
