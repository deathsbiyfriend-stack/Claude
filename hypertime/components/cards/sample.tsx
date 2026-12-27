import type { CSSProperties } from "react";
import type { Part } from "@/lib/cards/catalog";
import { cardVars, type Design } from "@/lib/cards/design";
import type { CardView } from "@/lib/cards/view";
import { cn } from "@/lib/utils";
import { Card } from "./card";
import { CardPortrait } from "./picture";

/** One piece by itself, in this card's colours. It holds still until somebody points at it or picks it. */
export function PieceSample({ part, piece, view, design, on, className }: { part: Part; piece: string; view: CardView; design: Design; on?: boolean; className?: string }) {
  const worn = { ...design, [part]: piece } as Design;
  const name = view.alias || view.name;
  if (part === "hover")
    return <Card view={view} design={{ ...worn, aura: "none", texture: "none", layout: "classic", frame: "square", shape: "square", showRank: false, title: "", plate: "none", crest: "none", names: "alias" }} variant="mini" px={96} demo={on} className={cn("mx-auto w-24", className)} />;
  return (
    <span className={cn("hc-sample", className)} style={cardVars(worn) as CSSProperties} data-on={on || undefined} data-part={part}>
      {part === "texture" ? (
        <span className="hc-texture" data-texture={piece} data-level="strong" />
      ) : part === "plate" ? (
        <span className="hc-plate" data-plate={piece}>
          <span className="hc-name block" style={{ fontSize: `${Math.min(1.5, 11 / name.length)}em` }}>
            {name}
          </span>
        </span>
      ) : (
        <span className="hc-sample-pic">
          <CardPortrait view={view} design={{ ...worn, ...(part === "frame" ? { aura: "none", line: "medium" } : { frame: "square", line: "thin", auraStrength: "strong" }), shape: "square", filter: "none" }} px={88} />
        </span>
      )}
    </span>
  );
}
