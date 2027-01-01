import { ArrowRight, Check, X } from "lucide-react";
import Link from "@/components/link";
import { ATTRIBUTES } from "@/lib/attributes";
import type { Queue } from "@/lib/moderation-queue";
import { abilityNotes, sentences } from "@/lib/ability-text";
import { DAMAGE, weaknessLine, type Weakness } from "@/lib/powers";
import { describeAbility, diffSheet, savedSheet, toSheet, type SheetAbility, type SheetResistance } from "@/lib/sheet-diff";
import { rangeWords } from "@/lib/npcs/limits";
import { suggestion } from "@/lib/scale/canon";
import { isRestraint, PLAIN_SCALE, RESTRAINTS, SCALE, scaleName } from "@/lib/scale/rules";
import { calculateTotal } from "@/lib/stats";
import { teamLine } from "@/lib/teams";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { RankBadge } from "../rank-badge";
import { ScaleBadge } from "../scale/badge";
import { SetScale } from "../scale/section";
import { Story } from "../story";

const MARK = {
  added: { label: "New", className: "bg-[#0f7a41] text-white" },
  changed: { label: "Changed", className: "bg-gold text-[#0b1437]" },
  removed: { label: "Removed", className: "bg-crimson text-white" },
  same: null,
};
const Mark = ({ kind }: { kind: keyof typeof MARK }) => {
  const mark = MARK[kind];
  return mark && <span className={cn("rounded-sm px-1.5 py-0.5 text-xs font-bold", mark.className)}>{mark.label}</span>;
};

const inFull = (a: SheetAbility) => sentences([describeAbility(a), ...abilityNotes(a)]);
const weaknessText = (w: Weakness) => `${weaknessLine(w)}${w.why ? `. ${w.why}` : ""}`;
const resistanceText = (r: SheetResistance | null) => (r ? `Resists ${DAMAGE[r.type].label.toLowerCase()} damage${r.origin === "gear" ? ", thanks to gear" : ""}` : "No resistance");

