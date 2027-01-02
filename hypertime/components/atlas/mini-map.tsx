"use client";
import type { Geometry, Spot } from "@/lib/atlas/shapes";
import { middle, pathOf } from "@/lib/atlas/shapes";
import type { Skin } from "@/lib/atlas/skins";
import { cn } from "@/lib/utils";
import { around } from "./layout";
import { PinIcon } from "./pin-icon";
import { Pinned, Stage, useStage } from "./stage";
import { fitted, type Size } from "./use-view";

type Props = { world: { key: string; name: string; width: number; height: number }; at?: Spot | null; geometry?: Geometry | null; color?: string; icon?: string; /** Small lights, for a map with more than one thing to show. */ lights?: { id: string; at: Spot; people: number }[]; /** How much of the map to show around a spot, as a part of its width. */ reach?: number; skin?: Skin; className?: string };

/** A small piece of a map that only shows where something is. */
export function MiniMap(props: Props) {
  const { world, at, geometry } = props;
  return <Piece key={`${world.key}:${at?.join() ?? ""}:${geometry ? pathOf(geometry) : ""}`} {...props} />;
}
function Piece({ world, at, geometry, color = "#ffc629", icon, lights, reach = 0.22, skin = "modern", className }: Props) {
  const spot = at ?? (geometry ? middle(geometry) : null);
  const home = (size: Size) => {
    if (!spot) return fitted({ x: 0, y: 0, w: world.width, h: world.height }, size);
    // The place with enough around it to know which one it is.
    const shape = geometry ? around([geometry]) : { w: 0, h: 0 };
    const across = Math.max(world.width * reach, shape.w * 2.1, (shape.h * 2.1 * size.w) / size.h);
    return { x: spot[0], y: spot[1], k: size.w / across };
  };
  const { refs, drawn, shown } = useStage(world, skin, { home }, true);
  return (
    <div className={cn("relative h-40 overflow-hidden rounded-md border", className)} role="img" aria-label={`Map of ${world.name}`}>
      <Stage
        refs={refs}
        drawn={drawn}
        shown={shown}
        world={world}
        skin={skin}
        still
        label={world.name}
        className="absolute inset-0"
        shapes={geometry && <path d={pathOf(geometry)} fill={color} fillOpacity={0.24} stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      >
        {spot && (
          <Pinned at={spot}>
            {icon ? (
              <span className="atlas-sign" style={{ "--tint": color } as React.CSSProperties}>
                <PinIcon icon={icon} className="size-4" />
              </span>
            ) : (
              <span className="atlas-here" />
            )}
          </Pinned>
        )}
        {lights?.map((l) => (
          <Pinned key={l.id} at={l.at}>
            <span className="atlas-light" style={{ "--s": Math.min(1.9, 1 + Math.log2(l.people) * 0.24) } as React.CSSProperties} />
          </Pinned>
        ))}
      </Stage>
    </div>
  );
}
