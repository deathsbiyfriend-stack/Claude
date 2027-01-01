"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useState } from "react";
import { ATTRIBUTE_KEYS, type StatBlock } from "@/lib/attributes";
import { api, useRequest } from "@/lib/client";
import { priceAtRank } from "@/lib/pricing";
import { calculateTotal, getRank, rankUp } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "../animated-number";
import { Portrait } from "../avatar";
import { Coin } from "../coins";
import type { Loadout } from "../cosmetics";
import { FormError } from "../field";
import { RankBadge } from "../rank-badge";
import { useRanks } from "../ranks-context";
import { StatPanels } from "../stat-panels";
import { Button } from "../ui/button";

export type RankUpCharacter = { id: string; name: string; portraitUrl: string | null; loadout: Loadout; stats: StatBlock; rank: string; fighting: boolean };
/** Where the training window sends somebody who has to rank up first. */
export const rankUpSpot = (characterId: string) => `raise-${characterId}`;
/** The rank token as the shop sells it, and how many of them this player already holds from before or from staff. */
export type RankItem = { id: string; cost: number; available: boolean; held: number };
type Result = { before: StatBlock; after: StatBlock; rankBefore: string; rankAfter: string; unlocked: string[] };

/** A character card with their next rank and its price. When it works, the card's portrait and badge grow into the full-screen reveal. */
export function RankUpCard({ character, item, coins, boosted = 0, className }: { character: RankUpCharacter; item: RankItem; coins: number; /** Coins they have from a boost, which cannot be spent here. */ boosted?: number; className?: string }) {
  const router = useRouter();
  const ranks = useRanks();
  const { run, pending, error } = useRequest();
  const [result, setResult] = useState<Result | null>(null);
  const [asking, setAsking] = useState(false);
  const total = calculateTotal(character.stats);
  const up = rankUp(total, ranks);
  const price = item.held > 0 ? null : priceAtRank(item.cost, getRank(total, ranks).order);
  const short = price === null ? 0 : price - coins;
  const ids = { portrait: `rank-portrait-${character.id}`, badge: `rank-badge-${character.id}` };

  return (
    <div id={rankUpSpot(character.id)} tabIndex={-1} className={cn("scroll-mt-24 space-y-3 rounded-md bg-card p-4 outline-none focus-visible:ring-3 focus-visible:ring-gold", className)}>
      <div className="flex items-center gap-4">
        <motion.div layoutId={ids.portrait} className="w-16 shrink-0">
          <Portrait src={character.portraitUrl} name={character.name} loadout={character.loadout} className="w-full" sizes="(min-width: 640px) 288px, 160px" />
        </motion.div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-xl leading-tight font-extrabold break-words [font-stretch:80%]">{character.name}</p>
          <RankBadge rank={character.rank} layoutId={ids.badge} />
          <p className="text-sm text-muted-foreground">{up ? `${up.next.rankName} is next, with ${up.target - total} more points` : "Already at the top rank"}</p>
        </div>
      </div>
      {up &&
        (asking ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Raise ${character.name} to ${up.next.rankName}?`}>
            <Button
              variant="gold"
              className="flex-1"
              disabled={pending}
              onClick={async () => {
                await run(async () => setResult(await api<Result>("/api/shop/rank-up", { json: { itemId: item.id, characterId: character.id, to: up.next.rankName, price } })));
                setAsking(false);
              }}
            >
              {price === null ? "Yes, use the token" : `Yes, spend ${price.toLocaleString("en-US")}`}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => setAsking(false)}>
              Not yet
            </Button>
          </div>
        ) : (
          <Button variant="gold" className="w-full disabled:bg-muted disabled:text-foreground disabled:opacity-100" disabled={character.fighting || short > 0} onClick={() => setAsking(true)}>
            {character.fighting ? (
              "Finish the fight first"
            ) : short > 0 ? (
              `${short.toLocaleString("en-US")} ${short === 1 ? "coin" : "coins"} short of ${up.next.rankName}`
            ) : (
              <>
                Raise to {up.next.rankName}
                {price === null ? (
                  ", with your token"
                ) : (
                  <span className="num flex items-center gap-1.5">
                    <Coin />
                    {price.toLocaleString("en-US")}
                  </span>
                )}
              </>
            )}
          </Button>
        ))}
      {up && price !== null && short > 0 && (
        <p className="text-sm text-muted-foreground">
          {up.next.rankName} costs {price.toLocaleString("en-US")} coins, and you have {Math.max(0, coins).toLocaleString("en-US")}
          {boosted > 0 ? ` for this. Your other ${boosted.toLocaleString("en-US")} came with your boost, and those cannot pay for a rank.` : "."}
        </p>
      )}
      {up && price !== null && short <= 0 && boosted > 0 && (
        <p className="text-sm text-muted-foreground">
          This comes out of the {coins.toLocaleString("en-US")} you earned. Your {boosted.toLocaleString("en-US")} from boosting {boosted === 1 ? "stays" : "stay"} where {boosted === 1 ? "it is" : "they are"}.
        </p>
      )}
      <FormError>{error}</FormError>
      <Reveal
        result={result}
        character={character}
        ids={ids}
        onClose={() => {
          setResult(null);
          router.refresh();
        }}
      />
    </div>
  );
}

// Without its own transition, each piece would wait as long to leave as it did to arrive.
const LEAVE = { opacity: 0, transition: { duration: 0.2 } };

function Reveal({ result, character, ids, onClose }: { result: Result | null; character: RankUpCharacter; ids: { portrait: string; badge: string }; onClose: () => void }) {
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setLanded(true), 850);
    return () => {
      clearTimeout(timer);
      setLanded(false);
    };
  }, [result]);
  const stats = result ? (landed ? result.after : result.before) : character.stats;
  const scale = result ? Math.max(...ATTRIBUTE_KEYS.map((k) => result.after[k])) * 1.1 : 100;

  return (
    <DialogPrimitive.Root open={Boolean(result)} onOpenChange={(open) => !open && onClose()}>
      <AnimatePresence>
        {result && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-50 bg-[#050a20]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={LEAVE} transition={{ duration: 0.3 }} />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content forceMount className="dark fixed inset-0 z-50 overflow-y-auto text-foreground outline-none" aria-describedby={undefined}>
              <div className="page grid grid-cols-1 min-h-full items-center gap-10 py-10 md:grid-cols-[18rem_minmax(0,1fr)] md:gap-16">
                <motion.div layoutId={ids.portrait} className="w-40 md:w-72" transition={{ type: "spring", stiffness: 160, damping: 24 }}>
                  <Portrait src={character.portraitUrl} name={character.name} loadout={character.loadout} className="w-full" sizes="(min-width: 640px) 288px, 160px" />
                </motion.div>
                <div>
                  <DialogPrimitive.Title asChild>
                    <motion.h2 className="display text-5xl sm:text-7xl" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={LEAVE} transition={{ delay: 0.25, type: "spring", stiffness: 200, damping: 24 }}>
                      {character.name} is now {result.rankAfter}
                    </motion.h2>
                  </DialogPrimitive.Title>
                  <div className="mt-6 flex flex-wrap items-center gap-6">
                    <RankBadge rank={landed ? result.rankAfter : result.rankBefore} layoutId={ids.badge} size="lg" />
                    <motion.p className="num text-3xl font-extrabold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={LEAVE} transition={{ delay: 0.4 }}>
                      <AnimatedNumber value={calculateTotal(stats)} /> points
                    </motion.p>
                  </div>
                  <motion.div className="mt-9" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={LEAVE} transition={{ delay: 0.45 }}>
                    <StatPanels stats={stats} scale={scale} height="h-40 sm:h-56" />
                  </motion.div>
                  {result.unlocked.length > 0 && (
                    <motion.div className="mt-8" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={LEAVE} transition={{ delay: 1 }}>
                      <h3 className="mb-2 text-xl">New with this rank</h3>
                      <ul className="flex flex-wrap gap-2">
                        {result.unlocked.map((u) => (
                          <li key={u} className="rounded-md bg-gold px-3 py-1.5 font-bold text-[#0b1437]">
                            {u}
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  )}
                  <DialogPrimitive.Close asChild>
                    <Button variant="gold" size="lg" className="mt-8">
                      Back to it
                    </Button>
                  </DialogPrimitive.Close>
                </div>
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
