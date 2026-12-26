/** Reads a day and a time the way people type them, in their own time zone. */
export class BadDate extends Error {}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY = 24 * 60 * 60_000;

type Day = { y: number; m: number; d: number };

export function knownZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function wallClock(at: Date, zone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return { y: n("year"), m: n("month"), d: n("day"), h: n("hour"), min: n("minute") };
}

/** The moment a clock in `zone` shows this time. Asked twice, because the offset can differ on the other side of a clock change. */
function momentOf({ y, m, d }: Day, h: number, min: number, zone: string) {
  const wanted = Date.UTC(y, m - 1, d, h, min);
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const w = wallClock(new Date(guess), zone);
    guess += wanted - Date.UTC(w.y, w.m - 1, w.d, w.h, w.min);
  }
  return new Date(guess);
}

function readDay(text: string, today: Day): Day {
  const t = text.trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,/g, " ").replace(/\s+/g, " ");
  const base = Date.UTC(today.y, today.m - 1, today.d);
  const plus = (days: number): Day => {
    const at = new Date(base + days * DAY);
    return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
  };
  if (t === "today" || t === "tonight") return today;
  if (t === "tomorrow") return plus(1);
  const weekday = DAYS.findIndex((d) => new RegExp(`^(next |this )?${d}[a-z]*$`).test(t));
  if (weekday >= 0) return plus((weekday - new Date(base).getUTCDay() + 7) % 7 || 7);

  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3)) + 1;
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const slash = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
  const named = t.match(/^([a-z]{3,9}) (\d{1,2})(?: (\d{4}))?$/);
  const british = t.match(/^(\d{1,2}) ([a-z]{3,9})(?: (\d{4}))?$/);
  const [y, m, d] = iso ? [iso[1], +iso[2], +iso[3]] : slash ? [slash[3], +slash[1], +slash[2]] : named ? [named[3], month(named[1]), +named[2]] : british ? [british[3], month(british[2]), +british[1]] : [undefined, 0, 0];
  const day = { y: Number(y ?? today.y), m, d };
  const real = new Date(Date.UTC(day.y, day.m - 1, day.d));
  if (!m || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) throw new BadDate("I cannot read that day. Try `Friday`, `Jan 8` or `2027-01-08`.");
  // "Jan 8" typed in December means the one coming up.
  if (y === undefined && real.getTime() < base) day.y += 1;
  return day;
}

function readTime(text: string) {
  const m = text.trim().toLowerCase().replace(/\s|\./g, "").match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  const min = Number(m?.[2] ?? 0);
  let h = Number(m?.[1] ?? -1);
  if (m?.[3]) h = h < 1 || h > 12 ? -1 : (h % 12) + (m[3] === "pm" ? 12 : 0);
  // "8" on its own could be either half of the day.
  if (!m || h < 0 || h > 23 || min > 59 || (!m[2] && !m[3])) throw new BadDate("I cannot read that time. Try `8pm`, `8:30 pm` or `20:30`.");
  return { h, min };
}

export function readWhen(day: string, time: string, zone: string, now = new Date()): Date {
  if (!knownZone(zone)) throw new BadDate("I do not know that time zone. Pick one from the list.");
  const { h, min } = readTime(time);
  const at = momentOf(readDay(day, wallClock(now, zone)), h, min, zone);
  if (at <= now) throw new BadDate("That moment is already in the past. I can only schedule forwards.");
  return at;
}
