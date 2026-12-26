export type Video = { id: string; start: number };

const HOSTS = /^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)$/;

/** "90", "90s" and "1m30s" are all a minute and a half. */
function seconds(text: string | null) {
  const m = text?.match(/^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s?)?$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/** The video a YouTube link is about, whichever way it was copied, or null. A playlist on its own is not one video. */
export function youtubeVideo(link: string | null | undefined): Video | null {
  const text = link?.trim() ?? "";
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!HOSTS.test(host)) return null;
  const [first, second] = url.pathname.split("/").filter(Boolean);
  const id = host.endsWith("youtu.be") ? first : first === "watch" ? url.searchParams.get("v") : ["shorts", "embed", "live", "v"].includes(first) ? second : null;
  return id && /^[\w-]{11}$/.test(id) ? { id, start: seconds(url.searchParams.get("t") ?? url.searchParams.get("start")) } : null;
}

export const youtubePage = ({ id, start }: Video) => `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}` : ""}`;

/** Every way of writing a video's address becomes the same one. Other links stay as they are. */
export function tidySong(link: string) {
  const video = youtubeVideo(link);
  return video ? youtubePage(video) : link;
}
