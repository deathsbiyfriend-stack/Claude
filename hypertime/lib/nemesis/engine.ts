import { ATTRIBUTE_KEYS, type AttributeKey, type StatBlock } from "../attributes";
import { begin, chosen, defendRestores, finish, IllegalMove, spend, whyNot, type Fighter, type FighterSnapshot, type TurnEvent } from "../combat-engine";
import { castSupport, give, shelter, unfocus, whyNoSupport, wound, type Haven, type Moving, type SupportLog, type Watch } from "../mending";
import { nameKey } from "../names";
import { afflict, costsTurn, extraOf, has, type StatusKey } from "../powers";
import { RULES } from "../rules";
import { effective, energyCost, isMove, isSupport, liveSpeed, resolveAttack, shutDownBy, type AbilitySpec, type AttackLog, type Change } from "../stats";
import { bringLow, defies, lower, prepare, sinksIn, unprepare, use, weigh, whyNoPlan, whyNotHow, type Spent } from "../scale/deeds";
import { sizeOf } from "../scale/gap";
import { SCALE, type Effort } from "../scale/rules";
import { banned, arenaField, bannedHere, nothingHeals, type Arena } from "./arena";
import { attackNamed, attacksOf, BOSS, isAnswer, pointsFor, TIERS, type OpenFile, type ThreatFile, type WeakPoint } from "./file";

/**
 * A boss fight. Everybody on one side moves in whatever order they like, and then it is the other side's turn, so that
 * nobody waits for one person in a different time zone. Hits are worked out by the same rules as in a duel, and there are
 * no dice here either. Pure, so the browser can show what a move will do before anybody makes it.
 */
export type Side = "HEROES" | "NEMESIS";
export type Tally = { damage: number; work: number; spots: number; covered: number; helped: number; solved: number; moves: number; /** HP given back to anybody, and damage that a shield of theirs took. Not there in fights from before support moves. */ healed?: number };
export const NO_TALLY: Tally = { damage: 0, work: 0, spots: 0, covered: 0, helped: 0, solved: 0, moves: 0, healed: 0 };
export type Hero = Fighter & {
  state: "IN" | "DOWN" | "OUT";
  /** The last round they moved in. */
  moved: number;
  /** Rounds in a row somebody did not answer for them. */
  missed: number;
  /** Has been helped up once, which is as often as it goes. */
  helped: boolean;
  covering: string | null;
  /** Waiting to take the next hit that is meant for somebody else. */
  watch?: Watch | null;
  /** Brought back once by a support move, which is a different thing from being helped up. */
  revived?: boolean;
  tally: Tally;
};
export type How = "beaten" | "goals" | "holdout" | "spot" | "riddle" | "downed" | "abandoned" | "outlasted" | "retreat" | "silence" | "called";
export type Outcome = { winner: Side | null; how: How };
export type BossState = {
  round: number;
  side: Side;
  /** Whoever was faster opens every round. */
  first: Side;
  /** From 0. */
  phase: number;
  points: number;
  /** Legendary moves made since the Nemesis last had a turn. */
  used: string[];
  /** A hero has moved since then, so the Nemesis may answer. */
  open: boolean;
  /** They have been stunned or frozen in this phase, and will not be again. */
  stopped: boolean;
  telegraph: { ability: string; needed: number; taken: number } | null;
  /** Work done on each objective, and how much it takes. */
  done: number[];
  need: number[];
  spots: number;
  spotsNeed: number;
  /** Attacks that have hit somebody, for phases that wait for one. */
  landed: string[];
  misses: number;
  raging: boolean;
  outcome: Outcome | null;
  /** A sanctuary the heroes have open. */
  haven?: Haven | null;
};
type FightFile = Omit<ThreatFile, "ways"> & { ways: (ThreatFile["ways"][number] | OpenFile["ways"][number])[] };
export type Battle = { file: FightFile; arena: Arena | null; /** As they are on their sheet. */ sheet: StatBlock; boss: Fighter; heroes: Hero[]; /** Heroes who come in with the next round. */ arriving: Hero[]; s: BossState };

export type BossEvent =
  | TurnEvent
  | { type: "side"; side: Side; round: number }
  | { type: "phase"; name: string; words: string }
  | { type: "telegraph"; ability: string; needed: number }
  | { type: "broken"; ability: string; by: string }
  | { type: "dropped"; ability: string }
  | { type: "goal"; name: string }
  | { type: "spot"; name: string }
  | { type: "covered"; who: string; by: string }
  | { type: "down"; who: string }
  | { type: "missed"; who: string }
  | { type: "left"; who: string; silent?: boolean }
  | { type: "joined"; who: string }
  | { type: "rage" }
  | { type: "arena"; text: string }
  | { type: "clue"; text: string }
  | { type: "haven"; name: string; healed: { name: string; healed: number }[]; over: boolean };

export type HeroAction =
  | { type: "strike" }
  | { type: "prepare" }
  | { type: "ability"; abilityId: string; /** Whoever a support move is for. */ on?: string[] }
  | { type: "defend" }
  | { type: "item"; name: string; heal: number; on?: string | null }
  | { type: "work"; goal: number }
  | { type: "cover"; on: string }
  | { type: "help"; on: string }
  | { type: "answer"; text: string }
  | { type: "leave" };
export type BossAction = { type: "strike"; on: string } | { type: "ability"; abilityId: string; on: string } | { type: "defend" } | { type: "telegraph" } | { type: "release" };
export type BossAnswer = { type: "strike"; on: string } | { type: "ability"; abilityId: string; on: string };

