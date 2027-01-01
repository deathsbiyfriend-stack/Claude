"use client";
import { BellRing, DoorOpen, Ellipsis, Lock, Reply, Swords, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Scene, Tracker } from "@/lib/threads/tracker";
import { count, ENDING, inWords, TURN, TURNS, type Turn } from "@/lib/threads/turns";
import { Portrait } from "../avatar";
import { NpcTag } from "../characters/npc-tag";
import Link from "../link";
import { EmptyState } from "../page-header";
import { useSocketEvent } from "../providers/socket-provider";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { CloseThread } from "./close-thread";
import { readEnding } from "./end-panel";
import { Faces } from "./faces";
import { useSceneMoves } from "./scene-moves";
import { TurnMark } from "./turn-mark";

const NOTHING: Record<Turn, string> = {
  needs_response: "Nobody is waiting for you. A good moment to start something.",
  waiting_on: "You are not waiting for anybody.",
  caught_up: "No story of yours is missing company.",
  locked: "None of these stories is over yet.",
};

/** Every thread of somebody's characters, by character, with whose turn it is. */
export function TrackerBoard({ data, staff, first }: { data: Tracker; staff: boolean; /** What the address asks for. */ first: { character: string | null; show: Turn | null } }) {
  const router = useRouter();
  const [character, setCharacter] = useState(data.characters.some((c) => c.characterId === first.character) ? first.character : null);
  const [show, setShow] = useState(first.show);
  // Somebody wrote, locked a thread or asked them to go on.
  useSocketEvent("notification", () => router.refresh());

  const pick = (next: { character?: string | null; show?: Turn | null }) => {
    const now = { character, show, ...next };
    setCharacter(now.character);
    setShow(now.show);
    const query = new URLSearchParams(Object.entries(now).flatMap(([k, v]) => (v ? [[k, v]] : [])));
    window.history.replaceState(null, "", query.size > 0 ? `?${query}` : window.location.pathname);
  };
  // What waits for them comes first. Otherwise the newest does, as the server sends it.
  const scenes = data.threads.filter((t) => !character || t.characterId === character).sort((a, b) => Number(b.status === "needs_response") - Number(a.status === "needs_response"));
  // One thread can hold two of their characters, and is still one thread.
  const many = (turn: Turn) => (character ? (turn === "locked" ? data.characters.find((c) => c.characterId === character)!.locked : scenes.filter((t) => t.status === turn).length) : turn === "locked" ? Math.max(data.totals.locked, ...data.characters.map((c) => c.locked)) : data.totals[turn]);
  const people = data.characters.filter((c) => !character || c.characterId === character).map((c) => ({ ...c, scenes: scenes.filter((t) => t.characterId === c.characterId && (!show || t.status === show)) }));
  const groups = show ? people.filter((c) => c.scenes.length > 0) : people;

  return (
    <div>
      {data.characters.length > 1 && (
        <div role="group" aria-label="Character" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Chip on={!character} onClick={() => pick({ character: null })}>
            Everybody
          </Chip>
          {data.characters.map((c) => (
            <Chip key={c.characterId} on={character === c.characterId} onClick={() => pick({ character: c.characterId })}>
              <Portrait src={c.portraitUrl} name="" className="-ml-2 w-7" sizes="28px" />
              {c.name}
              {c.needsResponse > 0 && (
                <span className="num rounded-sm bg-[#0b6e39] px-1.5 text-sm leading-5 font-extrabold text-white dark:bg-[#58dc93] dark:text-[#04200f]" title={`Your turn in ${count(c.needsResponse, "thread")}`}>
                  {c.needsResponse}
                </span>
              )}
            </Chip>
          ))}
        </div>
      )}
      <div role="group" aria-label="Show" className="-mx-4 flex gap-1 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
        {[null, ...TURNS].map((t) => (
          <button key={t ?? "all"} type="button" aria-pressed={show === t} onClick={() => pick({ show: t })} className="-mb-px flex shrink-0 items-baseline gap-2 rounded-t-md border-b-[3px] border-transparent px-3 py-2.5 text-lg font-bold [font-stretch:84%] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset aria-pressed:border-gold aria-pressed:text-foreground">
            {t ? TURN[t].heading : "Everything"}
            {t && <span className="num text-base">{many(t)}</span>}
          </button>
        ))}
      </div>

      <div className="mt-8 space-y-10">
        {groups.length === 0 && <EmptyState title={show ? NOTHING[show] : "No threads yet"} />}
        {groups.map((c) => (
          <section key={c.characterId} aria-labelledby={`with-${c.characterId}`} data-testid="tracker-group">
            <div className="mb-3 flex items-end gap-4">
              <Link href={`/characters/${c.characterId}`} className="shrink-0 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60" tabIndex={-1} aria-hidden>
                <Portrait src={c.portraitUrl} name="" className="w-14" sizes="56px" />
              </Link>
              <div className="min-w-0 pb-0.5">
                <h2 id={`with-${c.characterId}`} className="flex flex-wrap items-center gap-x-3 text-3xl [overflow-wrap:anywhere]">
                  <Link href={`/characters/${c.characterId}`} className="hover:underline">
                    {c.name}
                  </Link>
                  {c.isNpc && <NpcTag />}
                </h2>
                <p className="mt-1 text-muted-foreground">{tally(c)}</p>
              </div>
            </div>
            <Rows scenes={show ? c.scenes : c.scenes.filter((t) => t.status !== "locked")} staff={staff} />
            {!show && c.locked > 0 && (
              <details className="group mt-1.5">
                <summary className="flex w-fit items-center gap-2 rounded-md py-2 pr-3 font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60">
                  <Lock className="size-4" aria-hidden /> <span className="group-open:hidden">Show</span>
                  <span className="hidden group-open:inline">Hide</span> {count(c.locked, "locked thread")}
                </summary>
                <div className="mt-1.5">
                  <Rows scenes={c.scenes.filter((t) => t.status === "locked")} staff={staff} />
                </div>
              </details>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

const tally = (c: Tracker["characters"][number]) => {
  const parts = [c.needsResponse > 0 && `Your turn in ${c.needsResponse}`, c.waitingOn > 0 && `their turn in ${c.waitingOn}`, c.caughtUp > 0 && `caught up in ${c.caughtUp}`].filter((x) => typeof x === "string");
  if (parts.length === 0) return c.locked > 0 ? "Every story so far is over." : "No threads yet.";
  const words = parts.join(", ");
  return `${words[0].toUpperCase()}${words.slice(1)}.`;
};

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-md border-2 border-input px-3.5 font-semibold whitespace-nowrap outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-pressed:border-gold aria-pressed:bg-accent">
      {children}
    </button>
  );
}

function Rows({ scenes, staff }: { scenes: Scene[]; staff: boolean }) {
  return (
    <ul className="space-y-1.5">
      {scenes.map((s) => (
        <Row key={`${s.threadId}:${s.characterId}`} scene={s} staff={staff} />
      ))}
    </ul>
  );
}

function Row({ scene: s, staff }: { scene: Scene; staff: boolean }) {
  const { step, nudge, pending } = useSceneMoves();
  const [closing, setClosing] = useState(false);
  const me = s.cast.find((c) => c.characterId === s.characterId);
  const ending = readEnding(s.ending);
  const others = s.cast.filter((c) => c.characterId !== s.characterId);
  const to = s.status === "needs_response" && s.firstNew ? `#post-${s.firstNew}` : s.status === "locked" ? "#end" : "";
  return (
    <li className="relative flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-card px-3 py-3 transition-colors focus-within:bg-accent hover:bg-accent sm:flex-nowrap sm:px-4" data-testid="scene" data-status={s.status}>
      <span className="flex w-25 shrink-0 max-sm:hidden">
        {others.length > 0 ? (
          <Faces cast={others} most={3} />
        ) : (
          <span className="flex aspect-[4/5] w-10 items-center justify-center rounded-sm border-2 border-dashed border-input text-muted-foreground" title="Nobody else has written here yet">
            <UserPlus className="size-4" aria-hidden />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="mb-1 flex max-sm:basis-full">
            <TurnMark turn={s.status} label={s.status === "needs_response" && s.newPosts > 0 ? count(s.newPosts, "new post") : undefined} />
          </span>
          <Link href={`/threads/${s.threadId}${to}`} className="min-w-0 text-lg leading-tight font-bold [font-stretch:88%] [overflow-wrap:anywhere] outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset">
            {s.title}
          </Link>
          {s.fight && (
            <span className="inline-flex items-center gap-1 text-sm font-bold text-crimson-ink">
              <Swords className="size-4" aria-hidden /> Fight on
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {s.status === "locked" ? (
            <>
              {ending ? ENDING[ending].words : "Locked"}
              {s.lockedAt && (
                <>
                  , <TimeAgo date={s.lockedAt} />
                </>
              )}
            </>
          ) : s.status === "waiting_on" ? (
            <>
              Waiting for <span className="font-semibold text-foreground">{inWords(s.waitingOn.map((w) => w.name))}</span>. {s.last.characterId === s.characterId ? "You" : s.last.name} wrote <TimeAgo date={s.last.at} />
            </>
          ) : (
            <>
              <span className="font-semibold text-foreground">{s.last.mine ? "You" : s.last.name}</span> wrote <TimeAgo date={s.last.at} />
            </>
          )}{" "}
          in {s.board}
        </p>
      </div>
      <div className="z-10 flex shrink-0 items-center gap-1.5 empty:hidden">
        {s.status === "needs_response" && (
          <Button asChild size="sm">
            <Link href={`/threads/${s.threadId}?as=${s.characterId}#reply`} aria-label={`Reply in ${s.title}`}>
              <Reply /> Reply
            </Link>
          </Button>
        )}
        {s.mayNudge && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => nudge(s.threadId, s.characterId)}>
            <BellRing /> Ask them to go on
          </Button>
        )}
        {s.status !== "locked" && me && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" disabled={pending} aria-label={`More for ${s.title}`} className="max-sm:absolute max-sm:top-1.5 max-sm:right-1.5">
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem onSelect={() => step(s.threadId, me, true)}>
                <DoorOpen /> Step out of the scene
              </DropdownMenuItem>
              {s.started && (
                <DropdownMenuItem onSelect={() => setClosing(true)}>
                  <Lock /> Lock this thread
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {s.started && closing && <CloseThread thread={{ id: s.threadId, title: s.title }} own staff={staff} open onOpenChange={setClosing} />}
    </li>
  );
}