/** A character sheet laid out for review. On a resubmission, everything that moved is marked. */
export function SheetReview({ character, strength, admin = false }: { /** Admins can give every scale there is. */ admin?: boolean; character: Queue["characters"][number]; /** NPCs only: what their player may give them. */ strength?: Pick<Queue["npcs"][number], "range" | "fits"> & { of: Queue["npcs"][number]["strongest"] } }) {
  const now = toSheet(character);
  const before = savedSheet(character.reviewedSheet);
  const diff = diffSheet(before, now);
  const usual = suggestion(character);
  const top = Math.max(...diff.stats.flatMap((s) => [s.before, s.after]));
  const total = calculateTotal(now.stats);
  const totalBefore = before ? calculateTotal(before.stats) : total;

  return (
    <div className="space-y-8">
      <div className="flex gap-5">
        <Portrait src={character.portraitUrl} name={character.name} className="w-28 shrink-0 sm:w-36" sizes="144px" />
        <div className="min-w-0">
          <h2 className="display text-4xl [overflow-wrap:anywhere] sm:text-5xl">
            <Link href={`/characters/${character.id}`} className="hover:underline">
              {character.alias || character.name}
            </Link>
          </h2>
          <p className="mt-2 text-muted-foreground">
            {[character.alias && character.name, character.species].filter(Boolean).join(", ")}
            {(character.alias || character.species) && ". "}{strength ? "An NPC of" : "Played by"}{" "}
            <Link href={`/u/${character.user.username}`} className="font-bold text-foreground hover:underline">
              {character.user.username}
            </Link>
            {character.memberships.length > 0 && `, with ${teamLine(character.memberships.map((m) => m.faction.name))}`}.
          </p>
          {strength ? (
            <p className={cn("mt-3 flex items-start gap-2", !strength.fits && "font-bold")} data-testid="npc-strength">
              {strength.fits ? <Check className="mt-0.5 size-5 shrink-0 text-good" aria-hidden /> : <X className="mt-0.5 size-5 shrink-0 text-crimson-ink" aria-hidden />}
              <span>
                {total} points.{" "}
                {strength.of && strength.range ? (
                  <>
                    {strength.fits ? "That fits" : "That does not fit"}: {character.user.username}&rsquo;s strongest character,{" "}
                    <Link href={`/characters/${strength.of.id}`} className="inline-link">
                      {strength.of.name}
                    </Link>
                    , has {strength.of.total}, so it can be {rangeWords(strength.range)}.
                  </>
                ) : (
                  `${character.user.username} has no approved character any more.`
                )}
              </span>
            </p>
          ) : (
            <p className="mt-3">{character.kind === "CANON" ? "A canon character, from DC." : character.tokenSpent ? "An original character. It used one OC token." : "An original character, in their player’s free place."}</p>
          )}
          <p className="mt-1.5 font-semibold">{diff.resubmitted ? "Resubmitted. Changes since the last review are marked." : "First submission."}</p>
          {character.lastRequest && <p className="mt-2 text-muted-foreground">Asked for last time: <span className="text-foreground">{character.lastRequest}</span></p>}
        </div>
      </div>

      {diff.text.length > 0 && (
        <dl className="space-y-1.5">
          {diff.text.map((t) => (
            <div key={t.label} className="flex flex-wrap items-center gap-x-3">
              <dt className="w-20 text-muted-foreground">{t.label}</dt>
              <dd className="flex flex-wrap items-center gap-2.5">
                <del className="text-crimson-ink">{t.before || "empty"}</del> <ArrowRight className="size-4 shrink-0" aria-label="to" /> <ins className="font-bold text-good no-underline">{t.after || "empty"}</ins>
              </dd>
            </div>
          ))}
        </dl>
      )}

      <section>
        <div className="mb-3 flex items-center gap-4">
          <h3 className="text-2xl">Stats</h3>
          {character.stats && <RankBadge rank={character.stats.rank} />}
        </div>
        <table className="w-full max-w-xl">
          <thead className="sr-only">
            <tr>
              <th>Attribute</th>
              <th>Share</th>
              <th>Before</th>
              <th>Now</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {diff.stats.map((s) => {
              const change = s.after - s.before;
              return (
                <tr key={s.key}>
                  <th scope="row" className="w-28 py-1 text-left font-semibold">
                    {s.label}
                  </th>
                  <td className="py-1">
                    <span className="relative block h-3.5 bg-foreground/12" aria-hidden>
                      <span className="absolute inset-y-0 left-0" style={{ width: `${(s.after / top) * 100}%`, background: ATTRIBUTES[s.key].color }} />
                      {change !== 0 && <span className="absolute -inset-y-1 w-0.75 bg-foreground" style={{ left: `${(s.before / top) * 100}%` }} />}
                    </span>
                  </td>
                  <td className="num w-12 py-1 text-right text-muted-foreground">{change !== 0 && s.before}</td>
                  <td className="num w-12 py-1 text-right text-lg font-extrabold">{s.after}</td>
                  <td className={cn("num w-14 py-1 text-right font-bold", change > 0 ? "text-good" : "text-crimson-ink")}>{change !== 0 && `${change > 0 ? "+" : "−"}${Math.abs(change)}`}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t">
              <th scope="row" className="pt-2 text-left font-semibold">
                Total
              </th>
              <td />
              <td className="num pt-2 text-right text-muted-foreground">{total !== totalBefore && totalBefore}</td>
              <td className="num pt-2 text-right text-lg font-extrabold">{total}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </section>

      <section data-testid="review-scale">
        <h3 className="mb-3 flex items-center gap-3 text-2xl">Scale {diff.resubmitted && (diff.scaleFrom !== null || diff.restraintFrom !== null) && <Mark kind="changed" />}</h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {diff.scaleFrom !== null && (
            <>
              <ScaleBadge scale={diff.scaleFrom} /> <ArrowRight className="size-4 shrink-0" aria-label="to" />
            </>
          )}
          <ScaleBadge scale={now.scale ?? PLAIN_SCALE} />
          {character.stats && (
            <SetScale
              key={`${character.stats.scale}-${character.restraint}`}
              label="Set another one"
              c={{ id: character.id, name: character.alias || character.name, scale: character.stats.scale, restraint: isRestraint(character.restraint) ? character.restraint : null, usual }}
              admin={admin}
            />
          )}
        </div>
        <p className={cn("mt-2", usual && Math.abs(usual.scale - (now.scale ?? PLAIN_SCALE)) >= SCALE.underdog && "font-bold")}>
          {usual ? (usual.scale === now.scale ? `That is where ${usual.as} usually stands.` : `${usual.as} usually stands at ${scaleName(usual.scale)}.`) : "Nobody by this name is on the built-in list, so go by their story."}
          {character.restraint && isRestraint(character.restraint) && ` ${RESTRAINTS[character.restraint].label}.`}
        </p>
        {character.scaleAsk !== null && character.scaleAsk !== character.stats?.scale && <p className="mt-1">They asked for {scaleName(character.scaleAsk)}.</p>}
      </section>

      <section>
        <h3 className="mb-3 text-2xl">Abilities</h3>
        {diff.abilities.length === 0 && <p className="text-muted-foreground">None.</p>}
        <ul className="space-y-1.5">
          {diff.abilities.map(({ change, now: a, was, key }) => {
            const shown = (a ?? was)!;
            return (
              <li key={key} className={cn("rounded-md bg-card px-4 py-3", change === "removed" && "opacity-70")}>
                <p className="flex flex-wrap items-center gap-2.5">
                  <span className={cn("text-lg font-bold", change === "removed" && "line-through")}>{shown.name}</span>
                  <Mark kind={change} />
                </p>
                <p className="font-semibold text-gold-ink">{inFull(shown)}</p>
                <p className="mt-1 text-muted-foreground">{shown.description}</p>
                {change === "changed" && was && (
                  <p className="mt-2 border-t pt-2 text-sm text-muted-foreground">
                    Before: {was.name !== shown.name && `${was.name}. `}
                    {inFull(was)}. {was.description !== shown.description && was.description}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 className="mb-3 flex items-center gap-3 text-2xl">Weaknesses {diff.resubmitted && (diff.weaknessesChanged || diff.resistanceChanged) && <Mark kind="changed" />}</h3>
        <ul className="space-y-1.5 [overflow-wrap:anywhere]">
          {now.weaknesses.length === 0 && <li className="text-muted-foreground">None. This sheet is from before characters had them.</li>}
          {now.weaknesses.map((w, i) => (
            <li key={i} className="rounded-md bg-card px-4 py-3">
              {weaknessText(w)}
            </li>
          ))}
          <li className="rounded-md bg-card px-4 py-3">{resistanceText(now.resistance)}</li>
        </ul>
        {before && (diff.weaknessesChanged || diff.resistanceChanged) && (
          <p className="mt-2 text-sm text-muted-foreground">Before: {sentences([...before.weaknesses.map(weaknessText), resistanceText(before.resistance)])}.</p>
        )}
        {character.weakTo !== null && diff.weaknessesChanged && <p className="mt-2 font-semibold">Approving this uses up their one change of weakness.</p>}
      </section>

      <section>
        <h3 className="mb-3 flex items-center gap-3 text-2xl">
          Backstory {diff.backstoryChanged && <Mark kind="changed" />}
        </h3>
        <Story>{now.backstory}</Story>
        {diff.backstoryChanged && before && (
          <details className="mt-5 rounded-md bg-card p-4">
            <summary className="cursor-pointer font-bold">Read the last version</summary>
            <Story className="mt-4">{before.backstory}</Story>
          </details>
        )}
      </section>
    </div>
  );
}