export type Hit = { target: FighterSnapshot; attack: AttackLog; damage: number; /** The weak point it found. */ spot: string | null; /** Whoever it was meant for, when somebody stepped in. */ meantFor: string | null; /** What a shield took of it, and what came back to them. */ shielded?: number; returned?: number; /** What a bodyguard took off it. */ less?: number };
export type BossLog = {
  version: 2;
  encounterId: string;
  /** Who the fight is against, because half of the posts are by heroes. */
  nemesis: string;
  round: number;
  side: Side;
  action: HeroAction["type"] | BossAction["type"] | "step" | "retreat" | /** Nobody chose these: the first post of a fight, and the last one when the clock ended it. */ "start" | "end";
  /** What they used, or did. */
  move: string;
  /** What a legendary move took. */
  points: number | null;
  actor: FighterSnapshot;
  hits: Hit[];
  /** Whoever a move was for: healed, covered or helped up. */
  on: FighterSnapshot | null;
  healed: number;
  energySpent: number;
  energyRestored: number;
  work: { goal: string; steps: number; done: number; need: number } | null;
  guess: { text: string; right: boolean } | null;
  /** What happened since the post before this one, without anybody choosing it. */
  before: BossEvent[];
  events: BossEvent[];
  outcome: Outcome | null;
  /** On the first post: who they are up against. */
  against?: string[];
  support?: SupportLog;
  /** What a hero spent on this move. */
  spent?: Spent;
};

const copy = <T>(value: T): T => structuredClone(value);
const other = (side: Side): Side => (side === "HEROES" ? "NEMESIS" : "HEROES");
export const standing = (b: Pick<Battle, "heroes">) => b.heroes.filter((h) => h.state === "IN");
export const yetToMove = (b: Pick<Battle, "heroes" | "s">) => (b.s.side === "HEROES" ? standing(b).filter((h) => h.moved < b.s.round) : []);
const wayOf = <H extends FightFile["ways"][number]["how"]>(b: Pick<Battle, "file">, how: H) => b.file.ways.find((w) => w.how === how) as Extract<ThreatFile["ways"][number], { how: H }> | undefined;
const pointsEach = (b: Pick<Battle, "file" | "s">) => TIERS[b.file.tier].points + (b.s.raging ? BOSS.ragePoints : 0);

/** The attributes in a phase. Points move, and none are added. */
export function statsIn(sheet: StatBlock, file: Pick<ThreatFile, "phases">, phase: number): StatBlock {
  const shift = file.phases[phase]?.shift;
  return shift ? { ...sheet, [shift.from]: sheet[shift.from] - shift.points, [shift.to]: sheet[shift.to] + shift.points } : { ...sheet };
}
/** The two attributes somebody is best at. Work that asks for one of these goes twice as fast. */
export function bestAt(stats: StatBlock): AttributeKey[] {
  const second = ATTRIBUTE_KEYS.map((k) => stats[k]).sort((x, y) => y - x)[1];
  return ATTRIBUTE_KEYS.filter((k) => stats[k] >= second);
}
export const stepsFor = (hero: Pick<Fighter, "stats">, attribute: AttributeKey) => (bestAt(hero.stats).includes(attribute) ? 2 : 1);

/** The weak point this attack finds, if any. A plain strike never does. */
export function spotFor(b: Pick<Battle, "file" | "s" | "arena">, ability: AbilitySpec | null): WeakPoint | null {
  if (!ability) return null;
  const open = b.file.weakPoints.filter((w) => w.phase <= b.s.phase + 1);
  return open.find((w) => w.type === ability.damageType) ?? (ability.extra === "precise" ? (open[0] ?? null) : null);
}

/**
 * Somebody who made themselves a Nemesis has planned for whoever comes, so nobody is too big for them: against a bigger
 * hero they count as just as big. Against a smaller one they are as big as they are.
 */
export const ready = <F extends Fighter>(boss: F, hero: Fighter): F => (sizeOf(hero) > sizeOf(boss) ? { ...boss, scale: sizeOf(hero), shift: 0 } : boss);

/** One hit, worked out and not yet done. */
export function hitOn(b: Battle, from: Fighter, to: Fighter, ability: AbilitySpec | null, wide = false, how: Effort = {}): { damage: number; log: AttackLog; spot: WeakPoint | null } {
  const type = ability ? ability.damageType : ("kinetic" as const);
  const field = arenaField(b.arena, type);
  const more: Change[] = [...(field.more ?? [])];
  const also: Change[] = [...(field.also ?? [])];
  const atBoss = to.characterId === b.boss.characterId;
  const spot = atBoss ? spotFor(b, ability) : null;
  if (spot) more.push({ kind: "spot", label: spot.name, by: BOSS.weakPoint });
  if (!atBoss && b.s.raging) also.push({ kind: "rage", label: "Breaking point", by: BOSS.rageHit });
  if (!atBoss && wide) also.push({ kind: "wide", label: "Hits everybody", by: BOSS.wide });
  const guard = (field.guard ?? 1) * (atBoss && b.s.raging ? BOSS.rageGuard : 1);
  return { ...resolveAttack(atBoss ? from : ready(from, to), atBoss ? ready(to, from) : to, ability ?? undefined, RULES, { more, also, guard, noOpenings: field.noOpenings }, how), spot };
}

/** Why a move cannot be used here now, or null. `free` is for legendary moves, which cost points instead of energy. */
export function whyNotHere(b: Pick<Battle, "arena"> & Partial<Pick<Battle, "heroes" | "s">>, f: Fighter, ability: AbilitySpec, free = false): string | null {
  if (bannedHere(b.arena, ability.extra)) return banned(ability.extra!);
  const no = whyNot(free ? { ...f, energy: Infinity } : f, ability);
  return no ?? (isSupport(ability) ? whyNoSupport(f, ability, b.heroes ?? [f], { haven: b.s?.haven, barren: nothingHeals(b.arena) ? b.arena!.name : null }) : null);
}

