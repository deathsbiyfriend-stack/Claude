"use client";
import { ShieldCheck, Swords } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ATTRIBUTE_LIST, type StatBlock } from "@/lib/attributes";
import { cardVars, type Design } from "@/lib/cards/design";
import { namesOn, type CardLive, type CardView } from "@/lib/cards/view";
import { statusName, staysOn } from "@/lib/powers";
import { recordWords } from "@/lib/skirmish/words";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "../animated-number";
import { BoosterMark } from "../boosters/mark";
import { EmblemGlyph } from "../cosmetics";
import { useCalm } from "../providers/motion-provider";
import { RankInsignia } from "../rank-badge";
import { ScaleBars } from "../scale/badge";
import { scaleName, scaleOf } from "@/lib/scale/rules";
import { CardBanner, CardPortrait } from "./picture";

/**
 * One character's card. It only shows what it is given: nothing here can change a character or a fight.
 * `full` is the whole card, `mini` is a narrow column, `strip` is a row for phones and replies, and `fight`
 * is a wide one that leaves room for whatever is passed in.
 */
export type CardVariant = "full" | "mini" | "strip" | "fight";
type Props = {
  view: CardView;
  design?: Design;
  variant?: CardVariant;
  live?: CardLive | null;
  /** How wide it is drawn at most, in pixels. Decides which size of the picture is fetched. */
  px?: number;
  preload?: boolean;
  /** Plays its touch effect by itself, so that it can be seen on a phone. */
  demo?: boolean;
  /** Wraps the portrait and the name in whatever makes them links. */
  linkPortrait?: (portrait: ReactNode) => ReactNode;
  linkName?: (name: ReactNode) => ReactNode;
  heading?: "p" | "h1";
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

const PX: Record<CardVariant, number> = { full: 240, mini: 144, strip: 64, fight: 176 };

export function Card({ view, design = view.design, variant = "full", live = null, px = PX[variant], preload, demo, linkPortrait = same, linkName = same, heading: Name = "p", className, style, children }: Props) {
  const root = useCardMotion(design.hover, live, view.rank.order);
  const suppressed = live?.statuses.some((s) => s.key === "suppressed") ?? false;
  const [name, under] = namesOn(view, design.names);
  const portrait = linkPortrait(<CardPortrait view={view} design={design} px={px} preload={preload} />);
  const small = variant === "mini" || variant === "strip";

  const plate = (
    <div className="hc-plate" data-plate={design.plate}>
      <Name className="hc-name" data-lettering={design.lettering} data-caps={design.caps || undefined} style={{ fontSize: `${fitted(name, design, variant)}em` }}>
        {linkName(<span className={cn(design.effect !== "plain" && `name-${design.effect}`)}>{name}</span>)}
      </Name>
    </div>
  );
  const rank = design.showRank && (
    <span className="hc-rank">
      <RankInsignia order={view.rank.order} className="h-[1em]" />
      {view.rank.name}
      {!small && <span className="num hc-quiet">{view.total}</span>}
      <span title={scaleName(view.scale)} className="inline-flex items-end gap-[0.35em]">
        <ScaleBars scale={view.scale} className="text-[1.05em]" />
        {small ? <span className="sr-only">{scaleName(view.scale)}</span> : scaleOf(view.scale).label}
      </span>
    </span>
  );
  const mark = design.showBoost && <BoosterMark tier={view.booster} />;
  const team = design.showTeam && view.team && (
    <span className="hc-team">
      <span aria-hidden style={{ background: view.team.color }} />
      {view.team.name}
    </span>
  );

  return (
    <div className={cn("hc-box", className)} style={{ ...cardVars(design), ...style } as CSSProperties} data-variant={variant} data-hover={design.hover} data-corners={design.corners} data-demo={demo || undefined}>
      <div
        ref={root}
        className="hc"
        data-card={view.id}
        data-layout={design.layout}
        data-fill={design.fill}
        data-edge={design.edge}
        data-align={design.align}
        data-banner={view.pictures.some((p) => p.id === design.banner.picture) || undefined}
        data-low={live && live.hp > 0 && live.hp / live.maxHp < 0.25 ? "" : undefined}
        data-down={live && live.hp === 0 ? "" : undefined}
        data-suppressed={suppressed || undefined}
      >
        <span className="hc-back" aria-hidden>
          {design.texture !== "none" && <span className="hc-texture" data-texture={design.texture} data-level={design.textureStrength} />}
          <CardBanner view={view} design={design} px={px} />
          {design.crest === "behind" && view.loadout.emblem && <EmblemGlyph name={view.loadout.emblem} className="hc-crest-behind" />}
        </span>
        <span className="hc-edge" aria-hidden />
        {view.nemesis ? (
          <span className="hc-npc hc-nemesis" title={`The Nemesis of ${view.player}`}>
            Nemesis
          </span>
        ) : view.cast && (
          <span className="hc-npc" title={view.cast === "forum" ? "One of the forum’s NPCs" : `An NPC of ${view.player}`}>
            NPC
          </span>
        )}

        {variant === "strip" ? (
          <div className="hc-row">
            <div className="hc-slot">{portrait}</div>
            <div className="min-w-0 flex-1">
              {plate}
              <p className="hc-line">
                {rank}
                {mark}
                {design.title ? <span className="hc-title">{design.title}</span> : team}
              </p>
            </div>
            {children}
          </div>
        ) : variant === "fight" ? (
          <div className="hc-fight">
            <div className="hc-slot">{portrait}</div>
            <div className="hc-corner">
              {plate}
              {design.title && <p className="hc-title">{design.title}</p>}
              {children}
            </div>
          </div>
        ) : (
          <div className="hc-column">
            <div className="hc-slot">{portrait}</div>
            <div className="hc-words">
              {plate}
              {under && <p className="hc-under">{under}</p>}
              {!small && view.handle && <p className="hc-handle">@{view.handle}</p>}
              {design.title && <p className="hc-title">{design.title}</p>}
              <p className="hc-line">
                {rank}
                {mark}
                {!small && team}
              </p>
              {variant === "full" && view.record.wins + view.record.losses > 0 && (
                <p className="hc-line hc-record" title={`Skirmishes: ${view.record.wins} won, ${view.record.losses} lost`}>
                  <Swords aria-hidden /> <span className="num">{recordWords(view.record.wins, view.record.losses)}</span>
                </p>
              )}
              {!small && view.immune && (
                <p className="hc-line hc-immune">
                  <ShieldCheck aria-hidden /> {view.immune}
                </p>
              )}
              {live ? <Vitals live={live} /> : !small && <Stats stats={view.stats} look={design.stats} />}
              {!small && design.status && <p className="hc-status">{design.status}</p>}
              {!small && design.quote && <blockquote className="hc-quote">{design.quote}</blockquote>}
              {children}
            </div>
          </div>
        )}
        {design.crest === "corner" && view.loadout.emblem && variant !== "strip" && <EmblemGlyph name={view.loadout.emblem} className="hc-crest" />}
        {suppressed && <p className="hc-shut">Suppressed</p>}
        <span className="hc-touch" aria-hidden />
        <span className="hc-flash" aria-hidden />
      </div>
    </div>
  );
}
const same = (x: ReactNode) => x;

/** How wide a letter is in each lettering, next to its height. Close enough to keep long names inside the card. */
const LETTER: Record<Design["lettering"], number> = { masthead: 0.44, wide: 0.68, story: 0.5, comic: 0.44, future: 0.76, monument: 0.7, typewriter: 0.56, marker: 0.62, gothic: 0.42, horror: 0.46, pixel: 0.74 };
const SPACE: Record<CardVariant, [room: number, most: number]> = { full: [12.4, 2.15], mini: [8.2, 1.4], strip: [11, 1.45], fight: [13, 1.9] };
function fitted(name: string, design: Design, variant: CardVariant) {
  const [room, most] = SPACE[variant];
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  const inset = ["ribbon", "slash", "metal", "tape"].includes(design.plate) ? 1.4 : design.plate === "none" ? 0 : 0.9;
  return Math.round(Math.min(most, (room - inset) / (longest * LETTER[design.plate === "patron" ? "monument" : design.lettering] * (design.caps && design.lettering !== "future" ? 1.14 : 1))) * 100) / 100;
}

const SHORT: Record<keyof StatBlock, string> = { strength: "STR", speed: "SPD", intelligence: "INT", durability: "DUR", energy: "NRG", combat: "CMB" };

function Stats({ stats, look }: { stats: StatBlock; look: Design["stats"] }) {
  if (look === "none") return null;
  const most = Math.max(40, ...Object.values(stats)) * 1.05;
  if (look === "radar") {
    const at = (i: number, reach: number) => `${(50 + reach * Math.sin((i * Math.PI) / 3)).toFixed(1)} ${(50 - reach * Math.cos((i * Math.PI) / 3)).toFixed(1)}`;
    const ring = (reach: number) => `M${ATTRIBUTE_LIST.map((_, i) => at(i, reach)).join("L")}Z`;
    return (
      <svg className="hc-radar" viewBox="-26 -5 152 110" role="img" aria-label={ATTRIBUTE_LIST.map((a) => `${a.label} ${stats[a.key]}`).join(", ")}>
        <path className="hc-web" d={`${ring(38)}${ring(25)}${ring(12)}${ATTRIBUTE_LIST.map((_, i) => `M50 50L${at(i, 38)}`).join("")}`} />
        <path className="hc-shape" d={`M${ATTRIBUTE_LIST.map((a, i) => at(i, 4 + (stats[a.key] / most) * 34)).join("L")}Z`} />
        {ATTRIBUTE_LIST.map((a, i) => {
          const [x, y] = at(i, 47).split(" ").map(Number);
          return (
            <text key={a.key} x={x} y={y} textAnchor={x > 60 ? "start" : x < 40 ? "end" : "middle"} dominantBaseline="middle">
              {SHORT[a.key]} <tspan>{stats[a.key]}</tspan>
            </text>
          );
        })}
      </svg>
    );
  }
  return (
    <dl className="hc-stats" data-stats={look}>
      {ATTRIBUTE_LIST.map((a) => (
        <div key={a.key}>
          <dt title={a.label}>
            <abbr title={a.label}>{SHORT[a.key]}</abbr>
          </dt>
          {look !== "numbers" && <dd aria-hidden className="hc-bar" style={{ "--at": `${Math.min(100, (stats[a.key] / most) * 100)}%` } as CSSProperties} />}
          <dd className="num">{stats[a.key]}</dd>
        </div>
      ))}
    </dl>
  );
}

function Vital({ label, value, max, kind }: { label: string; value: number; max: number; kind: "hp" | "energy" | "shield" }) {
  return (
    <div className="hc-vital" data-kind={kind} role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <span>{label}</span>
      <span className="num">
        <AnimatedNumber value={value} /> / {max}
      </span>
      <i style={{ transform: `scaleX(${max > 0 ? value / max : 0})` }} />
    </div>
  );
}

const more = (turns: number) => `${turns} more ${turns === 1 ? "turn" : "turns"}`;
/** HP, energy, and whatever they are suffering from, while they fight. `detailed` spells out what each thing costs them. */
export function Vitals({ live, detailed }: { live: CardLive; detailed?: boolean }) {
  const shield = live.statuses.find((s) => s.key === "shielded");
  return (
    <div className="hc-vitals">
      {shield && <Vital label="Shield" value={shield.hp ?? 0} max={shield.full ?? shield.hp ?? 0} kind="shield" />}
      <Vital label="HP" value={live.hp} max={live.maxHp} kind="hp" />
      <Vital label="Energy" value={live.energy} max={live.maxEnergy} kind="energy" />
      {(live.defending || live.statuses.length > 0) && (
        <ul className="hc-chips">
          {live.defending && <li data-status="guarding">Guarding</li>}
          {live.statuses.map((s) => (
            <li key={s.key} data-status={s.key}>
              <strong>{statusName(s)}</strong>
              {staysOn(s) ? null : detailed ? <span>, {s.tick ? `${s.tick} damage a turn, ${more(s.turns)}` : more(s.turns)}</span> : ` (${s.turns})`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---- Movement

let watcher: IntersectionObserver | null = null;
/** One observer for every card on the page. Anything that is not on screen holds still. */
function watch(el: Element) {
  watcher ??= new IntersectionObserver((entries) => entries.forEach((e) => e.target.toggleAttribute("data-onscreen", e.isIntersecting)), { rootMargin: "80px" });
  watcher.observe(el);
  return () => watcher?.unobserve(el);
}

/** Follows the pointer for the two effects that need it, and flashes when somebody is hurt or goes up a rank. */
function useCardMotion(hover: Design["hover"], live: CardLive | null, rank: number) {
  const ref = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const last = useRef({ hp: live?.hp, rank, shut: false });
  useEffect(() => (ref.current ? watch(ref.current) : undefined), []);

  const shut = live?.statuses.some((s) => s.key === "suppressed") ?? false;
  useEffect(() => {
    const before = last.current;
    last.current = { hp: live?.hp, rank, shut };
    const flash = live && before.hp !== undefined && live.hp < before.hp ? "hit" : rank > before.rank ? "rank" : shut && !before.shut ? "shut" : null;
    const el = ref.current;
    if (!el || !flash) return;
    el.dataset.flash = flash;
    const timer = setTimeout(() => delete el.dataset.flash, 900);
    return () => clearTimeout(timer);
  }, [live, rank, shut]);

  useEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box || calm || (hover !== "tilt" && hover !== "spotlight")) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = box.getBoundingClientRect();
        const [x, y] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
        el.style.setProperty("--px", `${(x * 100).toFixed(1)}%`);
        el.style.setProperty("--py", `${(y * 100).toFixed(1)}%`);
        el.style.setProperty("--ry", `${((x - 0.5) * 10).toFixed(2)}deg`);
        el.style.setProperty("--rx", `${((0.5 - y) * 8).toFixed(2)}deg`);
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      for (const v of ["--px", "--py", "--rx", "--ry"]) el.style.removeProperty(v);
    };
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerleave", leave);
    return () => {
      leave();
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerleave", leave);
    };
  }, [hover, calm]);
  return ref;
}
