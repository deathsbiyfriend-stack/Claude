/**
 * How big somebody is, as opposed to how far they have come. Points and ranks are earned by writing. A scale is who the
 * character is: no amount of training makes Robin a Kryptonian. Scales are whole numbers, ten to a step, so that a high
 * Street is 13 and a low Herald is 27, and nothing ever has to be rounded. Safe in the browser.
 */
export const SCALES = [
  { key: "CIVILIAN", label: "Civilian", does: "Ordinary people. All they have is their nerve, and there is plenty of it.", who: "Lois Lane, Jimmy Olsen, Jim Gordon", leverage: 5 },
  { key: "STREET", label: "Street", does: "The best that training, gadgets and stubbornness can do.", who: "Batman, Robin, Green Arrow, Deathstroke", leverage: 4 },
  { key: "METAHUMAN", label: "Metahuman", does: "Real powers, and real limits to them.", who: "Cyborg, Static, Beast Boy, Killer Croc", leverage: 3 },
  { key: "HERALD", label: "Herald", does: "The ones a whole city looks up to see.", who: "Superman, Wonder Woman, the Flash, Green Lantern", leverage: 2 },
  { key: "COSMIC", label: "Cosmic", does: "Worlds end when they are in a bad mood.", who: "Darkseid, the Anti-Monitor, the Spectre", leverage: 1 },
  { key: "ABSTRACT", label: "Abstract", does: "Less a person than a law of the universe.", who: "The Endless, Lucifer, Perpetua", leverage: 0 },
] as const;
export type ScaleKey = (typeof SCALES)[number]["key"];

export const QUALITIES = { low: { by: -3, label: "Low", does: "New to it, or only just there." }, mid: { by: 0, label: "Middle", does: "Where most people are." }, high: { by: 3, label: "High", does: "Among the very best there are at this scale." } } as const;
export type QualityKey = keyof typeof QUALITIES;

/** Somebody nobody has looked at yet. */
export const PLAIN_SCALE = 10;
/** The highest step a player can choose. Cosmic and Abstract are for the staff to give, and stand outside the ranking. */
export const PLAYERS_TOP = 3;

export const SCALE = {
  /** What each tenth of a step costs whoever is smaller, and gives whoever is bigger, within a step. */
  slight: 0.035,
  bigger: 0.025,
  biggerMost: 1.5,
  /** One step down: half. Up to this many tenths below. */
  one: 13,
  half: 0.5,
  /** Two steps down: a tenth, and never more than this share of their full HP however much somebody has trained. A plain strike does nothing at all. */
  two: 23,
  tenth: 0.1,
  tenthMost: 0.01,
  /** The most that one hit which counts in full can take from somebody two steps up or more, as a share of their full HP. One step can be made up for with training, and two cannot. */
  through: { specific: 0.25, suppress: 0.15, broad: 0.15, spot: 0.15, prepared: 0.15, equalizer: 0.1, pierce: 0.1, brilliance: 0.15, /** For each point. */ gambit: 0.08 },
  /** From this many tenths on, one of the two is the underdog, and has leverage. */
  underdog: 8,
  /** From this many tenths on, whoever is bigger has to choose between holding back and going all out. */
  crush: 14,
  /** Held back, a hit never takes more than this share of somebody's full HP. All out, it never takes less. */
  quarter: 0.25,
  /** How far somebody can hold back. */
  holds: 20,
  /** The least that a particular weakness takes from somebody bigger, as a share of their full HP. */
  weakFloor: 0.1,
  /** How far down a particular weakness brings them, and something that shuts them down. */
  low: 10,
  shut: 20,
  /** What a plan adds to the attack it was for: this share of somebody's Intelligence. */
  plan: 0.5,
  spotlight: 1.25,
  spotlightWords: 300,
  /** What the gambit adds for each point that goes into it. */
  gambit: 0.4,
  /** Turning the tide gives back this share of somebody's full energy. */
  tide: 0.25,
  /** What the staff can do to somebody's scale for one fight. */
  shifts: [-20, -10, 10],
} as const;