const shot = (f: Fighter, before: number): FighterSnapshot => ({ characterId: f.characterId, name: f.name, hp: f.hp, maxHp: f.maxHp, energy: f.energy, maxEnergy: f.maxEnergy, hpBefore: before });

/** Runs one move on a copy, and hands back the copy with what happened. */
class Run {
  b: Battle;
  events: BossEvent[] = [];
  constructor(from: Battle) {
    this.b = copy(from);
  }
  log(encounterId: string, round: number, part: Partial<BossLog> & Pick<BossLog, "side" | "action" | "move" | "actor">): BossLog {
    return { version: 2, encounterId, nemesis: this.b.boss.name, round, points: null, hits: [], on: null, healed: 0, energySpent: 0, energyRestored: 0, work: null, guess: null, before: [], events: this.events, outcome: this.b.s.outcome, ...part };
  }
  end(winner: Side | null, how: How) {
    this.b.s.outcome ??= { winner, how };
  }

  /** One attack on one target, with everything it sets off. */
  land(from: Fighter, to: Fighter, ability: AbilitySpec | null, { wide = false, meantFor = null as string | null, /** What a bodyguard takes off it. */ less = 0, how = {} as Effort } = {}): Hit {
    const { b, events } = this;
    const { damage: full, log, spot } = hitOn(b, from, to, ability, wide, how);
    const damage = full > 0 ? Math.max(1, full - less) : 0;
    const before = to.hp;
    const { lost, shielded, shieldBy, returned } = wound(to, damage, true, how.leverage === "gambit");
    const atBoss = to === b.boss;
    const sinks = sinksIn(log);
    bringLow(to, log, atBoss ? standing(b) : [], events);
    if (!atBoss) {
      if (less > 0) (to as Hero).watch = null;
      this.credit(shieldBy, shielded);
      if (to.hp > 0) this.shaken(to as Hero, lost);
    }
    if (damage > 0) {
      if (ability && sinks && shutDownBy(to, ability.sources)) to.statuses = afflict(to.statuses, "suppressed", damage);
      const key = extraOf(ability?.extra)?.leaves;
      if (key && sinks && to.hp > 0 && !(wide && costsTurn(key))) this.leave(to, key, damage);
      if (atBoss && spot) {
        b.s.spots += 1;
        events.push({ type: "spot", name: spot.name });
        if (spot.leaves && to.hp > 0) this.leave(to, spot.leaves, damage);
      }
      if (atBoss && b.s.telegraph) {
        b.s.telegraph.taken += damage * (spot ? 2 : 1);
        if (b.s.telegraph.taken >= b.s.telegraph.needed) this.breakIt(from.name);
      }
      if (!atBoss && ability && !b.s.landed.includes(nameKey(ability.name))) b.s.landed.push(nameKey(ability.name));
    }
    if (!atBoss && to.hp === 0 && !defies(to, [b.boss], events)) this.drop(to as Hero);
    return { target: shot(to, before), attack: log, damage, spot: spot?.name ?? null, meantFor, ...(shielded > 0 && { shielded }), ...(returned > 0 && { returned }), ...(less > 0 && full > 0 && { less: full - damage }) };
  }
  /** Healing and shields count for whoever they came from. */
  credit(id: string | undefined, hp: number) {
    const from = this.b.heroes.find((h) => h.characterId === id);
    if (from) from.tally.healed = (from.tally.healed ?? 0) + hp;
  }
  /** A heavy hit ends whatever they had to concentrate on. */
  shaken(hero: Hero, lost: number) {
    const { s, heroes } = this.b;
    const open = s.haven?.focused && s.haven.who === hero.characterId && lost >= hero.maxHp * RULES.breaksFocus;
    if (open) s.haven = null;
    if (unfocus(hero, lost, heroes) || open) this.events.push({ type: "unfocused", who: hero.name });
  }
  /** Statuses and wounds at the start of somebody's turn, with the thanks going to whoever helped. */
  wake(f: Fighter) {
    const from = this.events.length;
    begin(f, this.events as TurnEvent[]);
    for (const e of this.events.slice(from)) {
      if (e.type === "regrow") this.credit(e.by, e.healed);
      if (e.type === "tick") this.credit(e.shieldBy, e.shielded ?? 0);
    }
  }
  /** A Nemesis can be stopped once in each phase, however many heroes take turns at it. */
  leave(to: Fighter, key: StatusKey, damage: number) {
    const { b, events } = this;
    const atBoss = to === b.boss;
    if (atBoss && costsTurn(key) && b.s.stopped) return void events.push({ type: "status", who: to.name, status: key, shrugged: true });
    const after = afflict(to.statuses, key, damage);
    events.push({ type: "status", who: to.name, status: key, ...(after === to.statuses && { shrugged: true }) });
    if (atBoss && costsTurn(key) && after !== to.statuses) {
      b.s.stopped = true;
      this.breakIt(null);
    }
    to.statuses = after;
  }
  breakIt(by: string | null) {
    const { s, boss } = this.b;
    if (!s.telegraph) return;
    this.events.push({ type: "broken", ability: s.telegraph.ability, by: by ?? boss.name });
    s.telegraph = null;
  }
  drop(hero: Hero) {
    Object.assign(hero, { hp: 0, state: "DOWN", statuses: [], defending: false, covering: null, watch: null });
    for (const h of this.b.heroes) {
      if (h.covering === hero.characterId) h.covering = null;
      if (h.watch?.on === hero.characterId) h.watch = null;
    }
    this.events.push({ type: "down", who: hero.name });
  }
  heal(f: Fighter, amount: number) {
    return nothingHeals(this.b.arena) ? 0 : give(f, Math.max(0, amount)).healed;
  }

