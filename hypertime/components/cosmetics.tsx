import type { ReactElement } from "react";
import { fontOf } from "@/lib/fonts";
import { cn } from "@/lib/utils";

/** Everything the shop sells for a character is drawn here from a few colours and a glyph name. */
export type OutfitDesign = { suit: string; trim: string; cape?: string };
export type Slot = "OUTFIT" | "EMBLEM" | "WEAPON";
export type Loadout = { outfit?: OutfitDesign | null; emblem?: string | null; weapon?: string | null };

export function toLoadout(cosmetics: { type: string; item: { design: unknown } }[]): Loadout {
  const design = (slot: Slot) => cosmetics.find((c) => c.type === slot)?.item.design as Record<string, string> | undefined;
  return { outfit: design("OUTFIT") as OutfitDesign | undefined, emblem: design("EMBLEM")?.glyph, weapon: design("WEAPON")?.glyph };
}

/** 24 x 24 grid. */
const EMBLEMS: Record<string, ReactElement> = {
  bolt: <path d="M14 1 4 13.5h6.5L8.5 23 20 9h-6.6L17 1Z" />,
  shield: <path fillRule="evenodd" d="M3 2h18v10l-9 10-9-10Zm4 4v4.6l5 5.6 5-5.6V6Z" />,
  star: <path d="m12 1 3.1 7.4 8 .7-6.1 5.2 1.9 7.8L12 17.9l-6.9 4.2L7 14.3.9 9.1l8-.7Z" />,
  lantern: <path fillRule="evenodd" d="M4 2h16v3.4H4Zm0 16.6h16V22H4ZM12 6.2a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6Zm0 3.2a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z" />,
  tide: <path d="M1 5c3.7-3.4 7.3-3.4 11 0s7.3 3.4 11 0v3.6c-3.7 3.4-7.3 3.4-11 0s-7.3-3.4-11 0Zm0 6.5c3.7-3.4 7.3-3.4 11 0s7.3 3.4 11 0v3.6c-3.7 3.4-7.3 3.4-11 0s-7.3-3.4-11 0ZM1 18c3.7-3.4 7.3-3.4 11 0s7.3 3.4 11 0v3.6c-3.7 3.4-7.3 3.4-11 0s-7.3-3.4-11 0Z" />,
};

/** 40 x 220 grid, upright. */
const WEAPONS: Record<string, ReactElement> = {
  sword: (
    <>
      <path fill="#dfe6f5" d="m20 0 7 14v124H13V14Z" />
      <path fill="#a9b5d1" d="m20 0 7 14v124h-7Z" />
      <path fill="#e2a733" d="M2 138h36v9H2Z" />
      <path fill="#6b3b22" d="M16 147h8v38h-8Z" />
      <circle cx="20" cy="191" r="8" fill="#e2a733" />
    </>
  ),
  trident: (
    <>
      <path fill="#f0c24a" d="M17.5 48h5v172h-5Z" />
      <path fill="#ffd966" d="m20 0 5 18-2.5 34h-5L15 18Z" />
      <path fill="#ffd966" d="M2 8 9 20v18q0 8 11 8t11-8V20l7-12v30q0 16-18 16T2 38Z" />
    </>
  ),
  bow: (
    <>
      <path fill="none" stroke="#7a4a26" strokeWidth="7" strokeLinecap="round" d="M9 6c36 48 36 160 0 208" />
      <path fill="none" stroke="#e8ecf8" strokeWidth="1.6" d="M9 6v208" />
      <path stroke="#2c1a10" strokeWidth="9" d="M35.5 96v28" />
    </>
  ),
  staff: (
    <>
      <path fill="#8a5a33" d="M16 0h8v220h-8Z" />
      <path fill="#5e3a1f" d="M20 0h4v220h-4Z" />
      <path fill="#c9d2e8" d="M15 0h10v12H15Zm0 208h10v12H15ZM15 92h10v36H15Z" />
    </>
  ),
  mace: (
    <>
      <path fill="#6b4a2c" d="M16.5 52h7v168h-7Z" />
      <path fill="#d9a441" d="m20 0 6 9 11-3-2 11 5 9-9 5v11l-11-3-11 3V31L0 26l5-9L3 6l11 3Z" />
      <circle cx="20" cy="22" r="10" fill="#f2cd78" />
      <path fill="#d9a441" d="M14 46h12v8H14Z" />
    </>
  ),
};