export const stepOf = (scale: number) => Math.max(0, Math.min(SCALES.length - 1, Math.round(scale / 10)));
export const scaleOf = (scale: number) => SCALES[stepOf(scale)];
export const qualityOf = (scale: number): QualityKey => (scale < stepOf(scale) * 10 ? "low" : scale > stepOf(scale) * 10 ? "high" : "mid");
export const toScale = (step: number, quality: QualityKey) => step * 10 + QUALITIES[quality].by;
/** Every scale there is, lowest first. */
export const ALL_SCALES = SCALES.flatMap((_, i) => (["low", "mid", "high"] as const).map((q) => toScale(i, q)));
export const isScale = (n: unknown): n is number => typeof n === "number" && ALL_SCALES.includes(n);
/** "Herald", "Street, high". */
export const scaleName = (scale: number) => `${scaleOf(scale).label}${qualityOf(scale) === "mid" ? "" : `, ${QUALITIES[qualityOf(scale)].label.toLowerCase()}`}`;
export const beyondPlayers = (scale: number) => stepOf(scale) > PLAYERS_TOP;

/** Points and scale in one number, which is what the ranking goes by. Each step up counts double. The database works it out the same way. */
export const might = (total: number, scale: number) => Math.round(total * 2 ** (scale / 10 - 1));

const STEPS = ["", "one step", "two steps", "three steps", "four steps", "five steps"];
/** How far apart two scales are, in words: "a little", "two steps". Counted the way the fights do, where 14 tenths are already two steps. */
export const apart = (tenths: number) => (Math.abs(tenths) < SCALE.underdog ? "a little" : STEPS[Math.max(1, Math.min(5, Math.ceil((Math.abs(tenths) - 3) / 10)))]);

// ---- What somebody will and will not do to a smaller person

export const RESTRAINTS = {
  NEVER: { label: "Never kills", does: "Holds back against anybody two steps below, all by themselves. Going all out has to be chosen, and people will hear about it." },
  LAST: { label: "Kills only if there is no other way", does: "Decides each time whether to hold back." },
  RUTHLESS: { label: "Has no rule against killing", does: "Hits as hard as they can. They can still choose to hold back." },
} as const;
export type Restraint = keyof typeof RESTRAINTS;
export const RESTRAINT_KEYS = Object.keys(RESTRAINTS) as [Restraint, ...Restraint[]];
export const isRestraint = (key: unknown): key is Restraint => typeof key === "string" && Object.hasOwn(RESTRAINTS, key);

// ---- Leverage: what the smaller one has

export const LEVERAGE = {
  pierce: { label: "Pierce the gap", cost: 1, does: "This attack counts in full, as if the two of you were the same size." },
  brilliance: { label: "Moment of brilliance", cost: 2, does: "This attack counts in full, and their guard counts for nothing." },
  tide: { label: "Turn the tide", cost: 2, does: "Shake off everything bad that is on you, and get a quarter of your energy back. Then make your move." },
  gambit: { label: "Underdog’s gambit", cost: 2, does: `Everything you have left, on one attack. It counts in full, no guard, shield or bodyguard stops it, and it does ${Math.round(SCALE.gambit * 100)}% more for each point.` },
} as const;
export type LeverageKey = keyof typeof LEVERAGE;
export const LEVERAGE_KEYS = Object.keys(LEVERAGE) as [LeverageKey, ...LeverageKey[]];
/** What it takes to stay standing when a hit would have ended it. It happens by itself, once. */
export const DEFY = { label: "Defy death", cost: 3, does: "With three points in hand, the hit that should have ended it leaves you with 1 HP instead. It happens by itself." } as const;
export const SPOTLIGHT = { label: "Spotlight", cost: 1, does: `Write at least ${SCALE.spotlightWords} characters for this turn, and the attack does a quarter more. It can go with any of the others.` } as const;

/** What taking a turn to prepare does, for its button. */
export const PREPARE = "Once in a fight. Keep your guard up now, and your next attack counts in full, with half of your Intelligence on top";

/** What somebody adds to a move. Left out, they have nothing to spend, and hold back or not as they always do. */
export type Effort = { leverage?: LeverageKey | null; spotlight?: boolean; /** True holds back, false goes all out. */ hold?: boolean | null; /** What goes into it. The rules fill this in. */ points?: number };

export const startingLeverage = (scale: number) => scaleOf(scale).leverage;
/** What these choices take out of somebody's leverage. */
export const spends = (how: Effort, has: number) => (how.leverage === "gambit" ? has : (how.leverage ? LEVERAGE[how.leverage].cost : 0) + (how.spotlight ? SPOTLIGHT.cost : 0));

