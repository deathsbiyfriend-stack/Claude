/** The strands that flow along the line. Drawn over two lengths that match end to end, so that moving by one never shows a seam. */
const STRANDS = [
  { reach: 46, turns: 1, start: 0, width: 1.4, opacity: 0.42 },
  { reach: 34, turns: 2, start: 1.9, width: 1, opacity: 0.34 },
  { reach: 40, turns: 1, start: 3.4, width: 1, opacity: 0.26 },
  { reach: 22, turns: 3, start: 0.8, width: 1.6, opacity: 0.3 },
  { reach: 28, turns: 2, start: 4.6, width: 0.8, opacity: 0.4 },
].map(({ reach, turns, start, ...look }) => {
  const at = (y: number) => (50 + reach * Math.sin((y / 100) * turns * Math.PI * 2 + start)).toFixed(1);
  return { ...look, d: `M${at(0)} 0${Array.from({ length: 80 }, (_, i) => `L${at((i + 1) * 2.5)} ${(i + 1) * 2.5}`).join("")}` };
});

export function Strands() {
  return (
    <svg viewBox="0 0 100 200" preserveAspectRatio="none" aria-hidden>
      {STRANDS.map((s) => (
        <path key={s.d} d={s.d} fill="none" stroke="currentColor" strokeWidth={s.width} opacity={s.opacity} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

/** Where they come from: apart at the top, and one line at the bottom. `to` is where that line is, out of a hundred. */
export function Source({ to, className }: { to: number; className?: string }) {
  const from = [-6, 3, 11, 20, 31, 40, 52, 63, 70, 81, 90, 98, 107];
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`ts-source ${className ?? ""}`} aria-hidden>
      {from.map((x, i) => {
        const d = `M${x} 0C${x + (i % 2 ? 5 : -4)} ${42 + (i % 3) * 9} ${to} ${38 + (i % 4) * 8} ${to} 100`;
        return (
          <g key={x}>
            <path d={d} strokeWidth={i % 3 === 0 ? 1.8 : 1} opacity={0.2 + (i % 4) * 0.08} />
            {i % 2 === 0 && <path d={d} className="run" strokeWidth={2.2} opacity={0.7} style={{ animationDelay: `${-i * 0.7}s`, animationDuration: `${4.5 + (i % 5)}s` }} />}
          </g>
        );
      })}
    </svg>
  );
}