  // ---- What follows from it

  /** Looks at every way this can end, and then at whether the next phase begins. */
  settle() {
    const { b } = this;
    const { s, boss, file } = b;
    if (s.outcome) return;
    if (boss.hp === 0) return this.end("HEROES", "beaten");
    if (wayOf(b, "goals") && s.need.length > 0 && s.need.every((n, i) => s.done[i] >= n)) return this.end("HEROES", "goals");
    if (wayOf(b, "spot") && s.spots >= s.spotsNeed) return this.end("HEROES", "spot");
    if (standing(b).length === 0 && b.arriving.length === 0) return this.end("NEMESIS", b.heroes.some((h) => h.state === "DOWN") ? "downed" : "abandoned");
    for (let next = file.phases[s.phase + 1]; next?.when; next = file.phases[s.phase + 1]) {
      const w = next.when;
      const now = w.on === "hp" ? boss.hp * 100 <= w.at * boss.maxHp : w.on === "round" ? s.round >= w.at : w.on === "goals" ? s.need.filter((n, i) => s.done[i] >= n).length >= w.at : s.landed.includes(nameKey(w.ability));
      if (!now) break;
      this.enter(s.phase + 1);
    }
  }
  /** A new phase: they shake everything off, catch their breath, and may move some of their points around. */
  enter(phase: number) {
    const { b, events } = this;
    b.s.phase = phase;
    b.s.stopped = false;
    b.boss.statuses = [];
    b.boss.stats = statsIn(b.sheet, b.file, phase);
    b.boss.energy = Math.min(b.boss.maxEnergy, b.boss.energy + Math.ceil(b.boss.maxEnergy * BOSS.secondWind));
    events.push({ type: "phase", name: b.file.phases[phase].name, words: b.file.phases[phase].words });
  }

  /** The other side's turn, or a new round once both have had theirs. */
  pass() {
    const { b } = this;
    if (b.s.outcome) return;
    if (b.s.side !== b.s.first) this.endRound();
    if (b.s.outcome) return;
    b.s.side = other(b.s.side);
    this.events.push({ type: "side", side: b.s.side, round: b.s.round });
    this.startSide();
  }
  startSide() {
    const { b, events } = this;
    const { s, boss } = b;
    if (s.side === "NEMESIS") {
      this.wake(boss);
      this.settle();
      if (s.outcome || !this.lost(boss)) return;
      this.rest();
      return this.pass();
    }
    for (const h of standing(b)) if (h.watch) h.watch = h.watch.turns > 1 ? { ...h.watch, turns: h.watch.turns - 1 } : null;
    if (s.haven) {
      const { name, who } = s.haven;
      const { healed, left } = shelter(s.haven, b.heroes);
      this.credit(who, healed.reduce((n, x) => n + x.healed, 0));
      events.push({ type: "haven", name, healed: healed.filter((x) => x.healed > 0), over: !left });
      s.haven = left;
    }
    for (const h of standing(b)) {
      this.wake(h);
      if (h.hp === 0 && !defies(h, [boss], events)) this.drop(h);
      else if (this.lost(h)) h.moved = s.round;
    }
    this.settle();
    if (!s.outcome && yetToMove(b).length === 0) this.pass();
  }
  /** Whether a status takes this turn away. */
  lost(f: Fighter) {
    const by = f.statuses.find((x) => costsTurn(x.key) && x.fresh);
    if (!by) return false;
    f.defending = false;
    f.statuses = f.statuses.map((x) => ({ ...x, fresh: undefined }));
    this.events.push({ type: "lost", who: f.name, status: by.key });
    finish(f);
    return true;
  }
  /** The end of the Nemesis's turn. Their points come back, and they wait for a hero to move. */
  rest() {
    const { b } = this;
    Object.assign(b.s, { points: pointsEach(b), used: [], open: false });
  }
  endRound() {
    const { b, events } = this;
    const { s, boss, file, arena } = b;
    const hold = wayOf(b, "holdout");
    if (hold && s.round >= hold.round && standing(b).length >= b.heroes.filter((h) => h.state !== "OUT").length * BOSS.holdShare) return this.end("HEROES", "holdout");
    if (s.round >= BOSS.lastRound) return this.end("NEMESIS", "outlasted");
    s.round += 1;
    for (const h of b.arriving) {
      const heroes = b.heroes.filter((x) => x.state !== "OUT").length + 1;
      h.moved = s.round - 1;
      b.heroes.push(h);
      events.push({ type: "joined", who: h.name });
      // One more against them, so there is more of everything.
      const most = Math.round((boss.maxHp / (TIERS[file.tier].hp + (heroes - 1 - TIERS[file.tier].against) * BOSS.hpEach)) * (TIERS[file.tier].hp + (heroes - TIERS[file.tier].against) * BOSS.hpEach));
      if (most > boss.maxHp) {
        boss.hp = Math.ceil((boss.hp / boss.maxHp) * most);
        boss.maxHp = most;
      }
      s.need = s.need.map((n, i) => (s.done[i] >= n ? n : n + file.goals[i].size));
      s.spotsNeed += wayOf(b, "spot")?.hits ?? 0;
    }
    b.arriving = [];
    if (!s.raging && file.rage !== null && s.round >= file.rage) {
      s.raging = true;
      s.points += BOSS.ragePoints;
      events.push({ type: "rage" });
    }
    const all = [boss, ...standing(b)];
    for (const e of arena?.effects ?? []) {
      if (e.kind === "status" && s.round % e.every === 0) {
        for (const f of all) f.statuses = afflict(f.statuses, e.status, 0);
        events.push({ type: "arena", text: `${arena!.name}: everybody is ${e.status}.` });
      }
      if (e.kind === "tick" && s.round >= e.from) {
        // It wears people down. It never decides who wins.
        for (const f of all) f.hp = Math.max(1, f.hp - Math.ceil((f.maxHp * e.share) / 100));
        events.push({ type: "arena", text: `${arena!.name}: everybody loses ${e.share}% of their full HP.` });
      }
      if (e.kind === "mend") {
        for (const f of all) this.heal(f, (f.maxHp * e.share) / 100);
        events.push({ type: "arena", text: `${arena!.name}: everybody gets ${e.share}% of their full HP back.` });
      }
    }
    const riddle = wayOf(b, "riddle");
    if (riddle && Array.isArray(riddle.clues)) {
      const clues = riddle.clues.filter(Boolean);
      const before = cluesBy(s.round - 1, clues.length);
      if (cluesBy(s.round, clues.length) > before) events.push({ type: "clue", text: clues[before] });
    }
    this.settle();
  }
}
/** How many clues are out by this round. */
export const cluesBy = (round: number, clues: number) => Math.min(clues, Math.max(0, Math.floor((round - 1) / BOSS.clueEvery)));

