/** Every number a skirmish has of its own. Hits and healing follow lib/rules.ts, as in any other fight. Safe in the browser. */
export const SKIRMISH = {
  /** People on one side. A bigger fight is a boss fight. */
  most: 4,
  /** Coins for everybody who wins, for each player who took part. NPCs make a fight bigger, and not richer. */
  coins: 30,
  /** A fight that is over sooner than this pays its share of the whole. */
  fullFrom: 3,
  /** Beating the same players pays once in this many days. */
  days: 7,
  /** What healing, shields and hits taken for somebody else count for in the summary, next to damage. */
  helps: 1.5,
  /** Moves in a row somebody can let the clock make before they are down. */
  misses: 3,
  /** How long an open skirmish waits for somebody to begin it. */
  lobbyDays: 14,
  pauseDays: 7,
  pauses: 2,
  /** Without a clock, a fight nobody has made a move in for this long is called off. */
  quietDays: 30,
  /** How long until everybody can be asked again whether they are ready, in hours. */
  askAgain: 6,
  /** People who can be asked to come, at any one time. */
  invites: 12,
  /** Reminders go out with this share of the time left. */
  reminders: [0.5, 0.1],
} as const;
/** How long a side has to make a move, in hours. Null is no clock at all. */
export const HOURS = [6, 12, 24, 48] as const;
export const LIMITS = [5, 10, 15, 20] as const;
export const SIDE_NAMES = { A: "Team A", B: "Team B" } as const;

/** What a win pays: 30 coins for every player who took part, and less when it was over before it had begun. */
export const winPay = (players: number, rounds: number) => Math.floor(players * SKIRMISH.coins * Math.min(1, rounds / SKIRMISH.fullFrom));
