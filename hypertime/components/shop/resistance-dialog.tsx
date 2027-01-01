"use client";
import { useState } from "react";
import { cannotResist, DAMAGE, DAMAGE_KEYS, ORIGIN_KEYS, ORIGINS, resistanceLine, type DamageType, type Origin, type Resistance } from "@/lib/powers";
import { priceAtRank } from "@/lib/pricing";
import { Portrait } from "../avatar";
import { Field, selectClass } from "../field";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { BuyButton } from "./buy-button";
import { StrengthNote } from "./strength-note";

export type Defender = { id: string; name: string; portraitUrl: string | null; fighting: boolean; rankOrder: number; resistances: Resistance[]; weakTypes: DamageType[] };

/** Buying a second resistance, or raising the only one to major. The price follows the character's rank. */
export function ResistanceButton({ item, coins, characters }: { item: { id: string; name: string; description: string; cost: number; value: number }; coins: number; characters: Defender[] }) {
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(characters[0]?.id ?? "");
  const character = characters.find((c) => c.id === who) ?? characters[0];
  const free = DAMAGE_KEYS.filter((k) => character && !character.weakTypes.includes(k) && !character.resistances.some((r) => r.type === k));
  const [chosen, setChosen] = useState<DamageType | null>(null);
  const [origin, setOrigin] = useState<Origin>("innate");
  if (!character) return <p className="text-sm text-muted-foreground">Needs an approved character</p>;
  const type = chosen && free.includes(chosen) ? chosen : free[0];
  const problem = character.fighting ? `${character.name} has to finish their fight first` : cannotResist(character.resistances, item.value);
  const after: Resistance = item.value === 2 ? { ...character.resistances[0], tier: "major" } : { type, tier: "minor", origin, from: "shop" };

  return (
    <>
      <BuyButton item={item} coins={Infinity} onOpen={() => setOpen(true)} from />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogTitle className="text-2xl">{item.name}</DialogTitle>
          <DialogDescription>{item.description} It costs more for higher ranks.</DialogDescription>
          {characters.length > 1 && (
            <fieldset>
              <legend className="mb-2 font-bold">Who is it for?</legend>
              <div className="flex flex-wrap gap-2">
                {characters.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-md border border-input py-1.5 pr-4 pl-1.5 font-semibold hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
                    <input type="radio" name="defender" className="sr-only" checked={c.id === character.id} onChange={() => setWho(c.id)} />
                    <Portrait src={c.portraitUrl} name={c.name} className="w-8" sizes="32px" />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {!problem && item.value === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="buy-resist-type" label="Damage type" hint={DAMAGE[type].does}>
                <select id="buy-resist-type" value={type} onChange={(e) => setChosen(e.target.value as DamageType)} className={selectClass} aria-describedby="buy-resist-type-note">
                  {free.map((k) => (
                    <option key={k} value={k}>
                      {DAMAGE[k].label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="buy-resist-origin" label="Comes from" hint={ORIGINS[origin].does}>
                <select id="buy-resist-origin" value={origin} onChange={(e) => setOrigin(e.target.value as Origin)} className={selectClass} aria-describedby="buy-resist-origin-note">
                  {ORIGIN_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {ORIGINS[k].label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
            {problem ? (
              <p className="font-semibold">{problem}.</p>
            ) : (
              <>
                <p className="min-w-0 flex-1 basis-52 font-semibold">{resistanceLine(after)}</p>
                <BuyButton item={{ ...item, cost: priceAtRank(item.cost, character.rankOrder) }} coins={coins} body={{ characterId: character.id, damageType: type, origin }} onBought={() => setOpen(false)} />
              </>
            )}
          </div>
          {!problem && <StrengthNote className="text-sm text-muted-foreground" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
