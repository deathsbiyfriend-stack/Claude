/**
 * Opens the Atlas in a browser with 500 people on it, and checks what only a browser can say: how smoothly it moves,
 * that few faces are drawn at once, phones, and people who asked for less motion.
 *
 *   npm run check:atlas                       the site at http://localhost:3000 and the database in .env
 *   BASE=http://localhost:3100 npm run check:atlas
 *
 * Needs a production build that is running, at least one character in the database, and Playwright (see check-timeline.mjs).
 * It adds its own people, takes them away again, and refuses to touch a database on another computer.
 */
import "dotenv/config";
import { createRequire } from "node:module";
import path from "node:path";
import pg from "pg";

const BASE = process.env.BASE ?? "http://localhost:3000";
const MANY = 500;
const url = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("This adds people to test with, so it only works on a database on your own computer.");

const find = createRequire(import.meta.url);
const place = [undefined, ...(process.env.NODE_PATH ?? "").split(path.delimiter).filter(Boolean)].flatMap((from) => {
  try {
    return find.resolve("playwright", from ? { paths: [from, path.dirname(from)] } : undefined);
  } catch {
    return [];
  }
})[0];
if (!place) throw new Error("Playwright is not installed. See the top of check-timeline.mjs.");
const { chromium } = find(place);

const db = new pg.Client({ connectionString: url.href });
await db.connect();
const mark = `Passer-by ${Date.now()}-`;

let failed = 0;
const check = (label, ok, seen = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${seen === "" ? "" : `  (${seen})`}`);
};

const browser = await chromium.launch();
try {
  const { rowCount } = await db.query(
    `INSERT INTO characters
     SELECT (jsonb_populate_record(null::characters, to_jsonb(c) || jsonb_build_object('id', gen_random_uuid(), 'name', $1 || n, 'alias', null, 'claimedAs', null, 'isNemesis', false))).*
     FROM (SELECT * FROM characters WHERE "moderationStatus" = 'APPROVED' AND "droppedAt" IS NULL AND NOT "isNpc" ORDER BY "createdAt" LIMIT 1) c, generate_series(1, $2::int) n`,
    [mark, MANY],
  );
  if (rowCount !== MANY) throw new Error("There has to be an approved character in the database to copy.");
  const from = `SELECT r.id, row_number() OVER (ORDER BY r.slug) n, count(*) OVER () many FROM map_regions r JOIN map_worlds w ON w.id = r."worldId" WHERE w.key = 'earth' AND r.kind = 'PLACE' AND NOT r."isHidden"`;
  await db.query(
    `INSERT INTO character_presences ("characterId", mode, "regionId", "toRegionId", "movedAt")
     SELECT c.id, CASE WHEN c.n % 25 = 0 THEN 'IN_TRANSIT' ELSE 'CURRENT' END, a.id, CASE WHEN c.n % 25 = 0 THEN b.id END, now() - (c.n % 12) * interval '1 day'
     FROM (SELECT id, row_number() OVER () n FROM characters WHERE name LIKE $1 || '%') c JOIN (${from}) a ON a.n = 1 + c.n % a.many JOIN (${from}) b ON b.n = 1 + (c.n + 3) % b.many`,
    [mark],
  );

  const open = async (options = {}) => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options })).newPage();
    page.on("pageerror", (e) => check("no errors on the page", false, e.message));
    await page.goto(`${BASE}/maps`);
    await page.locator(".atlas-ground[data-shown]").waitFor();
    await page.waitForTimeout(900);
    return page;
  };

  // ---- Speed
  const page = await open();
  const drawn = await page.evaluate(() => ({ groups: document.querySelectorAll(".atlas-people").length, all: document.querySelectorAll("[data-testid=atlas] *").length }));
  check("faces that lie on each other are one group", drawn.groups < 120 && drawn.all < 2500, `${drawn.groups} groups for ${MANY} people`);
  const pulled = await page.evaluate(async () => {
    const stage = document.querySelector("[data-testid=atlas] .atlas-ground").parentElement;
    const slow = [];
    const watch = new PerformanceObserver((list) => slow.push(...list.getEntries().map((e) => Math.round(e.duration))));
    watch.observe({ type: "longtask" });
    const say = (type, x, y) => stage.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y }));
    const frames = [];
    const start = performance.now();
    let last = start;
    say("pointerdown", 1000, 500);
    while (performance.now() - start < 5000) {
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      frames.push(now - last);
      last = now;
      say("pointermove", 1000 - Math.sin((now - start) / 320) * 260, 500 + Math.cos((now - start) / 250) * 120);
    }
    say("pointerup", 1000, 500);
    frames.sort((a, b) => a - b);
    return { fps: Math.round((frames.length / 5000) * 1000), middle: frames[Math.floor(frames.length / 2)], slowest: Math.round(frames.at(-1)), slow };
  });
  check("pulls around at 60 frames a second", pulled.fps >= 57 && pulled.middle < 17.5, `${pulled.fps} frames a second, the slowest took ${pulled.slowest} ms`);
  check("nothing holds the map up for more than 50 ms", pulled.slow.length === 0, pulled.slow.join(", ") || "none");

  // ---- Phones, and less motion
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  check("a phone shows them too, and nothing sticks out", (await phone.locator(".atlas-people").count()) > 3 && (await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)));
  const calm = await open({ reducedMotion: "reduce" });
  const still = await calm.evaluate(async () => {
    const where = () => [...document.querySelectorAll(".atlas-people button[data-travels]")].map((e) => Math.round(e.getBoundingClientRect().x)).join();
    const was = where();
    await new Promise((r) => setTimeout(r, 800));
    return { same: was !== "" && was === where(), moving: document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length };
  });
  check("with less motion nobody drifts and nothing pulses", still.same && still.moving === 0, JSON.stringify(still));
} catch (error) {
  check("got to the end", false, error.message);
} finally {
  await db.query(`DELETE FROM characters WHERE name LIKE $1 || '%'`, [mark]);
  await db.end();
  await browser.close();
}
console.log(failed ? `${failed} problem(s)` : "All good");
process.exit(failed ? 1 : 0);
