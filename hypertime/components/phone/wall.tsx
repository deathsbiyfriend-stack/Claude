import type { Wall as Kind } from "@/lib/phone/skins";

/** The wallpapers that come with the phones. All of them are drawn here, in the colours of whoever holds the phone. */

/** The same numbers every time, on the server and in the browser. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const fixed = (n: number) => Math.round(n * 10) / 10;

/** Every version of history at once: strands that run apart, meet in one place, and run apart again. */
const STRANDS = (() => {
  const r = seeded(52);
  return Array.from({ length: 26 }, (_, i) => {
    const [from, to] = [fixed(-60 + i * 21 + r() * 26), fixed(480 - i * 19 + r() * 30)];
    const [x, y] = [fixed(196 + (r() - 0.5) * 26), fixed(352 + (r() - 0.5) * 40)];
    return { d: `M${from} 860C${fixed(from + 40)} ${fixed(640 - r() * 60)} ${fixed(x - 30 + r() * 60)} ${y + 130} ${x} ${y}S${fixed(to - 30)} ${fixed(150 - r() * 60)} ${to} -20`, w: fixed(0.6 + r() * 2.2), o: fixed(0.25 + r() * 0.65), late: i % 3 };
  });
})();
const SKYLINE = (() => {
  const r = seeded(1939);
  let x = -6;
  let d = "M0 860";
  while (x < 400) {
    const [w, h] = [18 + r() * 34, 560 + r() * 150];
    const top = r() > 0.6;
    d += `L${fixed(x)} ${fixed(h)}${top ? `L${fixed(x + w / 2)} ${fixed(h - 26 - r() * 30)}` : ""}L${fixed(x + w)} ${fixed(h)}`;
    x += w;
  }
  return `${d}L400 860Z`;
})();
const WINDOWS = (() => {
  const r = seeded(27);
  return Array.from({ length: 46 }, () => ({ x: fixed(r() * 384), y: fixed(690 + r() * 160) }));
})();
const FACETS = (() => {
  const r = seeded(1938);
  const cols = 5;
  const rows = 9;
  const at = (c: number, w: number) => [fixed((c * 390) / (cols - 1) + (c === 0 || c === cols - 1 ? 0 : (r() - 0.5) * 60)), fixed((w * 860) / (rows - 1) + (w === 0 || w === rows - 1 ? 0 : (r() - 0.5) * 60))];
  const grid = Array.from({ length: rows }, (_, w) => Array.from({ length: cols }, (_, c) => at(c, w)));
  const out: { p: string; o: number; two: boolean }[] = [];
  for (let w = 0; w < rows - 1; w++)
    for (let c = 0; c < cols - 1; c++) {
      const [a, b, d, e] = [grid[w][c], grid[w][c + 1], grid[w + 1][c], grid[w + 1][c + 1]];
      out.push({ p: `${a} ${b} ${d}`, o: fixed(r() * 0.5 + 0.05), two: r() > 0.72 }, { p: `${b} ${e} ${d}`, o: fixed(r() * 0.5 + 0.05), two: r() > 0.8 });
    }
  return out;
})();
const BUBBLES = (() => {
  const r = seeded(77);
  return Array.from({ length: 22 }, () => ({ x: fixed(r() * 390), y: fixed(r() * 860), r: fixed(1.5 + r() * 9) }));
})();
const DOTS = (() => {
  // Halftone: rows of dots that shrink towards the light.
  const out: { x: number; y: number; r: number }[] = [];
  for (let row = 0; row < 38; row++) for (let col = 0; col < 18; col++) out.push({ x: col * 23 + (row % 2) * 11.5, y: row * 23, r: fixed(Math.max(0, 9.5 - Math.hypot(col * 23 - 320, row * 23 - 90) / 62)) });
  return out.filter((d) => d.r > 0.6);
})();

const Sheet = ({ children, id }: { children: React.ReactNode; id?: string }) => (
  <svg viewBox="0 0 390 860" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" data-wall={id}>
    {children}
  </svg>
);

