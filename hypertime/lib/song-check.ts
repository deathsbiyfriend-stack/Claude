import { ApiError } from "./api";
import { youtubePage, youtubeVideo } from "./youtube";

/** Some videos are gone, or may only be watched on YouTube itself. Better to hear that now than from a visitor. */
export async function checkSong(link: string | null | undefined) {
  const video = youtubeVideo(link);
  if (!video) return;
  const page = youtubePage({ ...video, start: 0 });
  const status = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`, { signal: AbortSignal.timeout(4000) }).then((r) => r.status, () => 0);
  const problem = status === 401 ? "Whoever uploaded that video does not let it play on other sites. Try another upload of the song." : status === 404 || status === 400 ? "YouTube has no such video, or it is private. Check the link." : null;
  // Anything else says more about YouTube's mood than about the video.
  if (problem) throw new ApiError(422, problem, { themeSongUrl: problem });
}
