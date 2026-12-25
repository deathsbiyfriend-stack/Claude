"use client";
import { useEffect, useState } from "react";

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31_536_000], ["month", 2_592_000], ["week", 604_800], ["day", 86_400], ["hour", 3600], ["minute", 60]];
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function describe(date: Date) {
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  for (const [unit, size] of STEPS) if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  return "just now";
}

export function TimeAgo({ date, className }: { date: Date | string; className?: string }) {
  const value = new Date(date);
  const [text, setText] = useState(() => describe(value));
  const time = value.getTime();
  useEffect(() => {
    const update = () => setText(describe(new Date(time)));
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, [time]);
  // The server and the browser can land on either side of a minute, so the text may differ by one.
  return (
    <time dateTime={value.toISOString()} title={`${value.toISOString().slice(0, 16).replace("T", " ")} UTC`} className={className} suppressHydrationWarning>
      {text}
    </time>
  );
}
