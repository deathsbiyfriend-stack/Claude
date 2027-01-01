import { left, SIDES, upNow } from "@/lib/skirmish/engine";
import type { SkirmishView } from "@/lib/skirmish/read";
import { endWords, versus } from "@/lib/skirmish/words";
import { Button } from "../ui/button";
import { SkirmishTag } from "./bits";

/** At the top of the thread: that there is a skirmish here, how it stands, and the way to it. */
export function SkirmishStrip({ fight, locked }: { fight: SkirmishView; locked: boolean }) {
  const { stage, battle, me, names, rooms } = fight;
  const inside = fight.seats.filter((s) => s.status === "IN").length;
  const canJoin = stage === "LOBBY" && !locked && me.there.length === 0 && me.bring.length > 0 && me.sides.length > 0;
  const myMove = battle && !locked && !fight.pausedAt && upNow(battle).some((f) => me.there.some((s) => s.characterId === f.characterId));
  const to = canJoin ? (me.invited ? "You are wanted" : "Pick a side") : myMove ? "It is your move" : stage === "OVER" ? "See how it ended" : "Go to the skirmish";
  return (
    <div className="mt-5 max-w-xl overflow-hidden rounded-md bg-card" data-testid="skirmish-strip">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-l-[6px] border-[#ffc629] px-4 py-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-bold [overflow-wrap:anywhere]">
            <SkirmishTag className="mr-2 align-middle" /> {stage === "OVER" ? endWords(fight.outcome!, fight.how, names).title : versus(names)}
          </p>
          {battle ? (
            <>
              <div className="mt-2 grid grid-cols-2 gap-1" aria-hidden>
                {SIDES.map((side) => (
                  <div key={side} data-team={side} className="h-2.5 overflow-hidden bg-foreground/15">
                    <div className={`h-full bg-(--team) transition-transform duration-500 ${side === "A" ? "origin-left" : "origin-right"}`} style={{ transform: `scaleX(${left(battle, side)})` }} />
                  </div>
                ))}
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Round {battle.s.round}, {names[battle.s.side]} to move
              </p>
            </>
          ) : (
            stage === "LOBBY" && (
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="num font-bold text-foreground">{inside}</span> of {rooms.A + rooms.B} are in
              </p>
            )
          )}
        </div>
        <Button asChild variant={canJoin || myMove ? "destructive" : "outline"}>
          <a href="#fight">{to}</a>
        </Button>
      </div>
    </div>
  );
}
