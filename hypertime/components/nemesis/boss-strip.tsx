import type { BossFightView } from "@/lib/nemesis/read";
import { endWords } from "@/lib/nemesis/words";
import { BOSS } from "@/lib/nemesis/file";
import { Button } from "../ui/button";
import { HealthBar, notchesOf } from "./bits";

/** At the top of the thread: that there is a boss fight here, how it stands, and the way to it. */
export function BossStrip({ fight, locked }: { fight: BossFightView; locked: boolean }) {
  const { nemesis, stage, battle, me, seats } = fight;
  const inside = fight.roster.filter((r) => r.status === "IN").length;
  const canJoin = !locked && me.bring.length > 0;
  const myMove = battle && stage === "LIVE" && !locked && !fight.pausedAt && (battle.s.side === "NEMESIS" ? me.owner : battle.heroes.some((h) => h.characterId === me.seat?.characterId && h.state === "IN" && h.moved < battle.s.round));
  const to = canJoin ? (me.seat?.status === "INVITED" ? "You have been called out" : "Join the fight") : myMove ? "It is your move" : stage === "OVER" ? "See how it ended" : stage === "LOBBY" && me.owner && inside >= BOSS.heroesMin ? "Begin the fight" : "Go to the fight";
  return (
    <div className="mt-5 max-w-xl overflow-hidden rounded-md bg-card" data-testid="boss-strip">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-l-[6px] border-crimson px-4 py-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-bold">
            <span className="mr-2 rounded-sm bg-crimson px-1.5 py-0.5 text-sm text-white">Boss fight</span>
            {stage === "OVER" ? endWords(fight.outcome!, fight.how, nemesis.name).title : nemesis.name}
          </p>
          {stage === "LIVE" && battle ? (
            <>
              <HealthBar hp={battle.boss.hp} maxHp={battle.boss.maxHp} notches={notchesOf(fight.file, battle.s.phase)} label={`HP of ${nemesis.name}`} className="mt-2 !h-3 bg-foreground/15" />
              <p className="mt-1.5 text-sm text-muted-foreground">
                Round {battle.s.round}
                {fight.file.phases.length > 1 && `, phase ${battle.s.phase + 1} of ${fight.file.phases.length}`}, {battle.heroes.filter((h) => h.state === "IN").length} {battle.heroes.filter((h) => h.state === "IN").length === 1 ? "hero" : "heroes"} standing
              </p>
            </>
          ) : (
            stage === "LOBBY" && (
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="num font-bold text-foreground">{inside}</span> of {seats} heroes are in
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
