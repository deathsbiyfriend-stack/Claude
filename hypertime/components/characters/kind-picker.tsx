"use client";
import Link from "@/components/link";
import type { Allowance } from "@/lib/characters";
import { RULES } from "@/lib/rules";
import { CanonSlots } from "./canon-slots";

type Kind = "CANON" | "ORIGINAL";

/** Why this kind of character cannot be sent in right now, or null if it can. The server checks again. */
export function whyNot(kind: Kind | undefined, { canon, slots, freeOriginals, tokens, lent }: Allowance): string | null {
  if (!kind) return "Choose canon or original first.";
  if (kind === "ORIGINAL") return freeOriginals > 0 || lent > 0 || tokens > 0 ? null : "Your free original is taken, so another one needs an OC token.";
  if (canon < slots || lent > 0) return null;
  return slots < RULES.canonMax ? `All ${slots} of your canon slots are taken.` : `You already have ${slots} canon characters, which is the most anyone can have.`;
}

export function KindPicker({ value, onChange, allowed, blocked, current, error }: { value: Kind | undefined; onChange: (kind: Kind) => void; allowed: Allowance; blocked: string | null; current?: Kind; error?: string }) {
  const boost = `${allowed.lent} booster ${allowed.lent === 1 ? "place" : "places"}`;
  const options: { kind: Kind; title: string; about: string; left: string }[] = [
    { kind: "CANON", title: "Canon", about: "Someone from DC, such as Batman or Lucifer Morningstar.", left: `${Math.max(0, allowed.slots - allowed.canon)} of your ${allowed.slots} slots open${allowed.lent > 0 ? `, and ${boost}` : ""}` },
    { kind: "ORIGINAL", title: "Original", about: "Someone you made up. Have as many as you like.", left: allowed.freeOriginals > 0 ? "Your free one is open" : allowed.lent > 0 ? `Uses 1 of your ${boost}` : `Uses 1 OC token. You have ${allowed.tokens}` },
  ];
  return (
    <fieldset aria-describedby={error ? "kind-error" : undefined}>
      <legend className="mb-2 text-base font-bold">Are they canon or original?</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.kind} className={`cursor-pointer rounded-md border-2 px-4 py-3 hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60 ${error ? "border-destructive" : "border-input"}`}>
            <input type="radio" name="kind" className="sr-only" checked={value === o.kind} onChange={() => onChange(o.kind)} />
            <span className="block text-xl font-extrabold [font-stretch:80%]">{o.title}</span>
            <span className="block text-muted-foreground">{o.about}</span>
            <span className="mt-1.5 block font-semibold">{current === o.kind && !blocked ? "What they are now" : o.left}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id="kind-error" role="alert" className="mt-2 font-semibold text-destructive">
          {error}
        </p>
      )}
      {value === "CANON" && !current && <CanonSlots allowed={allowed} className="mt-3" />}
      {value === "CANON" && !current && !blocked && allowed.accepted < RULES.canonTryouts && (
        <p className="mt-3" role="status">
          <strong>Try out first.</strong> Before you send this sheet in, post a writing sample in the tryout channel on our Discord server.{" "}
          <Link href="/rules#characters" className="inline-link">
            How tryouts work
          </Link>
        </p>
      )}
      {value && blocked && (
        <p className="mt-3" role="status">
          <strong>{blocked}</strong>{" "}
          {value === "ORIGINAL" || allowed.slots < RULES.canonMax ? (
            <>
              You can write the sheet now, and{" "}
              <Link href="/shop" className="inline-link">
                {value === "ORIGINAL" ? "buy a token" : "buy another slot"}
              </Link>{" "}
              before you send it.
            </>
          ) : (
            "You can still make original characters."
          )}
        </p>
      )}
    </fieldset>
  );
}