/** A fresh fight. `boss` has the HP of a duel, and gets the rest here. */
export function startBattle(file: FightFile, arena: Arena | null, boss: Fighter, heroes: Fighter[]): { battle: Battle; events: BossEvent[] } {
  const tier = TIERS[file.tier];
  const hp = Math.round(boss.maxHp * (tier.hp + (heroes.length - tier.against) * BOSS.hpEach));
  const fastest = Math.max(...heroes.map((h) => liveSpeed(h)));
  const first: Side = liveSpeed(boss) > fastest ? "NEMESIS" : "HEROES";
  const spots = file.ways.find((w) => w.how === "spot");
  const run = new Run({
    file,
    arena,
    sheet: boss.stats,
    boss: { ...boss, hp, maxHp: hp, stats: statsIn(boss.stats, file, 0) },
    heroes: heroes.map(asHero),
    arriving: [],
    s: { round: 1, side: first, first, phase: 0, points: tier.points, used: [], open: false, stopped: false, telegraph: null, done: file.goals.map(() => 0), need: file.goals.map((g) => g.size * heroes.length), spots: 0, spotsNeed: spots?.how === "spot" ? spots.hits * heroes.length : 0, landed: [], misses: 0, raging: false, outcome: null },
  });
  run.events.push({ type: "side", side: first, round: 1 });
  return { battle: run.b, events: run.events };
}
export const FRESH = { state: "IN", moved: 0, missed: 0, helped: false, covering: null, tally: NO_TALLY } as const satisfies Omit<Hero, keyof Fighter>;
export const asHero = (f: Fighter): Hero => ({ ...f, ...FRESH, tally: { ...NO_TALLY } });

type Done = { battle: Battle; log: BossLog };
const over = (b: Battle) => {
  if (b.s.outcome) throw new IllegalMove("That fight is over.");
};

