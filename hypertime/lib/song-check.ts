import { ApiError } from "./api";
import { youtubePage, youtubeVideo, type Video } from "./youtube";

/** What YouTube says about a video: what it is called, and why it cannot be played here. */
export async function aboutVideo(video: Video): Promise<{ title: string | null; problem: string | null }> {
  const page = youtubePage({ ...video, start: 0 });
  const answer = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`, { signal: AbortSignal.timeout(4000) }).catch(() => null);
  const status = answer?.status ?? 0;
  if (status === 401) return { title: null, problem: "Whoever uploaded that video does not let it play on other sites. Try another upload of it." };
  if (status === 404 || status === 400) return { title: null, problem: "YouTube has no such video, or it is private. Check the link." };
  // Anything else says more about YouTube's mood than about the video.
  const title = status === 200 ? await answer!.json().then((a: { title?: unknown }) => a.title, () => null) : null;
  return { title: typeof title === "string" && title.trim() ? title.trim() : null, problem: null };
}

/** Some videos are gone, or may only be watched on YouTube itself. Better to hear that now than from a visitor. */
export async function checkSong(link: string | null | undefined) {
  const video = youtubeVideo(link);
  if (!video) return;
  const { problem } = await aboutVideo(video);
  if (problem) throw new ApiError(422, problem, { themeSongUrl: problem });
}
