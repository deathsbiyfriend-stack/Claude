import type { CSSProperties } from "react";
import { paint, type Skin } from "@/lib/phone/skins";
import { Wall } from "./wall";
import "./mini.css";

/** One of the phones, drawn small. It is as big as the size of the letters around it. */
export function SkinPicture({ skin, dark, accent = null }: { skin: Skin; dark: boolean; accent?: string | null }) {
  const c = paint(skin, accent, dark);
  return (
    <span className="ph-mini" data-bezel={skin.bezel} style={{ "--p-bg": c.bg, "--p-ink": c.ink, "--p-a": c.accent, "--p-b": c.accent2, "--p-head": c.head, "--p-on": c.on } as CSSProperties} aria-hidden>
      <span className="ph-mini-glass">
        <Wall kind={skin.wall} />
        <span className="ph-mini-time" style={{ fontSize: `${1.25 * c.headScale}em` }}>
          09:41
        </span>
        <span className="ph-mini-dock">
          <i data-look={skin.icons} />
          <i data-look={skin.icons} />
          <i data-look={skin.icons} />
        </span>
      </span>
    </span>
  );
}