/** A hero's move. Anybody who has not moved this round may go. */
export function heroMove(encounterId: string, from: Battle, heroId: string, action: HeroAction, how: Effort = {}): Done {
  over(from);
  const run = new Run(from);
  const { b } = run;
  const { s, boss } = b;
  const hero = b.heroes.find((h) => h.characterId === heroId);
  if (!hero || hero.state === "OUT") throw new IllegalMove("That character is not in this fight.");
  const [round, before] = [s.round, hero.hp];
  const part: Partial<BossLog> = {};
  let move = "Strike";

  if (action.type === "leave") {
    const wasTurn = s.side === "HEROES";
    Object.assign(hero, { state: "OUT", covering: null, watch: null, defending: false, statuses: [] });
    run.events.push({ type: "left", who: hero.name });
    run.settle();
    if (!s.outcome && wasTurn && yetToMove(b).length === 0) run.pass();
    return { battle: b, log: run.log(encounterId, round, { side: "HEROES", action: "leave", move: "Leave", actor: shot(hero, before), outcome: s.outcome }) };
  }
  if (hero.state === "DOWN") throw new IllegalMove(`${hero.name} is down. Somebody has to help them up.`);
  if (s.side !== "HEROES") throw new IllegalMove(`It is ${boss.name}'s turn.`);
  if (hero.moved >= s.round) throw new IllegalMove(`${hero.name} has already moved this round.`);
  const ally = (id: string | null | undefined) => b.heroes.find((h) => h.characterId === id && h !== hero);

  hero.defending = false;
  hero.covering = null;
  let used: AbilitySpec | null = null;
  let helping: { ability: Moving; on: Hero[] } | null = null;
  // What they add to it is checked before anything else, and paid for.
  const meant = action.type === "ability" ? hero.abilities.find((a) => a.id === action.abilityId && isMove(a)) : undefined;
  const attacks = action.type === "strike" || Boolean(meant && !isSupport(meant));
  const wrong = whyNotHow(hero, [boss], how, { attack: attacks, target: attacks ? ready(boss, hero) : null });
  if (wrong) throw new IllegalMove(`${wrong}.`);
  const weighed = weigh(hero, how);
  const spent = use(hero, how, run.events);
  if (spent) part.spent = spent;
  const attack = () => {
    const hit = run.land(hero, boss, used, { how: weighed });
    unprepare(hero);
    hero.tally.damage += hit.target.hpBefore - hit.target.hp;
    if (hit.spot) hero.tally.spots += 1;
    part.hits = [hit];
    return hit;
  };
  switch (action.type) {
    case "strike":
      attack();
      break;
    case "ability": {
      const ability = hero.abilities.find((a) => a.id === action.abilityId && isMove(a));
      if (!ability) throw new IllegalMove(`${hero.name} does not have that ability.`);
      const problem = whyNotHere(b, hero, ability);
      if (problem) throw new IllegalMove(`${hero.name} cannot use ${ability.name} now. ${problem}.`);
      [used, move] = [ability, ability.name];
      part.energySpent = energyCost(ability, hero.weaknesses);
      hero.energy -= part.energySpent;
      if (isSupport(ability)) {
        helping = { ability, on: chosen(hero, ability, b.heroes, action.on ?? []) };
        break;
      }
      const { damage } = attack();
      if (ability.extra === "draining") part.healed = run.heal(hero, damage * RULES.drainHeals);
      break;
    }
    case "defend":
      move = "Defend";
      hero.defending = true;
      part.energyRestored = defendRestores(hero);
      hero.energy += part.energyRestored;
      break;
    case "prepare": {
      const no = whyNoPlan(hero, [boss]);
      if (no) throw new IllegalMove(`${hero.name} cannot prepare now. ${no}.`);
      move = "Prepare";
      prepare(hero);
      break;
    }
    case "item": {
      const on = action.on && action.on !== heroId ? ally(action.on) : hero;
      if (!on || on.state !== "IN") throw new IllegalMove("Choose somebody who is still standing.");
      if (nothingHeals(b.arena)) throw new IllegalMove(`Nothing heals in ${b.arena!.name}.`);
      if (on.hp >= on.maxHp) throw new IllegalMove(`${on.name} is already at full HP.`);
      if (has(on.statuses, "cursed")) throw new IllegalMove(`${on.name} is cursed, so nothing heals them now.`);
      move = action.name;
      const was = on.hp;
      part.healed = run.heal(on, action.heal);
      part.on = shot(on, was);
      break;
    }
    case "work": {
      const goal = b.file.goals[action.goal];
      if (!goal) throw new IllegalMove("There is no such objective.");
      if (s.done[action.goal] >= s.need[action.goal]) throw new IllegalMove(`"${goal.name}" is done already.`);
      move = goal.name;
      const steps = Math.min(stepsFor(hero, goal.attribute), s.need[action.goal] - s.done[action.goal]);
      s.done[action.goal] += steps;
      hero.tally.work += steps;
      part.work = { goal: goal.name, steps, done: s.done[action.goal], need: s.need[action.goal] };
      if (s.done[action.goal] >= s.need[action.goal]) {
        run.events.push({ type: "goal", name: goal.name });
        run.leave(boss, "exposed", 0);
        lower(boss, SCALE.low, goal.name, standing(b), run.events);
      }
      break;
    }
    case "cover": {
      const on = ally(action.on);
      if (!on || on.state !== "IN") throw new IllegalMove("Choose somebody else who is still standing.");
      if (on.covering === heroId) throw new IllegalMove(`${on.name} is covering you already.`);
      if (b.heroes.some((h) => h.covering === on.characterId)) throw new IllegalMove(`Somebody is covering ${on.name} already.`);
      move = "Cover";
      hero.covering = on.characterId;
      hero.defending = true;
      part.on = shot(on, on.hp);
      break;
    }
    case "help": {
      const on = ally(action.on);
      if (!on || on.state !== "DOWN") throw new IllegalMove("Choose somebody who is down.");
      if (on.helped) throw new IllegalMove(`${on.name} has been helped up once already.`);
      move = "Help up";
      Object.assign(on, { state: "IN", helped: true, hp: Math.ceil(on.maxHp * BOSS.helpUp), moved: s.round });
      hero.tally.helped += 1;
      part.on = shot(on, 0);
      break;
    }
    case "answer": {
      const riddle = wayOf(b, "riddle");
      if (!riddle) throw new IllegalMove("There is no riddle here.");
      if (s.round < BOSS.answersFrom) throw new IllegalMove(`Answers count from round ${BOSS.answersFrom} on.`);
      move = "Answer";
      const right = isAnswer(riddle.answer, action.text);
      part.guess = { text: action.text, right };
      if (right) {
        hero.tally.solved = 1;
        run.end("HEROES", "riddle");
      }
      break;
    }
  }
  finish(hero);
  if (used) spend(hero, used);
  hero.moved = s.round;
  hero.missed = 0;
  // Once their own turn is over, so that what it leaves with them lasts as long as it says.
  if (helping) {
    const { ability, on } = helping as { ability: Moving; on: Hero[] };
    const { log, haven, watch } = castSupport({ caster: hero, a: ability, side: b.heroes, on, late: (m) => ((m as Hero).moved < s.round ? 1 : 0) });
    part.support = log;
    part.healed = log.on.reduce((n, m) => n + m.healed, 0);
    if (log.kind === "revive") {
      for (const h of on) h.moved = s.round;
      hero.tally.helped += 1;
    } else run.credit(heroId, part.healed);
    if (haven) s.haven = haven;
    if (watch) hero.watch = watch;
  }
  hero.tally.moves += 1;
  s.open = true;
  run.settle();
  const actor = shot(hero, before);
  if (!s.outcome && yetToMove(b).length === 0) run.pass();
  return { battle: b, log: run.log(encounterId, round, { side: "HEROES", action: action.type, move, actor, ...part, outcome: s.outcome }) };
}

