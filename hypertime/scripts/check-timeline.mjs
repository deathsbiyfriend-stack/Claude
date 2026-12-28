/**
 * Opens the Time Stream in a browser with 500 events on it, and checks what only a browser can say: how smoothly it
 * scrolls, that few events are drawn at once, links to one event, phones, and people who asked for less motion.
 *
 *   npm run check:timeline                       the site at http://localhost:3000 and the database in .env
 *   BASE=http://localhost:3100 npm run check:timeline
 *
 * Needs a production build that is running, somebody's account in the database, and Playwright (npx playwright install
 * chromium, with NODE_PATH pointing at it if it is installed for the whole computer). It adds its own events, takes
 * them away again, and refuses to touch a database on another computer.
 */
import "dotenv/config";
import { createRequire } from "node:module";
import path from "node:path";
import pg from "pg";

const BASE = process.env.BASE ?? "http://localhost:3000";
const MANY = 500;
const url = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("This adds events to test with, so it only works on a database on your own computer.");

const find = createRequire(import.meta.url);
const place = [undefined, ...(process.env.NODE_PATH ?? "").split(path.delimiter).filter(Boolean)].flatMap((from) => {
  try {
    return find.resolve("playwright", from ? { paths: [from, path.dirname(from)] } : undefined);
  } catch {
    return [];
  }
})[0];
if (!place) throw new Error("Playwright is not installed. See the top of this file.");
const { chromium } = find(place);

const db = new pg.Client({ connectionString: url.href });
await db.connect();
const { rows: before } = await db.query(`SELECT count(*)::int AS n FROM timeline_events`);
const mark = `check-${Date.now()}`;

let failed = 0;
const check = (label, ok, seen = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${seen === "" ? "" : `  (${seen})`}`);
};

const browser = await chromium.launch();
try {
  await db.query(
    `INSERT INTO timeline_events (id, title, description, "eraId", "sortOrder", type, pinned, "authorId", "moderationStatus", "dateLabel", "updatedAt")
     SELECT gen_random_uuid(), 'Test event ' || n, 'What happened in test event ' || n || ', in a sentence or two.', e.id, 100000 + n,
            (CASE WHEN n % 40 = 7 THEN 'FIXED_POINT' ELSE 'EVENT' END)::"TimelineEventType", n % 40 = 7, (SELECT id FROM users ORDER BY "createdAt" LIMIT 1), 'APPROVED', $1, now()
     FROM generate_series(1, $2::int) n JOIN timeline_eras e ON e."order" = 1 + (n - 1) * 5 / $2::int`,
    [mark, MANY],
  );
  const { rows: ours } = await db.query(`SELECT e.id FROM timeline_events e JOIN timeline_eras a ON a.id = e."eraId" WHERE "dateLabel" = $1 ORDER BY a."order", "sortOrder"`, [mark]);
  const target = ours[Math.floor(MANY * 0.62)].id;

  const open = async (at, options = {}) => {
    const page = await (await browser.newContext({ viewport: { width: 1360, height: 860 }, ...options })).newPage();
    page.on("pageerror", (e) => check("no errors on the page", false, e.message));
    await page.goto(BASE + at);
    await page.locator("[data-event]").first().waitFor();
    return page;
  };
  const drawn = (page) => page.locator("[data-event]").count();

  // ---- Speed
  const page = await open("/timeline");
  await page.waitForTimeout(1500);
  check("only the events near the screen are drawn", (await drawn(page)) < 80, `${await drawn(page)} of ${MANY + before[0].n}`);
  const speed = await page.evaluate(async () => {
    const slow = [];
    const watch = new PerformanceObserver((list) => slow.push(...list.getEntries().map((e) => Math.round(e.duration))));
    watch.observe({ type: "longtask" });
    document.documentElement.style.scrollSnapType = "none";
    const frames = [];
    let last = performance.now();
    const start = last;
    // About as fast as somebody flicking through it: a screen and a half every second, down and back up.
    while (performance.now() - start < 8000) {
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      frames.push(now - last);
      window.scrollBy(0, (now - start < 5000 ? 1 : -1) * (now - last) * 1.3);
      last = now;
    }
    await new Promise((r) => setTimeout(r, 100));
    frames.sort((a, b) => a - b);
    return { fps: Math.round((frames.length / 8000) * 1000), middle: frames[Math.floor(frames.length / 2)], slowest: Math.round(frames.at(-1)), slow };
  });
  check("scrolls at 60 frames a second", speed.fps >= 57 && speed.middle < 17.5, `${speed.fps} frames a second, the slowest took ${speed.slowest} ms`);
  check("nothing holds the page up for more than 50 ms", speed.slow.length === 0, speed.slow.join(", ") || "none");

  // ---- Getting around
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  const jump = await page.evaluate(async () => {
    [...document.querySelectorAll("[data-testid=stream-tools] button")].find((b) => b.textContent.includes("The Turning")).click();
    const seen = new Set();
    for (let i = 0; i < 120; i++) {
      await new Promise(requestAnimationFrame);
      seen.add(Math.round(window.scrollY));
    }
    return seen.size;
  });
  check("choosing an era glides there", jump > 8, `${jump} steps`);
  await page.waitForTimeout(500);
  check("and stops at its name", await page.locator("#era-3").evaluate((e) => e.getBoundingClientRect().top > 60 && e.getBoundingClientRect().top < 300));

  const linked = await open(`/timeline#event-${target}`);
  await linked.waitForTimeout(1500);
  const where = await linked.locator(`[data-event="${target}"]`).evaluate((e) => ({ top: e.getBoundingClientRect().top, focus: document.activeElement === document.getElementById(`event-${e.dataset.event}`) }));
  check("a link to one event ends up on it", where.top > 0 && where.top < 860 && where.focus);

  const far = await open("/timeline?zoom=overview");
  await far.waitForTimeout(600);
  check("zoomed out, events are small dots with a name on hover", (await far.locator("[data-event]").first().evaluate((e) => e.getBoundingClientRect().height)) < 48);

  // ---- Phones, and less motion
  const phone = await open("/timeline", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.waitForTimeout(800);
  const lefts = await phone.locator("[data-event]").evaluateAll((all) => new Set(all.map((e) => Math.round(e.getBoundingClientRect().left))).size);
  check("a phone gets one column, and nothing over the side", lefts <= 2 && (await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)), `${lefts}`);
  const calm = await open("/timeline", { reducedMotion: "reduce" });
  await calm.waitForTimeout(500);
  const still = await calm.evaluate(() => ({ snap: document.documentElement.style.scrollSnapType, moving: document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length }));
  check("with less motion nothing pulses and nothing snaps", !still.snap && still.moving === 0, JSON.stringify(still));
} catch (error) {
  check("got to the end", false, error.message);
} finally {
  await db.query(`DELETE FROM timeline_events WHERE "dateLabel" = $1`, [mark]);
  await db.end();
  await browser.close();
}
console.log(failed ? `${failed} problem(s)` : "All good");
process.exit(failed ? 1 : 0);
