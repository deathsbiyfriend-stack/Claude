import { ATTRIBUTES } from "@/lib/attributes";
import type { HealChange, Mended, SupportLog } from "@/lib/mending";
import { RULES } from "@/lib/rules";
import { mendedLines, stoppedBy } from "@/lib/support-words";
import { gapTitle } from "@/lib/scale/words";
import type { AttackLog } from "@/lib/stats";
import { SUPPORT } from "@/lib/support";
import { cn } from "@/lib/utils";

function Part({ value, label, sign, tone }: { value: string | number; label: string; sign?: string; tone?: "good" | "bad" }) {
  return (
    <span data-term className="flex items-baseline gap-2.5">
      {sign && <span className="text-xl text-muted-foreground">{sign}</span>}
      <span>
        <span className={cn("num block text-2xl leading-none font-extrabold", tone === "good" ? "text-good" : tone === "bad" && "text-crimson-ink")}>{value}</span>
        <span className="block text-sm text-muted-foreground">{label}</span>
      </span>
    </span>
  );
}
const times = (n: number) => Number(n.toFixed(2));
const Changes = ({ changes }: { changes: HealChange[] }) => changes.map((c) => <Part key={c.label} sign="×" value={times(c.by)} label={c.label} tone={c.by > 1 ? "good" : "bad"} />);

/** How far up their bar somebody is, with what they got on top of it in green. */
function Bar({ m }: { m: Mended }) {
  const { hp, maxHp, hpBefore, name } = m.target;
  return (
    <div>
      <p className="flex justify-between gap-3 text-sm">
        <span className="truncate font-bold">{name}</span>
        <span className="num whitespace-nowrap">
          {hp} / {maxHp} HP
        </span>
      </p>
      <div className="mt-1 flex h-2.5 overflow-hidden bg-foreground/15">
        <div className="h-full bg-crimson" style={{ width: `${(Math.min(hp, hpBefore) / maxHp) * 100}%` }} />
        {hp > hpBefore && <div data-grow className="h-full origin-left bg-good" style={{ width: `${((hp - hpBefore) / maxHp) * 100}%` }} />}
      </div>
    </div>
  );
}

/** A support move with its working shown: what it was worth, and then what each of them got. */
export function SupportWorking({ s, className }: { s: SupportLog; className?: string }) {
  const flat = s.kind === "cleanse";
  const given = s.paid > 0 ? Math.floor(s.paid * RULES.sacrificeArrives) : 0;
  return (
    <div className={cn("space-y-4", className)} data-testid="support-log">
      {s.stopped ? (
        <p data-event className="font-bold text-crimson-ink">
          {stoppedBy(s)} The turn is gone, and nothing happens.
        </p>
      ) : (
        !flat && (
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <Part value={s.attributeValue} label={ATTRIBUTES[s.attribute].label} />
            <Part sign="+" value={s.attackBonus} label="Rank" />
            {s.power > 0 && <Part sign="+" value={s.power} label="Ability power" />}
            {s.share !== 1 && <Part sign="×" value={times(s.share)} label={SUPPORT[s.kind].label} />}
            <Changes changes={s.changes} />
            {given > 0 && <Part sign="+" value={given} label={`From ${s.paid} HP given up`} tone="good" />}
            <Part sign="=" value={s.strength} label={s.haven ? "HP a round" : s.guard ? "Off the hit" : s.kind === "shield" ? "Shield" : s.kind === "regrow" ? "HP a turn" : "HP"} tone="good" />
          </div>
        )
      )}
      {s.haven && (
        <p data-event className="rounded-md bg-good/12 px-4 py-3">
          <strong className="text-good">{s.haven.name}</strong> is open for {s.haven.turns} {s.haven.turns === 1 ? "round" : "rounds"}. Everybody on that side who is standing gets HP back when a round begins.
        </p>
      )}
      {s.guard && (
        <p data-event className="rounded-md bg-shield/12 px-4 py-3">
          For {s.guard.turns} {s.guard.turns === 1 ? "turn" : "turns"}, the next hit meant for <strong>{s.guard.name}</strong> lands on them instead, with {s.guard.less} taken off.
        </p>
      )}
      {!s.guard && s.on.length > 0 && (
        <ul className={cn("grid grid-cols-1 gap-2", s.on.length > 1 && "sm:grid-cols-2")}>
          {s.on.map((m) => (
            <li key={m.target.characterId} className="rounded-md bg-card p-4">
              <div className="flex items-end justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <Bar m={m} />
                </div>
                {m.healed > 0 && (
                  <span data-mend className="display num text-4xl leading-none text-good">
                    +{m.healed}
                  </span>
                )}
              </div>
              {m.changes.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                  <Changes changes={m.changes} />
                </div>
              )}
              {mendedLines(m).map((line) => (
                <p key={line} data-event className="mt-2 text-sm font-semibold">
                  {line}
                </p>
              ))}
              {m.healed === 0 && m.gave.length === 0 && m.removed.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing changes for them.</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What a shield took of a hit, and what came back out of it. */
export function Softened({ hit }: { hit: { shielded?: number; returned?: number; less?: number; attack?: AttackLog | null } }) {
  const parts = [hit.less ? `${hit.less} taken off by a bodyguard` : null, hit.shielded ? `${hit.shielded} of it on the shield` : null].filter(Boolean);
  const size = hit.attack?.gap && gapTitle(hit.attack.gap);
  return (
    <>
      {size && <span className={cn("block text-sm font-bold", hit.attack?.gap?.way ? "text-gold-ink" : hit.attack?.gap?.allOut ? "text-crimson-ink" : "text-foreground/75")}>{size}</span>}
      {parts.length > 0 && <span className="block text-sm font-semibold text-shield">{parts.join(", ")}</span>}
      {(hit.returned ?? 0) > 0 && <span className="block text-sm font-semibold text-good">+{hit.returned} HP came back out of it</span>}
    </>
  );
}
