"use client";
import Link from "next/link";
import type { Allowance } from "@/lib/characters";
import { RULES } from "@/lib/rules";

type Kind = "CANON" | "ORIGINAL";

/** Why this kind of character cannot be sent in right now, or null if it can. The server checks again. */
export function whyNot(kind: Kind, { canon, slots, tokens }: Allowance): string | null {
  if (kind === "ORIGINAL") return tokens > 0 ? null : "You need an OC token to send in an original character.";
  if (canon < slots) return null;
  return slots < RULES.canonMax ? `All ${slots} of your canon slots are taken.` : `You already have ${slots} canon characters, which is the most anyone can have.`;
}

export function KindPicker({ value, onChange, allowed, blocked, current }: { value: Kind; onChange: (kind: Kind) => void; allowed: Allowance; blocked: string | null; current?: Kind }) {
  const options: { kind: Kind; title: string; about: string; left: string }[] = [
    { kind: "CANON", title: "Canon", about: "Someone from DC, such as Batman or Lucifer Morningstar.", left: `${Math.max(0, allowed.slots - allowed.canon)} of ${allowed.slots} slots free` },
    { kind: "ORIGINAL", title: "Original", about: "Someone you made up. Have as many as you like.", left: `Uses 1 OC token. You have ${allowed.tokens}` },
  ];
  return (
    <fieldset>
      <legend className="mb-2 text-base font-bold">Who are they?</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.kind} className="cursor-pointer rounded-md border-2 border-input px-4 py-3 hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
            <input type="radio" name="kind" className="sr-only" checked={value === o.kind} onChange={() => onChange(o.kind)} />
            <span className="block text-xl font-extrabold [font-stretch:80%]">{o.title}</span>
            <span className="block text-muted-foreground">{o.about}</span>
            <span className="mt-1.5 block font-semibold">{current === o.kind ? "What they are now" : o.left}</span>
          </label>
        ))}
      </div>
      {blocked && (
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
