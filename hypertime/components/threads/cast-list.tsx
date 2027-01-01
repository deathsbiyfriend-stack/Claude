"use client";
import { DoorOpen, Ellipsis, Undo2 } from "lucide-react";
import { useState } from "react";
import type { CastMember } from "@/lib/threads/tracker";
import { inWords } from "@/lib/threads/turns";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { NpcTag } from "../characters/npc-tag";
import Link from "../link";
import { RankBadge } from "../rank-badge";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { useSceneMoves } from "./scene-moves";
import { TurnMark } from "./turn-mark";

const MOST = 5;

/** Everybody in the scene and who is up. A row of faces over the story on a phone, a list beside it on a wide screen. */
export function CastList({ cast, threadId, locked }: { cast: CastMember[]; threadId: string; locked: boolean }) {
  const [all, setAll] = useState(false);
  const inside = cast.filter((c) => !c.out);
  const gone = cast.filter((c) => c.out);
  const shown = all || inside.length <= MOST ? inside : inside.slice(0, MOST);
  return (
    <section aria-labelledby="cast-title" data-testid="cast">
      <h2 id="cast-title" className="mb-3 text-2xl">
        In this thread
      </h2>
      <ul className="flex gap-3 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 max-lg:pb-2 max-sm:snap-x sm:max-lg:-mx-6 sm:max-lg:px-6 lg:flex-col lg:gap-1">
        {shown.map((c) => (
          <Member key={c.characterId} c={c} threadId={threadId} locked={locked} />
        ))}
        {shown.length < inside.length && (
          <li className="max-lg:w-23 max-lg:shrink-0">
            <button type="button" onClick={() => setAll(true)} className="rounded-md font-semibold text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/60 max-lg:flex max-lg:aspect-[4/5] max-lg:w-full max-lg:items-center max-lg:justify-center max-lg:bg-card max-lg:p-2 max-lg:text-center lg:mt-1 lg:py-1">
              and {inside.length - shown.length} more
            </button>
          </li>
        )}
      </ul>
      {gone.length > 0 && (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="stepped-out">
          No longer in it:{" "}
          {gone.map((c, i) => (
            <span key={c.characterId}>
              {i > 0 && ", "}
              <Link href={`/characters/${c.characterId}`} className={cn("underline-offset-2 hover:underline", c.gone && "line-through")}>
                {c.name}
              </Link>
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

function Member({ c, threadId, locked }: { c: CastMember; threadId: string; locked: boolean }) {
  const { step, pending } = useSceneMoves();
  const state = c.status === "needs_response" ? "Is up next" : c.status === "waiting_on" ? "Wrote last" : null;
  return (
    <li className="relative max-lg:w-23 max-lg:shrink-0 max-lg:snap-start" data-testid="cast-member" data-status={c.status ?? "left"}>
      <Link href={`/characters/${c.characterId}`} className={cn("group flex rounded-md outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 max-lg:flex-col max-lg:gap-1.5 lg:-mx-2 lg:items-center lg:gap-3 lg:px-2 lg:py-1.5", c.mine && !locked && "lg:pr-10")}>
        <Portrait src={c.portraitUrl} name={c.name} className="w-full lg:w-11" sizes="92px" />
        <span className="min-w-0 space-y-1">
          <span className="leading-tight font-bold max-lg:line-clamp-2 lg:block lg:truncate">{c.name}</span>
          <span className="flex flex-wrap items-center gap-1.5 max-lg:hidden">
            {c.rank && <RankBadge rank={c.rank} />}
            {c.isNpc && <NpcTag />}
          </span>
          {c.status && !locked && (c.mine ? <TurnMark turn={c.status} className="mb-1.5" /> : state && <span className={cn("block text-sm leading-tight", c.status === "needs_response" ? "font-semibold text-link" : "text-muted-foreground")}>{state}</span>)}
        </span>
      </Link>
      {c.mine && !locked && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" disabled={pending} className="absolute top-1 right-1 max-lg:bg-background/80 lg:top-2 lg:right-0" aria-label={`${c.name} in this scene`}>
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem onSelect={() => step(threadId, c, true)}>
              <DoorOpen /> Step out of the scene
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  );
}

/** At the top of a thread: where the viewer's own characters stand in it, and the way to what they have not answered. */
export function TurnStrip({ mine, threadId }: { mine: CastMember[]; threadId: string }) {
  const { step, nudge, pending } = useSceneMoves();
  const inside = mine.filter((c) => !c.out);
  const behind = inside.filter((c) => c.status === "needs_response");
  const waiting = inside.filter((c) => c.status === "waiting_on");
  const [lead] = behind.length > 0 ? behind : waiting.length > 0 ? waiting : inside;
  const names = (list: CastMember[]) => inWords(list.map((c) => c.name));
  if (!lead) {
    const left = mine.filter((c) => !c.gone);
    if (left.length === 0) return null;
    return (
      <div className="mt-5 flex max-w-xl flex-wrap items-center gap-x-5 gap-y-2 rounded-md bg-card px-4 py-3" data-testid="turn-strip" data-turn="left">
        <p className="min-w-0 flex-1 basis-56">{names(left)} stepped out of this scene.</p>
        {left.map((c) => (
          <Button key={c.characterId} variant="outline" size="sm" disabled={pending} onClick={() => step(threadId, c, false)}>
            <Undo2 /> {left.length > 1 ? `Bring ${c.name} back` : "Come back in"}
          </Button>
        ))}
      </div>
    );
  }
  const turn = lead.status!;
  const asker = waiting.find((c) => c.mayNudge);
  return (
    <div className="mt-5 flex max-w-xl flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-card px-4 py-3" data-testid="turn-strip" data-turn={turn}>
      <TurnMark turn={turn} />
      <p className="min-w-0 flex-1 basis-52 leading-snug [overflow-wrap:anywhere]">
        {turn === "needs_response" ? (
          <>
            <strong>{names(behind)}</strong> {behind.length > 1 ? "have" : "has"} {lead.newPosts === 1 ? "a new post" : <><span className="num font-bold">{Math.max(...behind.map((c) => c.newPosts))}</span> new posts</>} to answer.
          </>
        ) : turn === "waiting_on" ? (
          <>
            <strong>{names(waiting)}</strong> {waiting.length > 1 ? "are" : "is"} waiting for {inWords(lead.waitingOn)}.
          </>
        ) : (
          <>Nobody else is writing with {names(inside)} yet.</>
        )}
      </p>
      {turn === "needs_response" && (
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <a href={`#post-${lead.firstNew}`}>Read on</a>
          </Button>
          <Button asChild size="sm">
            <a href="#reply">Reply</a>
          </Button>
        </div>
      )}
      {turn === "waiting_on" && asker && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => nudge(threadId, asker.characterId)}>
          Ask them to go on
        </Button>
      )}
    </div>
  );
}
