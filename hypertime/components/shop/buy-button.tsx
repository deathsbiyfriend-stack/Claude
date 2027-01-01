"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/client";
import type { Split } from "@/lib/boosters/purse";
import { cn } from "@/lib/utils";
import { Coin } from "../coins";

type Phase = "idle" | "buying" | "bought";
export type BuyResult = { coins: number; split: Split | null; item: { name: string }; upgraded: { name: string; attribute: string; from: number; to: number; rankBefore: string; rankAfter: string; unlocked: string[] } | null; resisted?: { name: string } | null };

/** The price is the button. It gives, spins, then lands on a tick. */
export function BuyButton({ item, coins, body, onBought, onOpen, from, className }: { item: { id: string; name: string; cost: number }; coins: number; body?: object; onBought?: (result: BuyResult) => void; onOpen?: () => void; /** The price is only where it starts. */ from?: boolean; className?: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const short = item.cost - coins;
  useEffect(() => {
    if (phase !== "bought") return;
    const timer = setTimeout(() => setPhase("idle"), 1600);
    return () => clearTimeout(timer);
  }, [phase]);

  const buy = async () => {
    if (onOpen) return onOpen();
    if (phase !== "idle") return;
    setPhase("buying");
    try {
      const result = await api<BuyResult>("/api/shop/buy", { json: { itemId: item.id, ...body } });
      setPhase("bought");
      const rose = result.upgraded && result.upgraded.rankAfter !== result.upgraded.rankBefore ? result.upgraded : null;
      toast.success(result.upgraded ? `${result.upgraded.name}: ${result.upgraded.from} to ${result.upgraded.to} ${result.upgraded.attribute}` : result.resisted ? `${result.resisted.name} is tougher now` : `${result.item.name} is yours`, {
        description: rose ? `They are now ${rose.rankAfter}!${rose.unlocked.length ? ` Unlocked: ${rose.unlocked.join(", ")}.` : ""}` : `${result.coins.toLocaleString("en-US")} coins left${result.split ? `: ${result.split.earned.toLocaleString("en-US")} earned and ${result.split.boost.toLocaleString("en-US")} from boosting` : ""}`,
        duration: rose ? 9000 : undefined,
      });
      onBought?.(result);
      router.refresh();
    } catch (e) {
      setPhase("idle");
      toast.error(errorMessage(e));
    }
  };

  return (
    <motion.button
      type="button"
      onClick={buy}
      disabled={short > 0}
      aria-label={short > 0 ? `${item.name} costs ${item.cost.toLocaleString("en-US")} coins. You need ${short.toLocaleString("en-US")} more.` : `Buy ${item.name} for ${item.cost.toLocaleString("en-US")} coins`}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.94, y: 1 }}
      transition={{ type: "spring", stiffness: 500, damping: 22 }}
      className={cn(
        "relative inline-flex h-10 min-w-28 items-center justify-center overflow-hidden rounded-md bg-gold px-4 font-bold text-[#0b1437] outline-none focus-visible:ring-3 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground",
        className,
      )}
    >
      <motion.span className="absolute inset-0 bg-[#45d17f]" initial={false} animate={{ scaleX: phase === "bought" ? 1 : 0 }} style={{ originX: 0 }} transition={{ duration: 0.25 }} />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={phase} className="relative flex items-center gap-2" initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -18, opacity: 0 }} transition={{ duration: 0.18 }}>
          {phase === "bought" ? (
            <>
              <Check className="size-4.5" strokeWidth={3} aria-hidden /> Bought
            </>
          ) : phase === "buying" ? (
            <motion.span animate={{ rotateY: 360 }} transition={{ duration: 0.6, repeat: Infinity, ease: "linear" }} className="flex">
              <Coin className="size-6" />
            </motion.span>
          ) : short > 0 ? (
            <span className="num">{short.toLocaleString("en-US")} short</span>
          ) : (
            <>
              <Coin />
              <span className="num">
                {from && "from "}
                {item.cost.toLocaleString("en-US")}
              </span>
            </>
          )}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}