export function Wall({ kind }: { kind: Kind }) {
  const a = "var(--p-a)";
  const b = "var(--p-b)";
  switch (kind) {
    case "strands":
      return (
        <Sheet id={kind}>
          <defs>
            <linearGradient id="ph-strand" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor={b} />
              <stop offset="0.5" stopColor="var(--p-ink)" />
              <stop offset="1" stopColor={a} />
            </linearGradient>
            <radialGradient id="ph-knot" cx="50%" cy="41%" r="46%">
              <stop offset="0" stopColor={a} stopOpacity="0.55" />
              <stop offset="1" stopColor={a} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="390" height="860" fill="url(#ph-knot)" />
          {[0, 1, 2].map((late) => (
            <g key={late} className="ph-drift" style={{ animationDelay: `${late * -7}s` }}>
              {STRANDS.filter((s) => s.late === late).map((s) => (
                <path key={s.d} d={s.d} fill="none" stroke="url(#ph-strand)" strokeWidth={s.w} opacity={s.o} strokeLinecap="round" />
              ))}
            </g>
          ))}
        </Sheet>
      );
    case "bullet":
      return (
        <Sheet id={kind}>
          <rect width="390" height="860" fill={`color-mix(in oklab, ${a} 88%, black)`} className="ph-soft" />
          {DOTS.map((d) => (
            <circle key={`${d.x} ${d.y}`} cx={d.x} cy={d.y} r={d.r} fill={b} opacity="0.75" />
          ))}
          <g transform="rotate(-18 195 430)" fill="none" stroke="var(--p-bg)">
            <ellipse cx="195" cy="430" rx="300" ry="196" strokeWidth="30" />
            <ellipse cx="195" cy="430" rx="244" ry="146" strokeWidth="9" />
          </g>
        </Sheet>
      );
    case "lcd":
      return (
        <Sheet id={kind}>
          <g shapeRendering="crispEdges" fill={a}>
            {[[0, 9], [3, 14], [6, 11], [9, 19], [12, 8], [15, 13], [18, 22], [21, 12], [24, 9], [27, 16], [30, 11], [33, 14], [36, 8]].map(([x, h]) => (
              <rect key={x} x={x * 10} y={860 - h * 13} width="30" height={h * 13} opacity={x % 2 ? 0.2 : 0.32} />
            ))}
            {/* The moon, and somebody on a roof. */}
            <path d="M270 120h40v10h10v10h10v40h-10v10h-10v10h-40v-10h-10v-10h-10v-40h10v-10h10z" opacity="0.5" />
            <path d="M200 540h10v10h10v-10h10v20h10v20h10v26h-60v-26h10v-20h10z" opacity="0.85" />
          </g>
          <g className="ph-scan" fill="var(--p-bg)" opacity="0.35">
            {Array.from({ length: 108 }, (_, i) => (
              <rect key={i} y={i * 8} width="390" height="3" />
            ))}
          </g>
        </Sheet>
      );
    case "mesh":
      return <span className="ph-mesh absolute inset-0" />;
    case "foil":
      return <span className="ph-foil absolute inset-0" />;
    case "panels":
      return (
        <Sheet id={kind}>
          <defs>
            <pattern id="ph-dots" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">
              <circle cx="6.5" cy="6.5" r="3.6" fill={b} />
            </pattern>
          </defs>
          <rect width="390" height="860" fill="#16130d" />
          <path d="M12 12H378V250L12 330Z" fill={a} />
          <path d="M12 344L230 296V560H12Z" fill="#ffd23f" />
          <path d="M244 293L378 264V560H244Z" fill="#fffdf5" />
          <path d="M244 293L378 264V560H244Z" fill="url(#ph-dots)" opacity="0.85" />
          <path d="M12 574H378V848H12Z" fill={b} />
          {/* A burst in the first panel, and lines running at the reader in the last. */}
          <path d="M286 40l12 34 34-16-14 36 38 6-32 20 26 28-38-6-2 40-24-30-24 30-2-40-38 6 26-28-32-20 38-6-14-36 34 16z" fill="#fffdf5" stroke="#16130d" strokeWidth="5" />
          <g stroke="#fffdf5" strokeWidth="6" opacity="0.7">
            {Array.from({ length: 15 }, (_, i) => (
              <path key={i} d={`M195 900L${i * 52 - 170} 560`} />
            ))}
          </g>
          <path d="M12 574H378V588H12Z" fill="#16130d" opacity="0" />
          <path d="M12 574H378V848H12Z" fill="none" stroke="#16130d" strokeWidth="14" />
        </Sheet>
      );
    case "streaks":
      return (
        <Sheet id={kind}>
          <g className="ph-rush">
            {Array.from({ length: 34 }, (_, i) => {
              const r = seeded(i * 91 + 7);
              r();
              const [y, w, x] = [fixed(r() * 860), fixed(90 + r() * 320), fixed(r() * 420 - 90)];
              return <rect key={i} x={x} y={y} width={w} height={fixed(1 + r() * 5)} rx="3" fill={i % 3 ? b : a} opacity={fixed(0.12 + r() * 0.5)} />;
            })}
          </g>
          <path d="M262 60L120 430h92L104 800l236-440h-104L330 60z" fill={a} opacity="0.92" />
          <path d="M262 60L120 430h92L104 800" fill="none" stroke="#fff" strokeWidth="5" opacity="0.7" />
        </Sheet>
      );
    case "deep":
      return (
        <Sheet id={kind}>
          <defs>
            <linearGradient id="ph-sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={b} stopOpacity="0.85" />
              <stop offset="0.55" stopColor={b} stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--p-bg)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="390" height="860" fill="url(#ph-sea)" />
          <g className="ph-drift" fill={a}>
            <path d="M60 -20L-60 700H60L150 -20Z" opacity="0.16" />
            <path d="M190 -20L130 640H220L250 -20Z" opacity="0.2" />
            <path d="M300 -20L330 760H460L380 -20Z" opacity="0.13" />
          </g>
          <g className="ph-rise" fill="none" stroke={a}>
            {BUBBLES.map((u) => (
              <circle key={`${u.x}`} cx={u.x} cy={u.y} r={u.r} strokeWidth="1.4" opacity="0.55" />
            ))}
          </g>
          <path d="M0 790C70 760 110 812 190 786S320 756 390 796V860H0Z" fill="var(--p-bg)" opacity="0.8" />
        </Sheet>
      );
    case "signal":
      return (
        <Sheet id={kind}>
          <defs>
            <linearGradient id="ph-beam" x1="0.15" y1="1" x2="0.75" y2="0">
              <stop offset="0" stopColor={a} stopOpacity="0.85" />
              <stop offset="1" stopColor={a} stopOpacity="0.08" />
            </linearGradient>
            <radialGradient id="ph-cloud" cx="68%" cy="20%" r="48%">
              <stop offset="0" stopColor={a} stopOpacity="0.34" />
              <stop offset="1" stopColor={a} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="390" height="860" fill="url(#ph-cloud)" />
          <path d="M92 672L168 116A112 74 -14 0 1 376 214L112 684Z" fill="url(#ph-beam)" className="ph-beam" />
          <ellipse cx="272" cy="164" rx="110" ry="72" transform="rotate(-14 272 164)" fill={a} opacity="0.9" />
          {/* What is on the light depends on whose city it is. This one only says: look up. */}
          <path d="M272 118l12 32 36 2-28 22 10 34-30-19-30 19 10-34-28-22 36-2z" fill="var(--p-bg)" transform="rotate(-14 272 164)" />
          <path d={SKYLINE} fill="#050507" />
          {WINDOWS.map((w) => (
            <rect key={`${w.x} ${w.y}`} x={w.x} y={w.y} width="3.4" height="5" fill={a} opacity="0.65" />
          ))}
        </Sheet>
      );
    case "crystal":
      return (
        <Sheet id={kind}>
          <rect width="390" height="860" fill="#dfeafa" />
          {FACETS.map((f) => (
            <polygon key={f.p} points={f.p} fill={f.two ? a : b} opacity={f.two ? f.o * 0.7 : f.o * 0.62} stroke="#fff" strokeWidth="1.2" />
          ))}
          <path d="M0 0H390V860Z" fill="#fff" opacity="0.18" />
        </Sheet>
      );
    default:
      return (
        <Sheet id="halo">
          <defs>
            <radialGradient id="ph-glory" cx="50%" cy="34%" r="58%">
              <stop offset="0" stopColor={a} stopOpacity="0.7" />
              <stop offset="1" stopColor={a} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="390" height="860" fill="url(#ph-glory)" />
          <g className="ph-turn" style={{ transformOrigin: "195px 292px" }}>
            {Array.from({ length: 36 }, (_, i) => (
              <path key={i} d="M195 292L188 -420H202Z" fill={i % 2 ? a : b} opacity="0.2" transform={`rotate(${i * 10} 195 292)`} />
            ))}
          </g>
          <g fill="none" stroke={a}>
            {[86, 122, 164, 214].map((r, i) => (
              <circle key={r} cx="195" cy="292" r={r} strokeWidth={5 - i} opacity={0.9 - i * 0.2} strokeDasharray={i % 2 ? "2 9" : undefined} />
            ))}
          </g>
        </Sheet>
      );
  }
}