/** Whoever a hit really lands on: the hero it was meant for, somebody covering them, or their bodyguard. Nobody steps in front of something that drains. */
export function takes(b: Pick<Battle, "heroes">, id: string, ability: AbilitySpec | null = null) {
  const meant = b.heroes.find((h) => h.characterId === id && h.state === "IN");
  if (!meant) throw new IllegalMove("Choose a hero who is still standing.");
  const cover = standing(b).find((h) => h.covering === id);
  if (cover) return { to: cover, meantFor: meant.name, less: 0 };
  const guard = ability?.extra === "draining" ? undefined : standing(b).find((h) => h.watch?.on === id);
  return guard ? { to: guard, meantFor: meant.name, less: guard.watch!.less } : { to: meant, meantFor: null, less: 0 };
}
/** The attacks they can use on their own turn in this phase. The telegraphed one has to be announced. */
export function poolOf(b: Pick<Battle, "file" | "s" | "boss">): AbilitySpec[] {
  const moves = b.file.phases[b.s.phase].moves?.map(nameKey);
  return attacksOf(b.boss.abilities).filter((a) => a.extra !== "ultimate" && !(b.file.telegraph && nameKey(a.name) === nameKey(b.file.telegraph)) && (!moves || moves.includes(nameKey(a.name))));
}
export const telegraphOf = (b: Pick<Battle, "file" | "boss">) => (b.file.telegraph ? attackNamed(b.boss.abilities, b.file.telegraph) : null);
export const legendaryOf = (b: Pick<Battle, "file" | "boss">) => b.file.legendary.flatMap((name) => attackNamed(b.boss.abilities, name) ?? []);

/** The Nemesis's own move. It ends their turn. */
export function bossMove(encounterId: string, from: Battle, action: BossAction, how: Pick<Effort, "hold"> = {}): Done {
  over(from);
  const run = new Run(from);
  const { b } = run;
  const { s, boss } = b;
  if (s.side !== "NEMESIS") throw new IllegalMove("It is the heroes' turn.");
  const [round, before] = [s.round, boss.hp];
  const part: Partial<BossLog> = {};
  let move = "Strike";
  let used: AbilitySpec | null = null;
  boss.defending = false;
  const pay = (ability: AbilitySpec) => {
    const problem = whyNotHere(b, boss, ability);
    if (problem) throw new IllegalMove(`${boss.name} cannot use ${ability.name} now. ${problem}.`);
    [used, move] = [ability, ability.name];
    part.energySpent = energyCost(ability, boss.weaknesses);
    boss.energy -= part.energySpent;
  };
  if (s.telegraph && action.type !== "release") {
    run.events.push({ type: "dropped", ability: s.telegraph.ability });
    s.telegraph = null;
  }
  switch (action.type) {
    case "strike": {
      const { to, meantFor, less } = takes(b, action.on);
      part.hits = [run.land(boss, to, null, { meantFor, less, how })];
      if (meantFor) to.tally.covered += 1;
      break;
    }
    case "ability": {
      const ability = poolOf(b).find((a) => a.id === action.abilityId);
      if (!ability) {
        const known = attacksOf(boss.abilities).find((a) => a.id === action.abilityId);
        throw new IllegalMove(known && known === telegraphOf(b) ? `${known.name} has to be telegraphed first.` : known ? `${known.name} is not in use in this phase.` : `${boss.name} does not have that ability.`);
      }
      const { to, meantFor, less } = takes(b, action.on, ability);
      pay(ability);
      const hit = run.land(boss, to, ability, { meantFor, less, how });
      if (meantFor) to.tally.covered += 1;
      part.hits = [hit];
      if (ability.extra === "draining") part.healed = run.heal(boss, hit.damage * RULES.drainHeals);
      break;
    }
    case "defend":
      move = "Defend";
      boss.defending = true;
      part.energyRestored = defendRestores(boss);
      boss.energy += part.energyRestored;
      break;
    case "telegraph": {
      const ability = telegraphOf(b);
      if (!ability) throw new IllegalMove("There is no telegraphed attack in this threat file.");
      // It has to be possible next turn, or announcing it would be a bluff they cannot help.
      const wait = whyNotHere(b, { ...boss, energy: boss.maxEnergy }, ability);
      if (wait) throw new IllegalMove(`${ability.name} cannot be telegraphed now. ${wait}.`);
      move = ability.name;
      s.telegraph = { ability: ability.name, needed: Math.ceil(boss.maxHp * BOSS.breaks), taken: 0 };
      run.events.push({ type: "telegraph", ability: ability.name, needed: s.telegraph.needed });
      break;
    }
    case "release": {
      const ability = telegraphOf(b);
      if (!s.telegraph || !ability) throw new IllegalMove("Telegraph it first. It lands on the turn after that.");
      pay(ability);
      s.telegraph = null;
      const everybody = standing(b);
      const hits: Hit[] = [];
      for (const h of everybody) {
        const cover = everybody.find((x) => x.covering === h.characterId && x.state === "IN");
        if (cover) {
          run.events.push({ type: "covered", who: h.name, by: cover.name });
          cover.tally.covered += 1;
        } else hits.push(run.land(boss, h, ability, { wide: true, how }));
      }
      part.hits = hits;
      if (ability.extra === "draining") part.healed = run.heal(boss, Math.max(0, ...hits.map((h) => h.damage)) * RULES.drainHeals);
      break;
    }
  }
  finish(boss);
  if (used) spend(boss, used);
  s.misses = 0;
  run.rest();
  run.settle();
  const actor = shot(boss, before);
  run.pass();
  return { battle: b, log: run.log(encounterId, round, { side: "NEMESIS", action: action.type, move, actor, ...part, outcome: s.outcome }) };
}

