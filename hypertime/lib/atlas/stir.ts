import { getIO, rooms } from "../realtime";

/** What has changed on the maps: who is where and who holds what, what is happening, or the places themselves. */
export type AtlasNews = "people" | "happening" | "places";
const PAUSE = 1500;
const desk = globalThis as unknown as { atlasNews?: Map<AtlasNews, { at: number; timer?: NodeJS.Timeout }> };

/** Tells every open map to look again. At once the first time, and then no more than once in a while, however much is going on. */
export function stirAtlas(what: AtlasNews) {
  const io = getIO();
  if (!io) return;
  const news = (desk.atlasNews ??= new Map());
  const last = news.get(what);
  if (last?.timer) return;
  const tell = () => {
    news.set(what, { at: Date.now() });
    getIO()?.to(rooms.atlas).emit("atlas", { what });
  };
  const wait = last ? last.at + PAUSE - Date.now() : 0;
  if (wait <= 0) return tell();
  const timer = setTimeout(tell, wait);
  timer.unref();
  news.set(what, { at: last!.at, timer });
}
