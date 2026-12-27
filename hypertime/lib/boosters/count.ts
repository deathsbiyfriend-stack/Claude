/**
 * How many boosts each member has. Discord tells a bot who boosts and since when, and how many boosts the server
 * has in all, but never how many are whose. So Skeets keeps his own count, from three things: the message Discord
 * posts for every new boost, the total, and the rule that everybody who boosts has at least one.
 *
 * It can be wrong in one way. When somebody takes back one of several boosts, nothing says who it was, unless
 * only one person had more than one. Then the numbers no longer add up, and an admin is asked to look.
 */
export type Known = { discordId: string; since: number; boosts: number };
type Look = {
  before: Known[];
  /** This moment, for telling who has only just started. */
  at: number;
  /** Everybody who boosts right now. */
  now: { discordId: string; since: number }[];
  /** The server's own total. */
  total: number;
  /** Boosts since the last look on top of anybody's first: see laterBoosts. */
  more: ReadonlyMap<string, number>;
  /** Whether `now` really is everybody. Without that, the total says nothing. */
  whole: boolean;
  /** Last time there were too many as well. The total can lag a moment behind, so once is not enough to take any away. */
  wasOver?: boolean;
};
type Counted = { boosts: Map<string, number>; /** Boosts nobody could be matched with. Below zero when there are too many. */ loose: number };

const FIRST = 2 * 60_000;
const RECENT = 15 * 60_000;
/**
 * The boost messages that are not about somebody's first boost. Discord posts one for that as well, right at the moment
 * their boosting starts, and it can arrive just after Skeets has already noticed them. Several bought at once share one message.
 */
export function laterBoosts(messages: { author: string; at: number; boosts?: number }[], now: Look["now"]): Map<string, number> {
  const since = new Map(now.map((m) => [m.discordId, m.since]));
  const more = new Map<string, number>();
  const first = new Set<string>();
  for (const m of messages.toSorted((a, b) => a.at - b.at)) {
    const start = since.get(m.author);
    if (start === undefined || m.at < start - FIRST) continue;
    const isFirst = m.at <= start + FIRST && !first.has(m.author);
    if (isFirst) first.add(m.author);
    const extra = (m.boosts ?? 1) - (isFirst ? 1 : 0);
    if (extra > 0) more.set(m.author, (more.get(m.author) ?? 0) + extra);
  }
  return more;
}

export function countBoosts({ at, before, now, total, more, whole, wasOver = false }: Look): Counted {
  const known = new Map(before.map((b) => [b.discordId, b]));
  const boosts = new Map<string, number>();
  const changed: string[] = [];
  const recent: string[] = [];
  for (const m of now) {
    const was = known.get(m.discordId);
    const extra = more.get(m.discordId) ?? 0;
    // A new starting date means they stopped and came back, so the old count is over.
    const same = was && was.boosts > 0 && was.since === m.since;
    boosts.set(m.discordId, (same ? was.boosts : 1) + extra);
    if (!same || extra > 0) changed.push(m.discordId);
    if (at - m.since < RECENT) recent.push(m.discordId);
  }
  if (!whole || now.length === 0) return { boosts, loose: 0 };

  const loose = () => total - [...boosts.values()].reduce((a, b) => a + b, 0);
  const add = (id: string, n: number) => boosts.set(id, Math.max(1, boosts.get(id)! + n));
  if (loose() > 0) {
    // The total can follow a moment later, when nothing else has changed any more. Then it is whoever started just now.
    const who = changed.length > 0 ? changed : recent;
    const only = now.length === 1 ? now[0].discordId : who.length === 1 ? who[0] : null;
    if (only) add(only, loose());
  }
  if (loose() < 0 && wasOver) {
    // Everybody else has at least one, which leaves this many for any one person.
    const most = Math.max(1, total - (now.length - 1));
    for (const [id, n] of boosts) if (n > most) boosts.set(id, most);
    const several = [...boosts].filter(([, n]) => n > 1);
    if (loose() < 0 && several.length === 1) add(several[0][0], loose());
  }
  return { boosts, loose: loose() };
}
