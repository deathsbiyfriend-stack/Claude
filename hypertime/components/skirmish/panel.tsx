"use client";
import { Check, Pause, Play, RotateCcw, Settings2, Star, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import { listOf } from "@/lib/nemesis/words";
import { left, sideOf, SIDES, stuck, upNow, type Corner, type SideKey } from "@/lib/skirmish/engine";
import type { Askable, SkirmishView } from "@/lib/skirmish/read";
import { SKIRMISH, winPay } from "@/lib/skirmish/rules";
import { clockWords, endWords, payLine, PAY_RULE, versus } from "@/lib/skirmish/words";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { mismatch } from "@/lib/scale/match";
import { Chip, Face, HavenSign, TimeLeft, Vital } from "../combat/parts";
import { ShiftTool, SizeChips } from "../scale/shift-tool";
import { SizeNote } from "../scale/size-note";
import { option } from "../combat/move-picker";
import { FormError } from "../field";
import { Picker } from "../timeline/picker";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { useViewer } from "../viewer-context";
import { SkirmishTag, Versus, type SideView } from "./bits";
import { SkirmishComposer } from "./composer";
import { SettingsFields, type Settings } from "./settings";

type Props = { fight: SkirmishView; locked: boolean; /** People who can be asked to come, for whoever opened it. */ askable: Askable[] };
const row = "border-t px-5 py-4";
const orOf = (names: string[]) => new Intl.ListFormat("en-GB", { type: "disjunction" }).format(names);

/** A small request to one of the fight's routes, after which the page is read again. */
function useFight(id: string) {
  const router = useRouter();
  const request = useRequest();
  const post = (path: string, json?: object, { method = "POST" as "POST" | "PATCH" | "DELETE", done }: { method?: "POST" | "PATCH" | "DELETE"; done?: string } = {}) =>
    request.run(async () => {
      try {
        await api(`/api/skirmishes/${id}${path && `/${path}`}`, { method, ...(json && { json }) });
        if (done) toast.success(done);
        return true;
      } finally {
        router.refresh();
      }
    });
  return { ...request, post };
}
type Post = ReturnType<typeof useFight>["post"];

/** Everything about a skirmish, at the foot of its thread. */
export function SkirmishPanel({ fight, locked, askable }: Props) {
  return (
    <section id="fight" aria-label={`Skirmish, ${versus(fight.names)}`} className="scroll-mt-20 overflow-hidden rounded-md bg-card" data-stage={fight.stage}>
      {!fight.outcome && <h2 className="sr-only">{versus(fight.names)}</h2>}
      {fight.stage === "LOBBY" ? <Lobby fight={fight} locked={locked} askable={askable} /> : fight.stage === "LIVE" ? <Live fight={fight} locked={locked} /> : <Over fight={fight} locked={locked} />}
    </section>
  );
}

const rulesOf = (f: SkirmishView) => [f.join === "OPEN" ? "Anybody can join" : "By invitation", clockWords(f.hours), f.limit ? `${f.limit} rounds at most` : "Until one side is down", ...(f.friendlyFire ? ["Friendly fire"] : []), ...(f.allReady ? ["Begins when everybody is ready"] : [])];
const inOn = (f: SkirmishView, side: SideKey) => f.seats.filter((s) => s.side === side && s.status === "IN");

// ---- Before it begins

function Lobby({ fight, locked, askable }: Props) {
  const { post, pending, error, fields } = useFight(fight.id);
  const { me, names, rooms } = fight;
  const inside = fight.seats.filter((s) => s.status === "IN");
  const empty = SIDES.filter((side) => inOn(fight, side).length === 0);
  const view = (side: SideKey): SideView => {
    const people = inOn(fight, side);
    return { name: names[side], people: people.map((s) => ({ id: s.characterId, name: s.name, portraitUrl: s.portraitUrl })), free: rooms[side] - people.length, note: `${people.length} of ${rooms[side]} are in` };
  };
  const players = new Set(inside.map((s) => s.userId)).size;
  const mineReady = me.there.length > 0 && me.there.every((s) => s.ready);
  const waiting = [...new Set(inside.filter((s) => !s.ready).map((s) => s.player))];
  const uneven = fight.sizes && mismatch(fight.sizes.A, fight.sizes.B);
  return (
    <>
      <Versus big A={view("A")} B={view("B")} top={<div className="mb-5 flex flex-wrap items-center justify-between gap-2"><SkirmishTag>Skirmish, not begun</SkirmishTag></div>} />
      <div className={cn(row, "flex flex-wrap items-center justify-between gap-x-6 gap-y-2")}>
        <p className="min-w-0 flex-1 basis-72">
          <span className="font-bold">{rulesOf(fight).join(". ")}.</span>{" "}
          <span className="text-muted-foreground">
            Opened by{" "}
            <Link href={`/u/${fight.owner.username}`} className="font-semibold hover:underline">
              {fight.owner.username}
            </Link>
            .
          </span>
        </p>
        {me.owner && !locked && <Change fight={fight} post={post} pending={pending} errors={fields} />}
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-6 border-t p-5 md:grid-cols-2">
        {SIDES.map((side) => (
          <LobbySide key={side} side={side} fight={fight} locked={locked} pending={pending} post={post} />
        ))}
      </div>

      {uneven && (
        <div className="px-5 pb-5">
          <SizeNote match={uneven} tools={fight.sizes!.tools} />
        </div>
      )}

      {!locked && <Join fight={fight} post={post} pending={pending} />}
      {!locked && me.owner && askable.length > 0 && <Ask fight={fight} askable={askable} post={post} pending={pending} />}
      {error && (
        <div className="px-5 pb-4">
          <FormError>{error}</FormError>
        </div>
      )}
      {!locked && me.there.length > 0 && (
        <div className={cn(row, "flex flex-wrap items-center gap-x-4 gap-y-3")}>
          {me.owner ? (
            <Button variant="destructive" size="lg" disabled={pending || empty.length > 0} onClick={() => post("start", undefined, { done: "The fight has begun" })}>
              Begin the skirmish
            </Button>
          ) : (
            <Button variant={mineReady ? "outline" : "destructive"} size="lg" disabled={pending} aria-pressed={mineReady} onClick={() => post("ready", { action: "ready", on: !mineReady }, { done: mineReady ? undefined : "You are ready" })}>
              {mineReady ? "Not ready after all" : "I am ready"}
            </Button>
          )}
          {empty.length === 0 && waiting.length > 0 && !(waiting.length === 1 && !me.owner && !mineReady) && (
            <Button variant="outline" disabled={pending || !fight.mayAsk} onClick={() => post("ready", { action: "ask" }, { done: "Everybody has been asked" })}>
              {fight.mayAsk ? "Ask if everybody is ready" : "Everybody has been asked"}
            </Button>
          )}
          <p className="min-w-0 flex-1 basis-56 text-muted-foreground">
            {empty.length > 0 ? `${names[empty[0]]} still need somebody.` : waiting.length === 0 ? "Everybody is ready." : `Not ready yet: ${listOf(waiting)}.`}
          </p>
          {me.owner && <CallOff onYes={() => post("", undefined, { method: "DELETE" })} pending={pending} />}
        </div>
      )}
      <p className={cn(row, "text-sm text-muted-foreground")}>
        {PAY_RULE} {empty.length === 0 && players > 1 && `Right now that is ${winPay(players, SKIRMISH.fullFrom)}. `}NPCs do not count, and a fight that is over within two rounds pays less.{" "}
        <Link href="/rules#skirmishes" className="inline-link">
          How skirmishes work
        </Link>
      </p>
      {me.mod && !me.owner && <Staff post={post} pending={pending} />}
    </>
  );
}

function LobbySide({ side, fight, locked, pending, post }: { side: SideKey; fight: SkirmishView; locked: boolean; pending: boolean; post: Post }) {
  const { me, names, rooms } = fight;
  const people = inOn(fight, side);
  const asked = fight.seats.filter((s) => s.side === side && s.status === "INVITED");
  return (
    <div data-team={side} className="min-w-0 border-t-[6px] border-(--team) pt-3">
      <h3 className="mb-3 text-2xl [overflow-wrap:anywhere]">{names[side]}</h3>
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {people.map((s) => (
          <li key={s.id} className="min-w-0">
            <Face id={s.characterId} portraitUrl={s.portraitUrl} name={s.name} className="w-full" />
            <Link href={`/characters/${s.characterId}`} className="mt-1.5 block truncate font-bold hover:underline">
              {s.name}
            </Link>
            <p className="truncate text-sm text-muted-foreground">{s.isNpc ? `NPC, ${s.player}` : s.player}</p>
            {s.ready && (
              <p className="flex items-center gap-1 text-sm font-semibold text-good">
                <Check className="size-4" aria-hidden /> Ready
              </p>
            )}
            {!locked &&
              (s.userId === me.there[0]?.userId
                ? me.there.length > 1 || !me.owner
                  ? (
                      <Button variant="ghost" size="xs" disabled={pending} className="-ml-2 text-muted-foreground" onClick={() => post("leave", { seatId: s.id })}>
                        {me.there.length > 1 ? "Leave out" : "Give up my place"}
                      </Button>
                    )
                  : null
                : me.owner && (
                    <Button variant="ghost" size="xs" disabled={pending} className="-ml-2 text-muted-foreground" onClick={() => post("seat", { action: "remove", seatId: s.id })}>
                      Take off
                    </Button>
                  ))}
          </li>
        ))}
        {Array.from({ length: Math.max(0, rooms[side] - people.length) }, (_, i) => (
          <li key={`free-${i}`} className="grid aspect-[4/5] place-items-center self-start rounded-sm border-2 border-dashed border-input px-2 text-center text-sm text-muted-foreground">
            {people.length === 0 && i === 0 ? "Needed" : "Room for one"}
          </li>
        ))}
      </ul>
      {asked.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
          Asked, no answer yet:
          {asked.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 font-semibold text-foreground">
              {s.name}
              {me.owner && !locked && (
                <Button variant="ghost" size="icon-xs" disabled={pending} aria-label={`Take back the invitation for ${s.name}`} onClick={() => post("seat", { action: "remove", seatId: s.id })}>
                  <X />
                </Button>
              )}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/** Which of several things to choose, as small buttons. */
function Choose<T extends string>({ name, label, value, options, onChange }: { name: string; label: string; value: T; options: { value: T; label: string; portraitUrl?: string | null; face?: boolean; team?: SideKey }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.value} data-team={o.team} className={cn(option, "bg-card py-1.5", o.face ? "gap-2.5 pr-4 pl-1.5" : "min-h-11", o.team && "border-l-[6px] border-l-(--team)")}>
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.face && <Portrait src={o.portraitUrl} name={o.label} className="w-8" sizes="32px" />}
            <span className="font-semibold [overflow-wrap:anywhere]">{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Coming in: choosing who and which side, or saying yes or no to an invitation. Somebody who is there can bring their NPCs. */
function Join({ fight, post, pending }: { fight: SkirmishView; post: Post; pending: boolean }) {
  const viewer = useViewer();
  const { me, names } = fight;
  const here = me.there.length > 0;
  const bring = here ? me.bring.filter((c) => c.isNpc || me.there.some((s) => !s.isNpc)) : me.bring;
  const [who, setWho] = useState(me.invited?.characterId ?? "");
  const [side, setSide] = useState<SideKey | "">(me.invited?.side ?? "");
  /** They are there already, and want to bring somebody else as well. */
  const [open, setOpen] = useState(false);
  if (!viewer)
    return (
      <div className={cn(row, "flex flex-wrap items-center justify-between gap-4")}>
        <p className="text-lg font-semibold">Whose side are you on?</p>
        <Button asChild variant="gold">
          <Link href={`/login?next=${encodeURIComponent(`/threads/${fight.threadId}#fight`)}`}>Sign in to join</Link>
        </Button>
      </div>
    );
  // Until they choose, it is the side that needs somebody more.
  const onSide = me.sides.find((s) => s === side) ?? [...me.sides].sort((a, b) => inOn(fight, a).length - inOn(fight, b).length)[0];
  const room = onSide ? fight.rooms[onSide] - inOn(fight, onSide).length : 0;
  // With no room left, somebody can still change who they bring.
  const choices = bring.filter((c) => room > 0 || (here && !c.isNpc && me.there.some((s) => !s.isNpc)));
  const chosen = choices.find((c) => c.id === who) ?? choices[0];
  if (me.sides.length === 0 || !chosen)
    return here || me.sides.length === 0 || me.bring.length > 0 ? null : (
      <p className={cn(row, "text-muted-foreground")}>
        You need an approved character to join.{" "}
        <Link href="/characters/new" className="inline-link">
          Make one
        </Link>
      </p>
    );
  if (here && !open)
    return (
      <div className={cn(row, "flex flex-wrap items-center justify-between gap-3")}>
        <p className="min-w-0 flex-1 basis-56 text-muted-foreground">
          {listOf(me.there.map((s) => s.name))} {me.there.length === 1 ? "stands" : "stand"} with {names[me.there[0].side]} for you.
        </p>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <UserPlus /> {room > 0 ? "Bring an NPC, or somebody else" : "Bring somebody else"}
        </Button>
      </div>
    );
  const swaps = here && !chosen.isNpc && me.there.find((s) => !s.isNpc);
  return (
    <div className={cn(row, "space-y-4 bg-gold/10")} data-testid="join-skirmish">
      <div>
        <h3 className="text-2xl">{me.invited ? `${me.invited.name} is wanted with ${names[me.invited.side]}` : here ? "Who comes along?" : "Pick a side"}</h3>
        <p className="mt-0.5 text-muted-foreground">{here ? "NPCs of yours fight on your side, and you move them as well. Another character of yours takes the place of the first." : "Everybody brings one character they play, and as many of their NPCs as there is room for. You can still leave until it begins."}</p>
      </div>
      {me.sides.length > 1 && <Choose name="skirmish-side" label="Your side" value={onSide} options={me.sides.map((s) => ({ value: s, label: names[s], team: s }))} onChange={setSide} />}
      {choices.length > 1 && <Choose name="skirmish-bring" label="Who you bring" value={chosen.id} options={choices.map((c) => ({ value: c.id, label: c.isNpc ? `${c.name} (NPC)` : c.name, portraitUrl: c.portraitUrl, face: true }))} onChange={setWho} />}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="destructive" size="lg" disabled={pending} className="max-w-full" onClick={() => void post("join", { characterId: chosen.id, side: onSide }, { done: `${chosen.name} stands with ${names[onSide]}` }).then((ok) => ok && setOpen(false))}>
          <span className="truncate">{swaps ? `Bring ${chosen.name} instead of ${swaps.name}` : here ? `Bring ${chosen.name}` : `Join ${names[onSide]} as ${chosen.name}`}</span>
        </Button>
        {me.invited && (
          <Button variant="outline" size="lg" disabled={pending} onClick={() => post("leave", {})}>
            Not this time
          </Button>
        )}
        {here && (
          <Button variant="ghost" size="lg" onClick={() => setOpen(false)}>
            Never mind
          </Button>
        )}
      </div>
    </div>
  );
}

/** Asking somebody by name, for whoever opened it. */
function Ask({ fight, askable, post, pending }: { fight: SkirmishView; askable: Askable[]; post: Post; pending: boolean }) {
  const [who, setWho] = useState<string[]>([]);
  const [side, setSide] = useState<SideKey>(fight.me.there[0]?.side === "A" ? "B" : "A");
  const free = SIDES.filter((s) => inOn(fight, s).length < fight.rooms[s]);
  const taken = new Set(fight.seats.filter((s) => s.status !== "OUT").map((s) => s.player));
  const choices = askable.filter((c) => !taken.has(c.player)).map((c) => ({ value: c.id, label: c.name, note: `Played by ${c.player}` }));
  const on = free.includes(side) ? side : free[0];
  if (free.length === 0 || choices.length === 0) return null;
  return (
    <div className={cn(row, "flex flex-wrap items-end gap-x-5 gap-y-3")}>
      <div className="min-w-0 flex-1 basis-60">
        <p className="mb-1.5 font-bold">Ask somebody to come</p>
        <Picker label="Ask somebody to come" placeholder="Choose a character" value={who} choices={choices} onChange={setWho} />
      </div>
      <Choose name="ask-side" label="For" value={on} options={free.map((s) => ({ value: s, label: fight.names[s], team: s }))} onChange={setSide} />
      <Button variant="outline" className="min-h-11" disabled={pending || who.length === 0} onClick={() => void post("seat", { action: "invite", characterId: who[0], side: on }, { done: "They have been asked" }).then((ok) => ok && setWho([]))}>
        <UserPlus /> Ask
      </Button>
    </div>
  );
}

function Change({ fight, post, pending, errors }: { fight: SkirmishView; post: Post; pending: boolean; errors: Record<string, string> }) {
  const now: Settings = { nameA: fight.names.A, nameB: fight.names.B, roomA: fight.rooms.A, roomB: fight.rooms.B, join: fight.join, allReady: fight.allReady, hours: fight.hours, limit: fight.limit, friendlyFire: fight.friendlyFire };
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(now);
  return (
    <Dialog
      open={open}
      onOpenChange={(to) => {
        setOpen(to);
        if (to) setV(now);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings2 /> Change the rules
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle className="text-2xl">Change the rules</DialogTitle>
        <DialogDescription>Until it begins. Whoever is ready already has to say so again.</DialogDescription>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void post("", v, { method: "PATCH", done: "Saved" }).then((ok) => ok && setOpen(false));
          }}
        >
          <SettingsFields value={v} onChange={(part) => setV((was) => ({ ...was, ...part }))} errors={errors} mine={fight.me.there[0]?.side} />
          <Button type="submit" disabled={pending}>
            {pending ? "Saving" : "Save"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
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

function Staff({ post, pending }: { post: Post; pending: boolean }) {
  const [ending, setEnding] = useState(false);
  return (
    <div className={cn(row, "flex flex-wrap items-center justify-end gap-2")}>
      {ending ? (
        <>
          <Button variant="destructive" size="sm" disabled={pending} onClick={() => post("", undefined, { method: "DELETE" })}>
            End it, with no winner
          </Button>
          <Button variant="outline" size="sm" onClick={() => setEnding(false)}>
            Leave it
          </Button>
        </>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setEnding(true)}>
          End this fight (staff)
        </Button>
      )}
    </div>
  );
}

// ---- While it lasts

function CornerTile({ f, face, player, round, turn, all }: { f: Corner; face: string | null; player: string; round: number; turn: boolean; all: Corner[] }) {
  const next = turn && f.state === "IN" && f.moved < round && !stuck(f);
  const word = f.state === "OUT" ? "Gave up" : f.state === "DOWN" ? (f.revived ? "Down for good" : "Down") : f.moved >= round ? "Has moved" : stuck(f) ? "Cannot move" : next ? "To move" : "";
  return (
    <li className={cn("flex min-w-0 gap-3 rounded-md bg-well p-3", next && "outline-3 -outline-offset-3 outline-gold", f.state === "OUT" && "opacity-55")} data-state={f.state} data-testid="corner">
      <Face id={f.characterId} portraitUrl={face} name={f.name} className={cn("w-16", f.state !== "IN" && "grayscale")} sizes="64px" />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-2">
          <Link href={`/characters/${f.characterId}`} className="truncate font-bold hover:underline">
            {f.name}
          </Link>
          <span className="shrink-0 text-sm font-semibold text-muted-foreground">{word}</span>
        </p>
        <p className="truncate text-sm text-muted-foreground">{player}</p>
        <Vital of={f} all={all} />
        {f.scale !== undefined && f.state !== "OUT" && (
          <p className="mt-1.5 flex flex-wrap gap-1">
            <SizeChips of={f} />
          </p>
        )}
      </div>
    </li>
  );
}

function Live({ fight, locked }: { fight: SkirmishView; locked: boolean }) {
  const { post, pending, error } = useFight(fight.id);
  const { battle, me, names } = fight;
  if (!battle) return null;
  const { s, fighters } = battle;
  const seat = (id: string) => fight.seats.find((x) => x.characterId === id);
  const faces = fighters.map((f) => ({ characterId: f.characterId, name: f.name, portraitUrl: seat(f.characterId)?.portraitUrl ?? null }));
  const up = upNow(battle);
  const view = (side: SideKey): SideView => ({ name: names[side], health: left(battle, side), people: sideOf(battle, side).map((f) => ({ id: f.characterId, name: f.name, portraitUrl: seat(f.characterId)?.portraitUrl ?? null, off: f.state !== "IN" })) });
  const last = battle.limit - s.round;
  return (
    <>
      <Versus
        big
        A={view("A")}
        B={view("B")}
        top={
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <SkirmishTag />
            <span className="display text-2xl">Round {s.round}</span>
            {(fight.limit !== null || last < 10) && <span className="text-white/85">of {battle.limit}</span>}
            {fight.pausedAt && <Chip>Paused</Chip>}
            {fight.friendlyFire && <Chip tone="bad">Friendly fire</Chip>}
          </div>
        }
      />
      <div data-team={s.side} className={cn(row, "flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-l-[6px] border-l-(--team)")} role="status">
        <p className="min-w-0 flex-1 basis-60 text-lg font-bold [overflow-wrap:anywhere]">{fight.pausedAt ? "The fight is paused" : `${names[s.side]} to move: ${orOf(up.map((f) => f.name))}`}</p>
        <p className="text-muted-foreground">
          {fight.pausedAt ? "It goes on by itself after a week at most." : fight.deadline ? <TimeLeft until={fight.deadline} /> : "No clock"}
          {!fight.pausedAt && fight.deadline && `, or ${up.length === 1 ? "they only guard" : "all of them only guard"}`}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-6 border-t p-5 md:grid-cols-2">
        {SIDES.map((side) => (
          <div key={side} data-team={side} className="min-w-0 border-t-[6px] border-(--team) pt-3">
            <h3 className="mb-3 text-2xl [overflow-wrap:anywhere]">{names[side]}</h3>
            {s.havens[side] && <HavenSign haven={s.havens[side]} className="mb-2" />}
            <ul className="grid grid-cols-1 gap-2">
              {sideOf(battle, side).map((f) => (
                <CornerTile key={f.characterId} f={f} face={seat(f.characterId)?.portraitUrl ?? null} player={seat(f.characterId)?.player ?? ""} round={s.round} turn={s.side === side} all={fighters} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      {locked && <p className={cn(row, "text-muted-foreground")}>The thread is locked, so the fight waits, and so does the clock.</p>}
      {!locked && !fight.pausedAt && <SkirmishComposer key={`${s.round}:${s.side}:${up.map((f) => f.characterId).join()}`} fightId={fight.id} encounterId={fight.encounterId} battle={battle} faces={faces} mine={me.there.map((x) => x.characterId)} packs={me.packs} />}
      {error && (
        <div className="px-5 pb-4">
          <FormError>{error}</FormError>
        </div>
      )}
      {(me.owner || me.mod) && !locked && fight.hours !== null && (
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
        </div>
      )}
      {me.mod && !locked && (
        <div className={row}>
          <ShiftTool encounterId={fight.encounterId} fighters={fighters} />
        </div>
      )}
      {me.mod && <Staff post={post} pending={pending} />}
    </>
  );
}

// ---- Afterwards

const COLUMNS = [
  ["damage", "Damage"],
  ["healed", "Healed and shielded"],
  ["taken", "Took for others"],
  ["weak", "Hit a weakness"],
  ["left", "Conditions left"],
] as const;

function Over({ fight, locked }: { fight: SkirmishView; locked: boolean }) {
  const { names, me, outcome } = fight;
  const winner = outcome === "A" || outcome === "B" ? outcome : null;
  const words = endWords(outcome!, fight.how, names);
  const rows = fight.summary ?? [];
  const seat = (id: string) => fight.seats.find((s) => s.characterId === id);
  const view = (side: SideKey): SideView => ({ name: names[side], people: fight.seats.filter((s) => s.side === side && s.status !== "INVITED").map((s) => ({ id: s.characterId, name: s.name, portraitUrl: s.portraitUrl, off: rows.some((r) => r.id === s.characterId && r.state !== "IN") })), note: winner === side ? "Won it" : undefined });
  const mine = fight.seats.filter((s) => me.there.some((x) => x.id === s.id)).reduce((n, s) => n + s.coins, 0);
  const shown = COLUMNS.filter(([key]) => rows.some((r) => r[key] > 0));
  return (
    <>
      <Versus big won={winner} A={view("A")} B={view("B")} top={<div className="mb-5"><SkirmishTag>{winner ? "Skirmish, decided" : "Skirmish, no winner"}</SkirmishTag></div>} />
      <div className={cn("px-5 py-4", winner ? "bg-gold text-(--on-gold)" : "border-t")}>
        <h2 className="display text-4xl [overflow-wrap:anywhere] sm:text-5xl">{words.title}</h2>
        <p className="mt-1 text-lg">
          {words.line}
          {fight.rounds > 0 && ` It took ${fight.rounds} ${fight.rounds === 1 ? "round" : "rounds"}.`}
          {fight.coins > 0 && ` ${payLine(fight.coins)}`}
          {mine > 0 && mine !== fight.coins && ` ${mine} of them for you.`}
        </p>
      </div>
      {rows.length > 0 && (
        <ul className="border-t" data-testid="skirmish-summary">
          {rows.map((r) => {
            const s = seat(r.id);
            return (
              <li key={r.id} data-team={r.side} className={cn("flex flex-wrap items-center gap-x-5 gap-y-2 border-l-[6px] border-l-(--team) px-4 py-3 not-first:border-t", r.best && "bg-gold/12")}>
                <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                  <Face id={r.id} portraitUrl={s?.portraitUrl ?? null} name={r.name} className={cn("w-12", r.state !== "IN" && "grayscale")} sizes="48px" />
                  <p className="min-w-0">
                    <Link href={`/characters/${r.id}`} className="block truncate text-lg leading-tight font-bold hover:underline">
                      {r.name}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
                      {s?.player && `${s.player}, `}
                      {r.state === "OUT" ? "gave up" : r.state === "DOWN" ? "down" : `${r.hp} of ${r.maxHp} HP left`}
                    </span>
                    {r.best && (
                      <span className="mt-0.5 inline-flex items-center gap-1 font-bold text-gold-ink">
                        <Star className="size-4 fill-current" aria-hidden /> Did the most
                      </span>
                    )}
                  </p>
                </div>
                <dl className="flex flex-wrap gap-x-5 gap-y-1.5">
                  {shown.map(([key, label]) => (
                    <div key={key} className="flex flex-col-reverse">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="num text-xl leading-none font-extrabold">{r[key]}</dd>
                    </div>
                  ))}
                </dl>
                {(s?.coins ?? 0) > 0 && <span className="num font-extrabold text-gold-ink">+{s!.coins} coins</span>}
              </li>
            );
          })}
        </ul>
      )}
      <div className={cn(row, "flex flex-wrap items-center gap-x-6 gap-y-3")}>
        {winner && fight.coins === 0 && <p className="text-sm text-muted-foreground">No coins for this one. Beating the same people pays once in {SKIRMISH.days} days, and it takes more than one player.</p>}
        <Link href="/skirmishes" className="inline-link font-semibold">
          Every skirmish
        </Link>
        {fight.rematch && fight.rematch !== fight.threadId ? (
          <Button asChild variant="outline" className="ml-auto">
            <Link href={`/threads/${fight.rematch}#fight`}>
              <RotateCcw /> Go to the rematch
            </Link>
          </Button>
        ) : (
          me.was &&
          !fight.rematch && (
            <Button asChild variant={locked ? "outline" : "destructive"} className="ml-auto">
              <Link href={`/skirmishes/new?rematch=${fight.id}`}>
                <RotateCcw /> Ask for a rematch
              </Link>
            </Button>
          )
        )}
      </div>
    </>
  );
}
