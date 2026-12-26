import { afterEach, expect, test, vi } from "vitest";
import { audioUrl, profileSchema, threadSchema } from "./schemas";
import { checkSong } from "./song-check";
import { youtubeVideo } from "./youtube";

const ID = "M7lc1UVf-VE";
const plain = `https://www.youtube.com/watch?v=${ID}`;

test.each([
  [`https://www.youtube.com/watch?v=${ID}`, 0],
  [`https://youtube.com/watch?app=desktop&v=${ID}&list=PLxyz&index=3`, 0],
  [`https://m.youtube.com/watch?v=${ID}&t=90s`, 90],
  [`https://music.youtube.com/watch?v=${ID}&si=abc`, 0],
  [`https://youtu.be/${ID}?si=abcdef&t=1m30s`, 90],
  [`https://youtu.be/${ID}?t=1h2m3s`, 3723],
  [`https://www.youtube.com/shorts/${ID}?feature=share`, 0],
  [`https://www.youtube.com/live/${ID}`, 0],
  [`https://www.youtube-nocookie.com/embed/${ID}?start=12`, 12],
  [`youtu.be/${ID}`, 0],
])("reads %s", (link, start) => expect(youtubeVideo(link)).toEqual({ id: ID, start }));

test.each([
  "", "https://www.youtube.com/", "https://www.youtube.com/playlist?list=PLabcdefghijk", "https://www.youtube.com/@somebody", "https://www.youtube.com/watch?v=short",
  `https://youtube.com.evil.example/watch?v=${ID}`, `https://evil.example/youtu.be/${ID}`, `https://notyoutube.com/watch?v=${ID}`, `https://www.youtube.com/watch?v=${ID}"><script>`, "https://open.spotify.com/track/abc",
])("does not take %s for a video", (link) => expect(youtubeVideo(link)).toBeNull());

test("songs may be a video or an audio file, and a refusal says what works", () => {
  expect(audioUrl.parse(` https://youtu.be/${ID}?si=x `)).toBe(plain);
  expect(audioUrl.parse(`youtu.be/${ID}?t=90`)).toBe(`${plain}&t=90`);
  expect(audioUrl.parse("https://example.com/a.mp3")).toBe("https://example.com/a.mp3");
  for (const schema of [profileSchema, threadSchema.partial()]) {
    expect(schema.parse({ themeSongUrl: `https://youtu.be/${ID}` }).themeSongUrl).toBe(plain);
    const refused = schema.safeParse({ themeSongUrl: "https://open.spotify.com/track/abc" });
    expect(refused.error?.issues[0]).toMatchObject({ path: ["themeSongUrl"], message: expect.stringContaining("YouTube") });
  }
  expect(profileSchema.parse({ themeSongUrl: "" }).themeSongUrl).toBe("");
});

afterEach(() => vi.unstubAllGlobals());
const answer = (status: number) => vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));

test("a video that cannot play here is refused before it is saved", async () => {
  answer(404);
  await expect(checkSong(plain)).rejects.toMatchObject({ status: 422, fields: { themeSongUrl: expect.stringContaining("private") } });
  answer(401);
  await expect(checkSong(plain)).rejects.toMatchObject({ status: 422, fields: { themeSongUrl: expect.stringContaining("other sites") } });
});

test("a video is allowed when YouTube has no objection, or cannot be reached", async () => {
  for (const status of [200, 403, 429, 500]) {
    answer(status);
    await expect(checkSong(plain)).resolves.toBeUndefined();
  }
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
  await expect(checkSong(plain)).resolves.toBeUndefined();
});

test("only YouTube links are looked up", async () => {
  answer(404);
  await checkSong("https://example.com/a.mp3");
  await checkSong("");
  await checkSong(null);
  expect(fetch).not.toHaveBeenCalled();
});
