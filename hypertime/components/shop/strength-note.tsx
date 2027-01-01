"use client";
import { Coin } from "../coins";
import { useViewer } from "../viewer-context";

/** Next to anything that makes a character stronger: how many coins count there. Nothing for somebody whose coins are all alike. */
export function StrengthNote({ what = "this", className }: { what?: string; className?: string }) {
  const split = useViewer()?.split;
  if (!split) return null;
  return (
    <p className={className}>
      You have <Coin className="mb-0.5 inline size-4" /> <b className="num">{split.earned.toLocaleString("en-US")}</b> for {what}. Your other <Coin boost className="mb-0.5 inline size-4" /> <b className="num">{split.boost.toLocaleString("en-US")}</b> came with your boost, and those buy everything except ranks, training, resistances and healing.
    </p>
  );
}