/** Why the Nemesis cannot make a legendary move at all right now, or null. */
export function whyNoAnswer(b: Pick<Battle, "s" | "boss">): string | null {
  if (!b.s.open) return "Wait until a hero has moved";
  if (b.boss.statuses.some((x) => costsTurn(x.key) && x.fresh)) return `Not while ${b.boss.name} is stopped`;
  return b.s.points <= 0 ? "No legendary points left until after your turn" : null;
}
/** A legendary move, between the heroes' moves or just before the Nemesis's own turn. It costs points instead of energy. */
export function bossAnswer(encounterId: string, from: Battle, action: BossAnswer, how: Pick<Effort, "hold"> = {}): Done {
  over(from);
  const run = new Run(from);
  const { b } = run;
  const { s, boss } = b;
  const no = whyNoAnswer(b);
  if (no) throw new IllegalMove(`${no}.`);
  const ability = action.type === "strike" ? null : (legendaryOf(b).find((a) => a.id === action.abilityId) ?? null);
  if (action.type === "ability" && !ability) throw new IllegalMove("That is not one of their legendary attacks.");
  const key = ability ? nameKey(ability.name) : "strike";
  const points = pointsFor(ability);
  if (s.used.includes(key)) throw new IllegalMove("Each legendary move works once a round.");
  if (points > s.points) throw new IllegalMove(`That takes ${points} points, and there ${s.points === 1 ? "is 1" : `are ${s.points}`} left.`);
  const problem = ability && whyNotHere(b, boss, ability, true);
  if (problem) throw new IllegalMove(`${boss.name} cannot use ${ability.name} now. ${problem}.`);
  const before = boss.hp;
  const { to, meantFor, less } = takes(b, action.on, ability);
  const hit = run.land(boss, to, ability, { meantFor, less, how });
  if (meantFor) to.tally.covered += 1;
  const healed = ability?.extra === "draining" ? run.heal(boss, hit.damage * RULES.drainHeals) : 0;
  if (ability) spend(boss, ability);
  s.points -= points;
  s.used.push(key);
  const round = s.round;
  const actor = shot(boss, before);
  run.settle();
  // Whoever was still to move may be down now.
  if (!s.outcome && s.side === "HEROES" && yetToMove(b).length === 0) run.pass();
  return { battle: b, log: run.log(encounterId, round, { side: "NEMESIS", action: action.type, move: ability?.name ?? "Strike", points, actor, hits: [hit], healed, outcome: s.outcome }) };
}

/** The Nemesis begins their next phase early, because the story asks for it. It does not take their turn. */
export function bossStep(encounterId: string, from: Battle): Done {
  over(from);
  const run = new Run(from);
  const { b } = run;
  if (b.s.side !== "NEMESIS") throw new IllegalMove("It is the heroes' turn.");
  if (!b.file.phases[b.s.phase + 1]) throw new IllegalMove("This is their last phase.");
  run.enter(b.s.phase + 1);
  return { battle: b, log: run.log(encounterId, b.s.round, { side: "NEMESIS", action: "step", move: b.file.phases[b.s.phase].name, actor: shot(b.boss, b.boss.hp) }) };
}

/** The clock has run out on whoever's turn it is. */
export function timeUp(from: Battle): { battle: Battle; events: BossEvent[] } {
  over(from);
  const run = new Run(from);
  const { b, events } = run;
  const guard = (f: Fighter) => {
    f.defending = true;
    f.energy += defendRestores(f);
    finish(f);
  };
  if (b.s.side === "NEMESIS") {
    b.s.misses += 1;
    events.push({ type: "missed", who: b.boss.name });
    if (b.s.misses >= 2) run.end(null, "silence");
    else {
      if (b.s.telegraph) events.push({ type: "dropped", ability: b.s.telegraph.ability });
      b.s.telegraph = null;
      guard(b.boss);
      run.rest();
      run.pass();
    }
    return { battle: b, events };
  }
  for (const h of yetToMove(b)) {
    h.missed += 1;
    h.moved = b.s.round;
    h.covering = null;
    if (h.missed >= 2) {
      h.state = "OUT";
      events.push({ type: "left", who: h.name, silent: true });
    } else {
      events.push({ type: "missed", who: h.name });
      guard(h);
    }
  }
  run.settle();
  if (!b.s.outcome) run.pass();
  return { battle: b, events };
}

/** Ends it from outside: the Nemesis slips away, or a moderator calls it off. */
export function stop(from: Battle, how: "retreat" | "called"): Battle {
  over(from);
  const b = copy(from);
  b.s.outcome = { winner: null, how };
  return b;
}
/** The post for something that is not a move. */
export const plainLog = (encounterId: string, b: Battle, action: "start" | "retreat" | "end", events: BossEvent[] = []): BossLog => ({ version: 2, encounterId, nemesis: b.boss.name, round: b.s.round, side: "NEMESIS", action, move: action === "retreat" ? "Retreat" : b.boss.name, points: null, actor: shot(b.boss, b.boss.hp), hits: [], on: null, healed: 0, energySpent: 0, energyRestored: 0, work: null, guess: null, before: [], events, outcome: b.s.outcome, ...(action === "start" && { against: b.heroes.map((h) => h.name) }) });

/** What everybody brought to it, as one number each. Every kind of help counts. */
export function scoreOf(b: Pick<Battle, "boss" | "s">, t: Tally): number {
  const need = b.s.need.reduce((sum, n) => sum + n, 0);
  return Math.round((100 * t.damage) / Math.max(1, b.boss.maxHp) + (need > 0 ? (60 * t.work) / need : 0) + 3 * t.spots + 4 * t.covered + 5 * t.helped + 25 * t.solved + t.moves + (150 * (t.healed ?? 0)) / Math.max(1, b.boss.maxHp));
}
export const speedOf = (f: Fighter) => effective(f.stats, "speed", f.abilities);