export const EMBLEM_NAMES = Object.keys(EMBLEMS);

export function EmblemGlyph({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-8", className)} fill="currentColor" aria-hidden>
      {EMBLEMS[name]}
    </svg>
  );
}

export function WeaponGlyph({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="-4 -4 48 228" className={cn("h-20", className)} aria-hidden>
      {WEAPONS[name]}
    </svg>
  );
}

/** A plain mannequin in whatever the character is wearing. `bust` crops it to head and shoulders. */
export function Figure({ loadout = {}, bust = false, className }: { loadout?: Loadout; bust?: boolean; className?: string }) {
  const suit = loadout.outfit?.suit ?? "var(--mannequin-suit)";
  const trim = loadout.outfit?.trim ?? "var(--mannequin)";
  const cape = loadout.outfit?.cape;
  return (
    <svg viewBox={bust ? "44 0 152 190" : "0 0 240 300"} preserveAspectRatio="xMidYMin slice" className={cn("h-full w-full", className)} aria-hidden>
      {cape && (
        <>
          <path fill={cape} d="M84 82C58 120 44 200 26 296l42-12 26 14 26-12 26 12 26-14 42 12C196 200 182 120 156 82Z" />
          <path fill="#000" opacity=".28" d="M120 82v204l26 12 26-14 42 12C196 200 182 120 156 82Z" />
        </>
      )}
      {loadout.weapon && WEAPONS[loadout.weapon] && <g transform="translate(26 62) rotate(-7 20 110)">{WEAPONS[loadout.weapon]}</g>}
      {/* arms */}
      <path fill={suit} d="M74 98 60 112 44 156l-2 44 16 30 14-4 0-32 10-42ZM166 98l14 14 16 44 2 44-16 30-14-4 0-32-10-42Z" />
      <path fill={trim} d="m42 196 30 1v29l-14 4-16-26ZM198 196l-30 1v29l14 4 16-26Z" />
      {/* body */}
      <path fill={suit} d="M104 86h32l34 12 8 14-15 42-11 42 6 104h-34l-4-52-4 52H82l6-104-11-42-15-42 8-14Z" />
      <path fill="#000" opacity=".2" d="M120 86h16l34 12 8 14-15 42-11 42 6 104h-34l-4-52ZM166 98l14 14 16 44 2 44-16 30-14-4v-32l-10-42Z" />
      <path fill={trim} d="M87 200h66l1 13H86Z" />
      <path fill={trim} d="M104 86h32l-16 17Z" />
      {/* head */}
      <path fill="var(--mannequin)" d="M109 70h22v16l-11 11-11-11Z" />
      <path fill="var(--mannequin)" d="M120 12c17 0 26 11 26 29 0 19-9 37-26 41-17-4-26-22-26-41 0-18 9-29 26-29Z" />
      <path fill="#000" opacity=".16" d="M120 12c17 0 26 11 26 29 0 19-9 37-26 41Z" />
      {loadout.emblem && EMBLEMS[loadout.emblem] && (
        <g>
          <path fill={trim} d="M98 116h44l8 12-30 34-30-34Z" />
          <g transform="translate(106.5 118) scale(1.12)" fill={loadout.outfit ? suit : "var(--mannequin-suit)"}>{EMBLEMS[loadout.emblem]}</g>
        </g>
      )}
    </svg>
  );
}

/** What a shop tile or an inventory chip shows for one cosmetic. */
export function CosmeticPreview({ type, design, className }: { type: string; design: unknown; className?: string }) {
  const d = design as Record<string, string>;
  if (type === "OUTFIT") return <Figure loadout={{ outfit: d as unknown as OutfitDesign }} className={className} />;
  if (type === "EMBLEM") return <EmblemGlyph name={d.glyph} className={cn("text-gold-ink", className)} />;
  if (type === "WEAPON") return <WeaponGlyph name={d.glyph} className={className} />;
  if (type === "FONT") return <span aria-hidden className="flex size-10 items-center justify-center text-2xl leading-none" style={{ fontFamily: fontOf(d.font)?.css }}>Aa</span>;
  return null;
}
