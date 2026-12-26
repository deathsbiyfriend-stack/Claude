"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ATTRIBUTE_KEYS, ATTRIBUTE_LIST, type AttributeKey, type StatBlock } from "@/lib/attributes";
import { api, useRequest } from "@/lib/client";
import { RULES } from "@/lib/rules";
import { calculateTotal, getRank, maxHp } from "@/lib/stats";
import { FormError } from "../field";
import { RankBadge } from "../rank-badge";
import { useRanks } from "../ranks-context";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";

const MAX = 9999;
const asText = (stats: StatBlock) => Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, String(stats[k])])) as Record<AttributeKey, string>;

/** Admins only. Players are held to a point cap; this is how someone gets past it. */
export function SetAttributes({ character }: { character: { id: string; name: string; stats: StatBlock; fighting: boolean } }) {
  const router = useRouter();
  const ranks = useRanks();
  const { run, pending, error } = useRequest();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => asText(character.stats));
  const stats = Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, Number(text[k])])) as StatBlock;
  const valid = ATTRIBUTE_KEYS.every((k) => text[k] !== "" && Number.isInteger(stats[k]) && stats[k] >= RULES.attributeMin && stats[k] <= MAX);
  const total = valid ? calculateTotal(stats) : 0;
  const rank = getRank(total, ranks);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setText(asText(character.stats));
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="gold">Set attributes</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Set {character.name}&rsquo;s attributes</DialogTitle>
        <DialogDescription>Only admins can do this. It skips the point limit and the moderators, and it goes in the log.</DialogDescription>
        {character.fighting ? (
          <p className="font-semibold">{character.name} is in a fight. Finish it, or end it from the thread, then come back.</p>
        ) : (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await api(`/api/admin/characters/${character.id}/stats`, { method: "PUT", json: stats });
                toast.success(`${character.name} now has ${total} points`);
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {ATTRIBUTE_LIST.map(({ key, label, color }) => (
                <label key={key} className="block">
                  <span className="mb-1 flex items-center gap-2 font-semibold">
                    <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: color }} aria-hidden />
                    {label}
                  </span>
                  <Input type="number" inputMode="numeric" min={RULES.attributeMin} max={MAX} step={1} required value={text[key]} onChange={(e) => setText({ ...text, [key]: e.target.value })} className="num !text-lg font-extrabold" />
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button type="button" variant="outline" onClick={() => setText(asText(Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, RULES.unbeatable])) as StatBlock))}>
                Make unbeatable
              </Button>
              <span className="text-sm text-muted-foreground">Sets all six to {RULES.unbeatable}.</span>
            </div>
            <FormError>{error}</FormError>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
              {valid ? (
                <p className="flex flex-wrap items-center gap-3">
                  <span className="num font-bold">{total} points</span>
                  <span className="num font-bold">{maxHp(stats, rank)} HP</span>
                  <RankBadge rank={rank.rankName} />
                </p>
              ) : (
                <p className="text-sm font-semibold text-destructive">
                  Use whole numbers from {RULES.attributeMin} to {MAX}.
                </p>
              )}
              <Button type="submit" disabled={pending || !valid}>
                Save attributes
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
