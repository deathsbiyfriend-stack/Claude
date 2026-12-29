/** The words and numbers of the Comic Rack. Safe in the browser. */
export const PUBLISHER = "SKEPSEIS COMICS";

export const RUN_TYPES = {
  SOLO: { name: "Solo book", about: "One character carries it." },
  TEAM_BOOK: { name: "Team book", about: "A team, and everything that comes with one." },
  ARC: { name: "Story arc", about: "One story, told over a few issues." },
  LIMITED_SERIES: { name: "Limited series", about: "It has an ending, and you know roughly where." },
  ONGOING_SERIES: { name: "Ongoing series", about: "It goes on for as long as people write." },
  ONE_SHOT: { name: "One-shot", about: "One issue. That is all it needs." },
  ANNUAL: { name: "Annual", about: "Giant-size. An issue can be twice as long, and it goes to the front of the rack." },
  EVENT: { name: "Event", about: "Everybody is in it, and things will not be the same." },
} as const;
export type RunType = keyof typeof RUN_TYPES;

export type RunStatus = "DRAFT" | "SUBMITTED" | "CANON" | "ONGOING" | "COMPLETED" | "HIATUS" | "CANCELLED";
export const RUN_STATUS: Record<RunStatus, { name: string; about: string }> = {
  DRAFT: { name: "Draft", about: "Only you and the people credited can see it." },
  SUBMITTED: { name: "With the editors", about: "A moderator is reading it." },
  CANON: { name: "Canon", about: "Out now, and part of the story." },
  ONGOING: { name: "Ongoing", about: "More issues are coming." },
  COMPLETED: { name: "Complete", about: "The last issue is out." },
  HIATUS: { name: "On hiatus", about: "It is taking a break." },
  CANCELLED: { name: "Cancelled", about: "There will not be any more." },
};
/** Out in the world. Everybody can read these. */
export const LIVE = ["CANON", "ONGOING", "COMPLETED", "HIATUS", "CANCELLED"] as const satisfies RunStatus[];
/** The ones that take letters, and that have a place on the Continuity Weave. */
export const IN_PRINT = ["CANON", "ONGOING", "COMPLETED"] as const satisfies RunStatus[];
export const isLive = (status: RunStatus) => (LIVE as readonly RunStatus[]).includes(status);
export const inPrint = (status: RunStatus) => (IN_PRINT as readonly RunStatus[]).includes(status);

/** The Comic Code. Whatever it says, the rules of the forum stay the same: nothing explicit, on any page. */
export const RATINGS = {
  ALL_AGES: { name: "All Ages", mark: "ALL AGES", about: "Nothing in it that would keep anybody awake." },
  TEEN: { name: "Teen", mark: "TEEN", about: "Fights, danger and hard choices." },
  MATURE: { name: "Mature", mark: "MATURE", about: "Violence, loss and heavy subjects." },
  ADULTS_ONLY: { name: "Adults Only", mark: "ADULTS ONLY", about: "The darkest themes there are. Readers say they are 18 or older first. Nothing explicit, here or anywhere else." },
} as const;
export type Rating = keyof typeof RATINGS;

export const VARIANTS = {
  MAIN: { name: "Main cover", about: "The one everybody knows." },
  ALT: { name: "Alternate", about: "Another cover for the same issue." },
  SKETCH: { name: "Sketch", about: "Your art, taken back to pencil." },
  FOIL: { name: "Foil", about: "Catches the light." },
  HOLO: { name: "Hologram", about: "Changes as it moves." },
  INCENTIVE: { name: "Incentive", about: "The one collectors fight over." },
} as const;
export type VariantType = keyof typeof VARIANTS;

/** Who did what, in the order it is printed. */
export const ROLES = {
  WRITER: { name: "Writer", line: "Written by" },
  PLOT: { name: "Plot", line: "Plot by" },
  ART: { name: "Art", line: "Art by" },
  COVER: { name: "Cover", line: "Cover by" },
  LETTERS: { name: "Letters", line: "Letters by" },
  EDITOR: { name: "Editor", line: "Edited by" },
  CONSULTANT: { name: "Consultant", line: "With help from" },
  PRODUCER: { name: "Producer", line: "Produced by" },
} as const;
export type CreditRole = keyof typeof ROLES;
export const ROLE_KEYS = Object.keys(ROLES) as [CreditRole, ...CreditRole[]];

export const GENRES = ["Action", "Mystery", "Horror", "Romance", "Comedy", "Cosmic", "Magic", "Noir", "Slice of life", "War", "Crime", "Tragedy", "Time travel", "Crossover"] as const;
export const crossoverTag = (runId: string) => `crossover:${runId}`;
const CROSSOVER = /^crossover:([0-9a-f-]{36})$/;
export const crossovers = (tags: string[]) => tags.flatMap((t) => t.match(CROSSOVER)?.[1] ?? []);
export const genresOf = (tags: string[]) => tags.filter((t) => !CROSSOVER.test(t));

export const COMICS = {
  /** An issue holds this many words when it goes into a run. A thread that is still being written can grow past it. */
  words: 30_000,
  annual: 2,
  /** How long a deleted run can be brought back. */
  restoreDays: 30,
  /** Somebody with this many posts is trusted with comics, unless a moderator turned one down since. */
  trustedPosts: 20,
  letter: 2000,
  soapbox: 2000,
  noPrizesPerMonth: 3,
  prize: 50,
  picksPerMonth: 5,
  imprints: 6,
  covers: 60,
  runs: 30,
  variants: 8,
  pinUps: 6,
  ads: 6,
  orderEntries: 200,
} as const;
export const wordLimit = (type: RunType) => COMICS.words * (type === "ANNUAL" ? COMICS.annual : 1);

/** "2027-01", in the forum's own time, which is UTC. */
export const monthOf = (date = new Date()) => date.toISOString().slice(0, 7);
export function monthBefore(month: string) {
  const [year, m] = month.split("-").map(Number);
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
}
export const monthName = (month: string) => new Date(`${month}-15T00:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export const countWords = (text: string) => text.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
export const issueName = (run: string, number: number) => `${run} #${number}`;
/** How long it takes to read, at an easy pace. */
export const minutes = (words: number) => Math.max(1, Math.round(words / 230));
export const readTime = (words: number) => (minutes(words) === 1 ? "About a minute" : `About ${minutes(words)} minutes`);
