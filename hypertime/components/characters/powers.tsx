import { ShieldCheck, ShieldHalf, TriangleAlert } from "lucide-react";
import type { CharacterSheet } from "@/lib/characters";
import { immunityLine, resistanceLine, weaknessLine } from "@/lib/powers";
import { abilityLimits } from "@/lib/stats";
import Link from "../link";
import { AskImmunity, EndImmunity } from "./immunity-tools";

/** What hurts them and what does not. Characters from before there were weaknesses have none until their player picks some. */
export function Powers({ character: c, canAsk, staff }: { character: CharacterSheet; canAsk: boolean; staff: boolean }) {
  const { weaknesses, resistances, immunity } = c.powers;
  const held = c.immunityRow;
  const waiting = held && held.status !== "ACTIVE";
  if (weaknesses.length + resistances.length === 0 && !c.mine) return null;
  const crowded = c.abilities.filter((a) => a.type === "PASSIVE").length >= abilityLimits(c.rank.order).PASSIVE;
  const sources = weaknesses.flatMap((w) => (w.kind === "suppress" ? [w.source] : []));
  return (
    <section>
      <h2 className="mb-3 text-3xl">Weaknesses</h2>
      {weaknesses.length === 0 ? (
        <div className="rounded-md border border-gold/60 bg-gold/10 p-4">
          <p>
            Characters can have damage types and weaknesses now, and {c.alias || c.name} has none yet. They can still fight just as before.{" "}
            {!c.droppedAt && (
              <Link href={`/characters/${c.id}/edit`} className="inline-link">
                Add some to the sheet
              </Link>
            )}
          </p>
        </div>
      ) : (
        <ul className="space-y-1.5">
          {weaknesses.map((w, i) => (
            <li key={i} className="flex gap-3 rounded-md bg-card p-4">
              <TriangleAlert className="mt-0.5 size-5 shrink-0 text-crimson-ink" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="block font-semibold">{weaknessLine(w)}</span>
                {w.why && <span className="mt-1 block text-[0.9375rem] text-muted-foreground">{w.why}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(resistances.length > 0 || immunity) && (
        <ul className="mt-1.5 space-y-1.5">
          {resistances.map((r) => (
            <li key={r.type} className="flex gap-3 rounded-md bg-card p-4">
              <ShieldHalf className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
              <span className="font-semibold">{resistanceLine(r)}</span>
            </li>
          ))}
          {immunity && (
            <li className="flex gap-3 rounded-md bg-card p-4">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-gold-ink" aria-hidden />
              <span className="font-semibold">
                {immunityLine(immunity)}.{" "}
                <Link href="/registry" className="inline-link">
                  Registry
                </Link>
              </span>
            </li>
          )}
        </ul>
      )}
      {waiting && c.mine && <p className="mt-3 text-muted-foreground">{held.status === "GRANTED" ? "One moderator has said yes to the immunity you asked for. A second has to agree." : "The moderators have your request for an immunity."}</p>}
      {canAsk && !held && weaknesses.length > 0 && crowded && <p className="mt-3 text-sm text-muted-foreground">An immunity takes the place of a passive ability. To ask for one, edit the sheet and give one up first.</p>}
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
        {canAsk && !held && weaknesses.length > 0 && !crowded && <AskImmunity character={{ id: c.id, name: c.alias || c.name }} sources={sources} weakTypes={weaknesses.flatMap((w) => (w.kind === "broad" ? [w.type] : []))} />}
        {held && (held.status === "ACTIVE" ? c.mine || staff : c.mine) && <EndImmunity id={held.id} active={held.status === "ACTIVE"} mine={c.mine} name={c.alias || c.name} />}
      </div>
    </section>
  );
}
