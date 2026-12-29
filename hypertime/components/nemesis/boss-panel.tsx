"use client";
import { Check, Eye, EyeOff, Pause, Play, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { ATTRIBUTES } from "@/lib/attributes";
import { api, useRequest } from "@/lib/client";
import { STATUS } from "@/lib/powers";
import { yetToMove, type Hero } from "@/lib/nemesis/engine";
import { BOSS, bossHp, WAYS } from "@/lib/nemesis/file";
import { PAY } from "@/lib/nemesis/pay";
import type { BossFightView } from "@/lib/nemesis/read";
import { countOf, endWords, listOf } from "@/lib/nemesis/words";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { useCard } from "../cards/cards-context";
import { BigCard } from "../cards/post-card";
import { FormError } from "../field";
import { Picker, type Choice } from "../timeline/picker";
import { Button } from "../ui/button";
import { useViewer } from "../viewer-context";
import { ArenaNote, Best, Cover, FileView, HealthBar, notchesOf, ReadingNote, Steps, ThreatTag } from "./bits";
import { HeroComposer, NemesisComposer } from "./composer";

type Callable = { id: string; name: string; player: string };
type Props = { fight: BossFightView; locked: boolean; /** Heroes the Nemesis can call out by name. */ callable: Callable[] };

/** A small request to one of the fight's routes, after which the page is read again. */
function useFight(id: string) {
  const router = useRouter();
  const request = useRequest();
  const post = (path: string, json?: object, { method = "POST" as "POST" | "DELETE", done }: { method?: "POST" | "DELETE"; done?: string } = {}) =>
    request.run(async () => {
      try {
        await api(`/api/nemesis/fights/${id}/${path}`, { method, ...(json && { json }) });
        if (done) toast.success(done);
      } finally {
        router.refresh();
      }
    });
  return { ...request, post };
}

/** Everything about a boss fight, at the foot of its thread. */
export function BossPanel({ fight, locked, callable }: Props) {
  return (
    <section id="fight" aria-label={`Boss fight against ${fight.nemesis.name}`} className="scroll-mt-20 overflow-hidden rounded-md bg-card" data-stage={fight.stage}>
      {fight.stage === "LOBBY" ? <Lobby fight={fight} locked={locked} callable={callable} /> : fight.stage === "LIVE" ? <Live fight={fight} locked={locked} callable={callable} /> : <Over fight={fight} />}
    </section>
  );
}

/** How long is left, in the reader's own time. */
export function TimeLeft({ until, className }: { until: string; className?: string }) {
  const end = new Date(until).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.max(0, Math.round((end - now) / 60_000));
  const text = minutes === 0 ? "Time is up" : minutes < 60 ? `${minutes} min left` : minutes < 48 * 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min left` : `${Math.floor(minutes / 1440)} days left`;
  return (
    <time dateTime={until} className={cn("num", minutes < 180 && "font-bold text-crimson-ink", className)} suppressHydrationWarning>
      {text}
    </time>
  );
}

const row = "border-t px-5 py-4";
const hoursText = (h: number) => (h < 24 ? `${h} ${h === 1 ? "hour" : "hours"}` : h === 24 ? "a day" : `${h / 24} days`);

// ---- Before it begins

const WHO = { OPEN: "Anybody can join.", APPROVAL: "Whoever plays the Nemesis decides who comes in.", INVITE: "By invitation only." };

function Lobby({ fight, locked, callable }: Props) {
  const { post, pending, error } = useFight(fight.id);
  const { nemesis, me, roster, seats } = fight;
  const inside = roster.filter((r) => r.status === "IN");
  const asked = roster.filter((r) => r.status === "ASKED");
  const invited = roster.filter((r) => r.status === "INVITED");
  const missing = BOSS.heroesMin - inside.length;
  return (
    <>
      <Cover name={`Boss fight against ${nemesis.name}`} portraitUrl={nemesis.portraitUrl}>
        <div className="max-w-xl px-5 py-7 sm:px-8 sm:py-9">
          <ThreatTag tier={fight.tier} />
          <h2 className="display mt-3 text-5xl [overflow-wrap:anywhere] sm:text-6xl">{nemesis.name}</h2>
          <p className="mt-3 text-lg text-white/90">
            {missing > 0 ? `Needs ${countOf(missing, "more hero")} to begin.` : `Ready when ${fight.owner.username} is.`} Room for {seats}. {WHO[fight.join]}
          </p>
          <p className="mt-1 text-white/75">Each side has {hoursText(fight.hours)} for its turn.</p>
          {fight.baseHp !== null && (
            <p className="mt-4 text-white/90">
              <span className="num text-3xl font-extrabold">{bossHp(fight.baseHp, fight.tier, Math.max(BOSS.heroesMin, inside.length))}</span> HP against {Math.max(BOSS.heroesMin, inside.length)}, and more for every hero who comes.
            </p>
          )}
        </div>
      </Cover>

      <div className={row}>
        <h3 className="mb-3 text-xl">Who stands against them</h3>
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3">
          {inside.map((r) => (
            <li key={r.id} className="min-w-0">
              <Face id={r.characterId} portraitUrl={r.portraitUrl} name={r.name} className="w-full" />
              <Link href={`/characters/${r.characterId}`} className="mt-1.5 block truncate font-bold hover:underline">
                {r.name}
              </Link>
              <p className="truncate text-sm text-muted-foreground">{r.player}</p>
              {me.owner && !locked && (
                <Button variant="ghost" size="xs" disabled={pending} className="-ml-2 text-muted-foreground" onClick={() => post("seat", { action: "remove", seatId: r.id })}>
                  Take off the list
                </Button>
              )}
            </li>
          ))}
          {Array.from({ length: Math.max(0, seats - inside.length) }, (_, i) => (
            <li key={`free-${i}`} className="grid aspect-[4/5] place-items-center self-start rounded-sm border-2 border-dashed border-input px-2 text-center text-sm text-muted-foreground">{i < missing ? "Needed" : "Room for one"}</li>
          ))}
        </ul>
        {fight.forecast && <ReadingNote value={fight.forecast} className="mt-5" />}
      </div>

      {me.owner && !locked && (asked.length > 0 || invited.length > 0) && (
        <div className={cn(row, "space-y-3")}>
          {asked.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Portrait src={r.portraitUrl} name={r.name} className="w-10" sizes="40px" />
              <p className="min-w-0 flex-1 basis-40">
                <Link href={`/characters/${r.characterId}`} className="font-bold hover:underline">
                  {r.name}
                </Link>{" "}
                wants in, played by {r.player}.
              </p>
              <Button size="sm" disabled={pending} onClick={() => post("seat", { action: "accept", seatId: r.id })}>
                <Check /> Let them in
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => post("seat", { action: "remove", seatId: r.id })}>
                Turn them away
              </Button>
            </div>
          ))}
          {invited.length > 0 && <Invited invited={invited} pending={pending} onTake={(seatId) => post("seat", { action: "remove", seatId })} />}
        </div>
      )}

      {!locked && <Join fight={fight} post={post} pending={pending} />}
      {error && (
        <div className="px-5 pb-4">
          <FormError>{error}</FormError>
        </div>
      )}
      {me.owner && !locked && (
        <div className={cn(row, "flex flex-wrap items-end justify-between gap-4")}>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="destructive" size="lg" disabled={pending || missing > 0} onClick={() => post("start", undefined, { done: "The fight has begun" })}>
              Begin the fight
            </Button>
            <CallOff onYes={() => post("end")} pending={pending} />
          </div>
          <CallOut roster={roster} callable={callable} pending={pending} onCall={(characterId) => post("seat", { action: "invite", characterId }, { done: "They have been called out" })} />
        </div>
      )}
      <div className={cn(row, "py-6")}>
        <h3 className="mb-4 text-2xl">What you are up against</h3>
        <FileView file={fight.file} arena={fight.arena} />
      </div>
      <Foot fight={fight} post={post} pending={pending} />
    </>
  );
}

const Invited = ({ invited, pending, onTake }: { invited: BossFightView["roster"]; pending: boolean; onTake: (seatId: string) => void }) => (
  <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-muted-foreground">
    Called out, no answer yet:
    {invited.map((r) => (
      <span key={r.id} className="inline-flex items-center gap-1 font-semibold text-foreground">
        {r.name}
        <Button variant="ghost" size="icon-xs" disabled={pending} aria-label={`Take back the invitation for ${r.name}`} onClick={() => onTake(r.id)}>
          <X />
        </Button>
      </span>
    ))}
  </p>
);

function CallOut({ roster, callable, pending, onCall }: { roster: BossFightView["roster"]; callable: Callable[]; pending: boolean; onCall: (characterId: string) => Promise<unknown> }) {
  const [who, setWho] = useState<string[]>([]);
  const taken = new Set(roster.filter((r) => r.status !== "OUT").map((r) => r.userId));
  const choices: Choice[] = callable.filter((c) => !roster.some((r) => r.characterId === c.id && taken.has(r.userId))).map((c) => ({ value: c.id, label: c.name, note: `Played by ${c.player}` }));
  if (choices.length === 0) return null;
  return (
    <div className="flex w-full max-w-md gap-2 sm:w-auto sm:min-w-80">
      <div className="min-w-0 flex-1">
        <Picker label="Call a hero out" placeholder="Call a hero out" value={who} choices={choices} onChange={setWho} />
      </div>
      <Button variant="outline" disabled={pending || who.length === 0} onClick={() => void onCall(who[0]).then(() => setWho([]))}>
        <UserPlus /> Invite
      </Button>
    </div>
  );
}

function CallOff({ onYes, pending }: { onYes: () => void; pending: boolean }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <span className="flex flex-wrap items-center gap-2">
      <Button variant="outline" disabled={pending} onClick={onYes}>
        Yes, call it off
      </Button>
      <Button variant="ghost" onClick={() => setAsking(false)}>
        Keep it open
      </Button>
    </span>
  ) : (
    <Button variant="ghost" onClick={() => setAsking(true)}>
      Call it off
    </Button>
  );
}

/** Coming in: choosing who, saying yes to an invitation, or giving the place up again. */
function Join({ fight, post, pending, late }: { fight: BossFightView; post: ReturnType<typeof useFight>["post"]; pending: boolean; late?: boolean }) {
  const viewer = useViewer();
  const { me, nemesis } = fight;
  const invited = me.seat?.status === "INVITED" ? me.seat : null;
  const [who, setWho] = useState(invited?.characterId ?? me.bring[0]?.id ?? "");
  if (me.owner) return null;
  if (!viewer)
    return late ? null : (
      <div className={cn(row, "flex flex-wrap items-center justify-between gap-4")}>
        <p className="text-lg font-semibold">Somebody has to stop them.</p>
        <Button asChild variant="gold">
          <Link href={`/login?next=${encodeURIComponent(`/threads/${fight.threadId}#fight`)}`}>Sign in to join</Link>
        </Button>
      </div>
    );
  if (me.seat && !invited)
    return late ? null : (
      <div className={cn(row, "flex flex-wrap items-center justify-between gap-4")}>
        <p className="min-w-0 flex-1 basis-60">
          {me.seat.status === "ASKED" ? (
            <>
              <span className="font-bold">{me.seat.name}</span> is waiting for an answer from {fight.owner.username}.
            </>
          ) : (
            <>
              <span className="font-bold">{me.seat.name}</span> is in. You will be told when it begins.
            </>
          )}
        </p>
        <Button variant="outline" size="sm" disabled={pending} onClick={() => post("join", undefined, { method: "DELETE" })}>
          {me.seat.status === "ASKED" ? "Never mind" : "Give up my place"}
        </Button>
      </div>
    );
  if (me.bring.length === 0) return null;
  const mine = invited ? me.bring.filter((c) => c.id === invited.characterId) : me.bring;
  return (
    <div className={cn(row, "bg-gold/10")} data-testid="join-fight">
      <h3 className="text-2xl">{invited ? `${nemesis.name} is calling ${invited.name} out` : late ? "There is still room" : "Stand against them"}</h3>
      <p className="mt-0.5 text-muted-foreground">
        {late ? "You come in with the next round." : fight.join === "APPROVAL" && !invited ? `${fight.owner.username} is asked first.` : "You are in at once, and can still leave until it begins."} Everybody brings one character.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {mine.length > 1 &&
          mine.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-md border border-input bg-card py-1.5 pr-4 pl-1.5 font-semibold transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
              <input type="radio" name="bring" className="sr-only" checked={who === c.id} onChange={() => setWho(c.id)} />
              <Portrait src={c.portraitUrl} name={c.name} className="w-8" sizes="32px" />
              {c.name}
            </label>
          ))}
        <Button variant="destructive" size="lg" disabled={pending || !who} onClick={() => post("join", { characterId: who }, { done: fight.join === "APPROVAL" && !invited ? "They have been asked" : "You are in" })}>
          {fight.join === "APPROVAL" && !invited ? "Ask to join" : `Join the fight${mine.length === 1 ? ` as ${mine[0].name}` : ""}`}
        </Button>
        {invited && (
          <Button variant="outline" size="lg" disabled={pending} onClick={() => post("join", undefined, { method: "DELETE" })}>
            Not this time
          </Button>
        )}
      </div>
    </div>
  );
}

function Foot({ fight, post, pending }: { fight: BossFightView; post: ReturnType<typeof useFight>["post"]; pending: boolean }) {
  const viewer = useViewer();
  const { me } = fight;
  const audience = viewer && !me.owner && me.seat?.status !== "IN";
  const [ending, setEnding] = useState(false);
  const staff = me.mod && !(fight.stage === "LOBBY" && me.owner);
  if (!audience && !staff && fight.watchers === 0) return null;
  return (
    <div className={cn(row, "flex flex-wrap items-center gap-x-5 gap-y-2 text-muted-foreground")}>
      {audience && (
        <Button variant="outline" size="sm" disabled={pending} aria-pressed={fight.watching} onClick={() => post("watch", { on: !fight.watching }, { done: fight.watching ? undefined : "You will be told how it goes" })}>
          {fight.watching ? <EyeOff /> : <Eye />} {fight.watching ? "Stop watching" : "Watch this fight"}
        </Button>
      )}
      {fight.watchers > 0 && (
        <span>
          <span className="num font-bold text-foreground">{fight.watchers}</span> {fight.watchers === 1 ? "person is" : "people are"} watching
        </span>
      )}
      {staff &&
        (ending ? (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant="destructive" size="sm" disabled={pending} onClick={() => post("end")}>
              End it, with no winner
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEnding(false)}>
              Leave it
            </Button>
          </span>
        ) : (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setEnding(true)}>
            End this fight (staff)
          </Button>
        ))}
    </div>
  );
}

// ---- While it lasts

/** Their portrait. Pressing it opens the whole card. */
function Face({ id, portraitUrl, name, className, sizes = "200px" }: { id: string; portraitUrl: string | null; name: string; className?: string; sizes?: string }) {
  const { view, live } = useCard(id);
  const picture = <Portrait src={portraitUrl} name={name} className="w-full" sizes={sizes} />;
  return <span className={cn("block shrink-0 [&>button]:block [&>button]:w-full", className)}>{view ? <BigCard view={view} live={live}>{picture}</BigCard> : picture}</span>;
}

const Chip = ({ children, tone }: { children: ReactNode; tone?: "good" | "bad" | "gold" }) => (
  <span className={cn("inline-flex h-5.5 items-center rounded-sm px-1.5 text-xs font-bold whitespace-nowrap", tone === "good" ? "bg-good/30 text-foreground" : tone === "bad" ? "bg-crimson text-white" : tone === "gold" ? "bg-[#ffc629] text-[#0b1437]" : "bg-foreground/15")}>{children}</span>
);
const Statuses = ({ of }: { of: Pick<Hero, "statuses" | "defending"> }) => (
  <>
    {of.defending && <Chip>Guarding</Chip>}
    {of.statuses.map((s) => (
      <Chip key={s.key} tone="bad">
        {STATUS[s.key].label}
        {(s.stacks ?? 1) > 1 && ` × ${s.stacks}`}
      </Chip>
    ))}
  </>
);

function HeroTile({ hero, face, player, round, turn, all }: { hero: Hero; face: string | null; player: string; round: number; turn: boolean; all: Hero[] }) {
  const covering = all.find((h) => h.characterId === hero.covering)?.name;
  const cover = all.find((h) => h.state === "IN" && h.covering === hero.characterId)?.name;
  const next = turn && hero.state === "IN" && hero.moved < round;
  return (
    <li className={cn("flex min-w-0 gap-3 rounded-md bg-well p-3", next && "outline-3 -outline-offset-3 outline-gold", hero.state === "OUT" && "opacity-55")} data-state={hero.state} data-testid="hero-tile">
      <Face id={hero.characterId} portraitUrl={face} name={hero.name} className={cn("w-16", hero.state !== "IN" && "grayscale")} sizes="64px" />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-2">
          <Link href={`/characters/${hero.characterId}`} className="truncate font-bold hover:underline">
            {hero.name}
          </Link>
          <span className="shrink-0 text-sm font-semibold text-muted-foreground">{hero.state === "OUT" ? "Left" : hero.state === "DOWN" ? "Down" : next ? "To move" : turn ? "Has moved" : ""}</span>
        </p>
        <p className="truncate text-sm text-muted-foreground">{player}</p>
        {hero.state !== "OUT" && (
          <>
            <Thin label="HP" value={hero.hp} max={hero.maxHp} className={hero.hp / hero.maxHp < 0.25 ? "bg-crimson" : "bg-good"} />
            <Thin label="Energy" value={hero.energy} max={hero.maxEnergy} className="bg-link" />
          </>
        )}
        {(hero.statuses.length > 0 || hero.defending || covering || cover) && (
          <p className="mt-1.5 flex flex-wrap gap-1">
            {covering && <Chip tone="good">Covering {covering}</Chip>}
            {cover && <Chip tone="good">Covered by {cover}</Chip>}
            <Statuses of={hero} />
          </p>
        )}
      </div>
    </li>
  );
}
const Thin = ({ label, value, max, className }: { label: string; value: number; max: number; className: string }) => (
  <div className="mt-1.5">
    <p className="flex justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="num font-bold">
        {value} / {max}
      </span>
    </p>
    <div className="mt-0.5 h-1.5 overflow-hidden bg-foreground/15">
      <div className={cn("h-full origin-left transition-transform duration-500", className)} style={{ transform: `scaleX(${value / max})` }} />
    </div>
  </div>
);

/** Every way this can end well for the heroes, with how far along they are. */
function WaysOut({ fight, clues }: { fight: BossFightView; clues: string[] }) {
  const { s, heroes } = fight.battle!;
  const { goals, ways } = fight.file;
  const standing = heroes.filter((h) => h.state === "IN").length;
  const plan = ways.some((w) => w.how === "goals");
  return (
    <div className="space-y-4">
      <h3 className="text-xl">How to stop them</h3>
      <ul className="space-y-4">
        <li>
          <p className="font-bold">Bring them down</p>
          <p className="text-muted-foreground">That always works.</p>
        </li>
        {ways.map((w) => (
          <li key={w.how}>
            <p className="font-bold">{WAYS[w.how].label}</p>
            {w.how === "holdout" && (
              <p className="text-muted-foreground">
                {s.round >= w.round ? "At the end of this round" : `At the end of round ${w.round}`}, with half of you standing. Right now {standing} of {heroes.filter((h) => h.state !== "OUT").length} are.
              </p>
            )}
            {w.how === "spot" && (
              <>
                <p className="mb-1.5 flex justify-between text-muted-foreground">
                  <span>Hits on a weak point</span>
                  <span className="num font-bold text-foreground">
                    {s.spots} / {s.spotsNeed}
                  </span>
                </p>
                <Steps done={s.spots} need={s.spotsNeed} />
              </>
            )}
            {w.how === "goals" && <p className="text-muted-foreground">Finish everything on the list below.</p>}
            {w.how === "riddle" && (
              <>
                <p className="font-(family-name:--font-prose) text-lg italic [overflow-wrap:anywhere]">{w.question}</p>
                {clues.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-muted-foreground">
                    {clues.map((c) => (
                      <li key={c}>A clue: {c}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {goals.length > 0 && (
        <div>
          <h4 className="mb-2 font-bold">{plan ? "Their plan" : "Also in reach"}</h4>
          <ul className="space-y-2.5">
            {goals.map((g, i) => {
              const done = s.done[i] >= s.need[i];
              return (
                <li key={g.name}>
                  <p className="mb-1 flex items-baseline justify-between gap-3">
                    <span className={cn("min-w-0 font-semibold [overflow-wrap:anywhere]", done && "text-good")}>
                      {done && <Check className="mr-1 inline size-4" aria-hidden />}
                      {g.name}
                    </span>
                    <span className="num shrink-0 text-sm text-muted-foreground">{done ? "Done" : `${s.done[i]} / ${s.need[i]}`}</span>
                  </p>
                  <Steps done={s.done[i]} need={s.need[i]} />
                  {!done && <p className="mt-1 text-sm text-muted-foreground">{ATTRIBUTES[g.attribute].label} makes it faster.</p>}
                </li>
              );
            })}
          </ul>
          {!plan && <p className="mt-2 text-sm text-muted-foreground">Each one leaves them exposed.</p>}
        </div>
      )}
    </div>
  );
}

function Live({ fight, locked, callable }: Props) {
  const { post, pending, error } = useFight(fight.id);
  const { nemesis, me, file, roster } = fight;
  const battle = fight.battle;
  if (!battle || !nemesis.id) return null;
  const { s, boss, heroes, arriving } = battle;
  const phase = file.phases[s.phase];
  const waiting = yetToMove(battle);
  const seat = (id: string) => roster.find((r) => r.characterId === id);
  const faces = heroes.map((h) => ({ characterId: h.characterId, name: h.name, portraitUrl: seat(h.characterId)?.portraitUrl ?? null }));
  const common = { fightId: fight.id, encounterId: fight.encounterId, battle, faces };
  const mine = me.seat?.status === "IN" ? me.seat.characterId : null;
  const spots = file.weakPoints.filter((w) => w.phase <= s.phase + 1);
  const canMove = !locked && !fight.pausedAt;
  const asked = roster.filter((r) => r.status === "ASKED");
  return (
    <>
      <Cover name={`Boss fight against ${nemesis.name}`} portraitUrl={nemesis.portraitUrl} raging={s.raging} art="40%" className="nm-foot">
        <div className="px-5 pt-6 pb-5 sm:px-8 sm:pt-7">
          <div className="flex flex-wrap items-center gap-2">
            <ThreatTag tier={fight.tier} />
            {s.raging && <Chip tone="bad">Breaking point</Chip>}
            {fight.pausedAt && <Chip>Paused</Chip>}
          </div>
          <h2 className="display mt-2.5 max-w-[14ch] text-5xl [overflow-wrap:anywhere] sm:text-6xl">
            <Link href={`/characters/${nemesis.id}`} className="hover:underline">
              {nemesis.name}
            </Link>
          </h2>
          <p className="mt-2 text-lg">
            Round <span className="num font-bold">{s.round}</span>. {file.phases.length > 1 && `Phase ${s.phase + 1} of ${file.phases.length}: ${phase.name}.`}
          </p>
          <div className="mt-5">
            <p className="mb-1 flex items-baseline justify-between gap-4">
              <span className="num text-2xl font-extrabold">
                {boss.hp} <span className="text-base font-semibold text-white/75">/ {boss.maxHp} HP</span>
              </span>
              <span className="num text-sm text-white/85">
                {boss.energy} / {boss.maxEnergy} energy
              </span>
            </p>
            <HealthBar hp={boss.hp} maxHp={boss.maxHp} notches={notchesOf(file, s.phase)} label={`HP of ${nemesis.name}`} />
          </div>
          <p className="mt-3 flex min-h-5.5 flex-wrap items-center gap-1.5">
            <Statuses of={boss} />
            {file.legendary.length > 0 && <Chip tone="gold">{s.points === 1 ? "1 legendary point" : `${s.points} legendary points`}</Chip>}
            {spots.map((w) => (
              <Chip key={w.name}>Weak point: {w.name}</Chip>
            ))}
          </p>
        </div>
      </Cover>
      {s.telegraph && (
        <div className="dark bg-[#12060d] text-white" role="status" data-testid="telegraph">
          <div className="nm-hazard" />
          <div className="px-5 py-3.5 sm:px-8">
            <p className="display text-2xl text-[#ffc629] [overflow-wrap:anywhere] sm:text-3xl">{s.telegraph.ability} is coming</p>
            <p className="mt-1 mb-2 text-white/85">
              It hits everybody on their next turn. <strong className="num">{Math.max(0, s.telegraph.needed - s.telegraph.taken)}</strong> more damage breaks it. A hit on a weak point counts twice, and so does stopping them for a turn, at once.
            </p>
            <div className="h-2 max-w-md overflow-hidden bg-white/20">
              <div className="h-full bg-[#ffc629] transition-[width] duration-500" style={{ width: `${Math.min(100, (s.telegraph.taken / s.telegraph.needed) * 100)}%` }} />
            </div>
          </div>
          <div className="nm-hazard" />
        </div>
      )}

      <div className={cn(row, "flex flex-wrap items-center justify-between gap-x-6 gap-y-1")}>
        <p className="text-lg font-bold">
          {fight.pausedAt ? "The fight is paused" : s.side === "NEMESIS" ? `${nemesis.name}’s turn` : waiting.length > 0 ? `Still to move: ${listOf(waiting.map((h) => h.name))}` : "The heroes’ turn"}
        </p>
        <p className="text-muted-foreground">
          {fight.pausedAt ? "It goes on by itself after a week at most." : fight.deadline && <TimeLeft until={fight.deadline} />}
          {!fight.pausedAt && (s.side === "NEMESIS" ? ", or they only guard" : ", or whoever is missing only guards")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-x-8 gap-y-6 border-t p-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <h3 className="mb-3 text-xl">Heroes</h3>
          <ul className="grid grid-cols-1 gap-2">
            {heroes.map((h) => (
              <HeroTile key={h.characterId} hero={h} face={seat(h.characterId)?.portraitUrl ?? null} player={seat(h.characterId)?.player ?? ""} round={s.round} turn={s.side === "HEROES"} all={heroes} />
            ))}
          </ul>
          {arriving.length > 0 && <p className="mt-2 text-muted-foreground">On the way for the next round: {listOf(arriving.map((h) => h.name))}.</p>}
        </div>
        <div className="space-y-6">
          <WaysOut fight={fight} clues={fight.clues} />
          {fight.arena && <ArenaNote arena={fight.arena} className="border-t pt-4" />}
        </div>
      </div>

      {error && (
        <div className="px-5 pb-4">
          <FormError>{error}</FormError>
        </div>
      )}
      {locked && <p className={cn(row, "text-muted-foreground")}>The thread is locked, so the fight waits, and so does the clock.</p>}
      {canMove && mine && <HeroComposer key={`${s.round}:${s.side}:${mine}`} {...common} characterId={mine} packs={me.packs} />}
      {canMove && me.owner && <NemesisComposer key={`${s.round}:${s.side}:${s.points}:${s.open}`} {...common} nemesisId={nemesis.id} />}
      {!locked && <Join fight={fight} post={post} pending={pending} late />}
      {me.owner && !locked && asked.length > 0 && (
        <div className={cn(row, "space-y-3")}>
          {asked.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="min-w-0 flex-1 basis-40">
                <span className="font-bold">{r.name}</span> wants to come in, played by {r.player}.
              </p>
              <Button size="sm" disabled={pending} onClick={() => post("seat", { action: "accept", seatId: r.id })}>
                Let them in
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => post("seat", { action: "remove", seatId: r.id })}>
                Turn them away
              </Button>
            </div>
          ))}
        </div>
      )}
      {(me.owner || me.mod) && !locked && (
        <div className={cn(row, "flex flex-wrap items-center gap-x-4 gap-y-3")}>
          {fight.pausedAt ? (
            <Button variant="outline" size="sm" disabled={pending} onClick={() => post("pause", { on: false })}>
              <Play /> Go on
            </Button>
          ) : (
            (fight.pausesLeft > 0 || me.mod) && (
              <Button variant="outline" size="sm" disabled={pending} onClick={() => post("pause", { on: true })}>
                <Pause /> Pause the fight
              </Button>
            )
          )}
          {!fight.pausedAt && me.owner && <span className="text-sm text-muted-foreground">{fight.pausesLeft === 0 ? "No pauses left." : `Up to a week, ${fight.pausesLeft === 1 ? "once" : "twice"} more.`}</span>}
          {me.owner && fight.open && (
            <div className="ml-auto max-sm:ml-0 max-sm:w-full">
              <CallOut roster={roster} callable={callable} pending={pending} onCall={(characterId) => post("seat", { action: "invite", characterId }, { done: "They have been called out" })} />
            </div>
          )}
        </div>
      )}
      <details className={cn(row, "group")}>
        <summary className="cursor-pointer font-semibold hover:underline">Read the whole threat file</summary>
        <FileView file={file} arena={fight.arena} className="mt-5 pb-2" />
      </details>
      <Foot fight={fight} post={post} pending={pending} />
    </>
  );
}

// ---- Afterwards

function Over({ fight }: { fight: BossFightView }) {
  const { nemesis, me, file, roster } = fight;
  const words = endWords(fight.outcome!, fight.how, nemesis.name);
  const there = roster.filter((r) => r.status === "IN" || r.score > 0 || r.coins > 0).sort((a, b) => Number(b.mvp) - Number(a.mvp) || b.score - a.score);
  const again = me.owner && nemesis.id;
  return (
    <>
      <Cover name={words.title} portraitUrl={nemesis.portraitUrl} className="nm-rays">
        <div className="max-w-xl px-5 py-7 sm:px-8 sm:py-9">
          <ThreatTag tier={fight.tier} />
          <h2 className="display mt-3 text-4xl [overflow-wrap:anywhere] sm:text-6xl">{words.title}</h2>
          <p className="mt-3 text-lg text-white/90">
            {words.line}
            {fight.rounds > 0 && ` It took ${fight.rounds} ${fight.rounds === 1 ? "round" : "rounds"}.`}
          </p>
          {fight.outcome === "HEROES" && file.defeat && <p className="mt-4 border-l-4 border-crimson pl-4 font-(family-name:--font-prose) text-lg leading-relaxed whitespace-pre-line italic [overflow-wrap:anywhere]">{file.defeat}</p>}
        </div>
      </Cover>
      {there.length > 0 && (
        <ul className="divide-y">
          {there.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
              <Portrait src={r.portraitUrl} name={r.name} className="w-10" sizes="40px" />
              <p className="min-w-0 flex-1 basis-40">
                <Link href={`/characters/${r.characterId}`} className="font-bold hover:underline">
                  {r.name}
                </Link>
                <span className="block text-sm text-muted-foreground">
                  {r.player}
                  {r.status === "OUT" && ", left before the end"}
                </span>
              </p>
              {r.mvp && <Best />}
              {r.coins > 0 && <span className="num font-extrabold">+{r.coins} coins</span>}
            </li>
          ))}
        </ul>
      )}
      <div className={cn(row, "flex flex-wrap items-center gap-x-6 gap-y-3")}>
        {fight.ownerCoins > 0 && (
          <p>
            {nemesis.name} earned {fight.owner.username} <span className="num font-extrabold">{fight.ownerCoins} coins</span>.
          </p>
        )}
        {(fight.outcome === "HEROES" || fight.outcome === "NEMESIS") && there.some((r) => r.coins === 0) && fight.outcome === "HEROES" && <p className="text-sm text-muted-foreground">The same two players are paid for the same match-up once in {PAY.days} days.</p>}
        {fight.eventId && (
          <Link href={`/timeline#event-${fight.eventId}`} className="inline-link font-semibold">
            See it on the Time Stream
          </Link>
        )}
        <Link href="/nemesis" className="inline-link font-semibold">
          Every boss fight
        </Link>
        {again && (
          <Button asChild variant="outline" className="ml-auto">
            <Link href="/nemesis/fights/new">Open another</Link>
          </Button>
        )}
      </div>
    </>
  );
}
