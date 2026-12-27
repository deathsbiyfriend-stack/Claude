import { FONT_KEYS, fontOf } from "./fonts";

/**
 * What Markdown has no way to write in a post: [color=#ff8494]colour[/color], [u]underline[/u],
 * [size=big]bigger or smaller[/size], [font=horror]another font[/font], and [center]where a line sits[/center].
 */
export const PALETTE: { name: string; hex: string }[] = [
  { name: "Red", hex: "#e5383b" },
  { name: "Orange", hex: "#f3722c" },
  { name: "Gold", hex: "#f2b91d" },
  { name: "Green", hex: "#2fae60" },
  { name: "Teal", hex: "#17a2a2" },
  { name: "Sky", hex: "#3fa7f5" },
  { name: "Blue", hex: "#3f63f0" },
  { name: "Violet", hex: "#8b5cf6" },
  { name: "Pink", hex: "#e64998" },
  { name: "Grey", hex: "#8a94ad" },
];

export const SIZES = { small: { name: "Small", em: 0.82 }, big: { name: "Big", em: 1.35 }, huge: { name: "Huge", em: 1.9 }, giant: { name: "Giant", em: 2.6 } } as const;
export type SizeKey = keyof typeof SIZES;
export const ALIGNMENTS = { left: "Left", center: "Centre", right: "Right", justify: "Both edges" } as const;
export type Alignment = keyof typeof ALIGNMENTS;

const VALUE = "#[0-9a-f]{6}|#[0-9a-f]{3}|[a-z]{3,20}";
const SIDES = "left|center|centre|right|justify";
const OPEN = `color=(?:${VALUE})|size=(?:${Object.keys(SIZES).join("|")})|font=(?:${FONT_KEYS.join("|")})|u|${SIDES}`;
const CLOSE = `/(?:color|size|font|u|${SIDES})`;
const MARK = new RegExp(`\\[(${OPEN}|${CLOSE})\\]`, "gi");
/** The inside of a mark on its own, for when Markdown mistook "[u](like this)" for a link. */
const BARE = new RegExp(`^(?:${OPEN}|${CLOSE})$`, "i");

type Point = { offset?: number };
export type MdNode = { type: string; value?: string; url?: string; children?: MdNode[]; data?: { hName?: string; hProperties?: Record<string, unknown> }; position?: { start: Point; end: Point } };
type Mark = { kind: "color" | "size" | "font" | "u" | Alignment; value: string; opens: boolean; live: boolean };

function readMark(inside: string): Mark {
  const text = inside.toLowerCase().replace("centre", "center");
  const [kind, value = ""] = text.replace("/", "").split("=");
  return { kind: kind as Mark["kind"], value, opens: !text.startsWith("/"), live: false };
}
const isSide = (kind: Mark["kind"]): kind is Alignment => kind in ALIGNMENTS;

/** Finds each pair of marks, wherever they fall, and styles the text between. A mark without a partner stays as typed. */
export function remarkInk() {
  return (tree: MdNode, file: { value: unknown }) => {
    const source = String(file.value);
    const texts: MdNode[] = [];
    const collect = (node: MdNode) => {
      const only = node.children?.length === 1 ? node.children[0] : null;
      if (node.type === "link" && only?.type === "text" && BARE.test(only.value ?? "") && node.position) {
        node.type = "text";
        node.value = source.slice(node.position.start.offset, node.position.end.offset);
        delete node.children;
      }
      if (node.type === "text" && node.value) texts.push(node);
      node.children?.forEach(collect);
    };
    collect(tree);

    const marks = new Map<MdNode, Mark[]>();
    const open: Mark[] = [];
    for (const node of texts) {
      const found = [...node.value!.matchAll(MARK)].map(([, inside]): Mark => {
        const mark = readMark(inside);
        if (mark.opens) open.push(mark);
        else {
          const at = open.findLastIndex((m) => m.kind === mark.kind);
          if (at >= 0) mark.live = open.splice(at, 1)[0].live = true;
        }
        return mark;
      });
      if (found.length > 0) marks.set(node, found);
    }
    if (marks.size === 0) return;

    const active: Mark[] = [];
    const now = (kind: Mark["kind"]) => active.findLast((m) => m.kind === kind)?.value;
    const styled = (value: string): MdNode[] => {
      if (!value) return [];
      const text: MdNode = { type: "text", value };
      const [color, size, font, underlined] = [now("color"), now("size"), fontOf(now("font")), now("u") !== undefined];
      if (!color && !size && !font && !underlined) return [text];
      const className = [color && "ink", underlined && "underlined", font && "face", font && !font.bold && "one-weight"].filter(Boolean);
      const em = (size ? SIZES[size as SizeKey].em : 1) * (font?.scale ?? 1);
      // The colour was matched letter by letter above, and the rest comes from lists of our own, so nothing else can get into the style.
      const style = [color && `--ink: ${color}`, font && `font-family: ${font.css}`, (em !== 1 || font) && `font-size: ${font ? `calc(${Number(em.toFixed(3))}em / var(--face, 1))` : `${Number(em.toFixed(3))}em`}`, em > 1.2 && "line-height: 1.25"].filter(Boolean).join("; ");
      return [{ type: "emphasis", data: { hName: "span", hProperties: { ...(className.length > 0 && { className }), ...(style && { style }) } }, children: [text] }];
    };
    const rebuild = (node: MdNode) => {
      node.children = node.children?.flatMap((child): MdNode[] => {
        if (child.type !== "text" || !child.value) {
          rebuild(child);
          return [child];
        }
        const found = marks.get(child) ?? [];
        const parts: MdNode[] = [];
        let last = 0;
        [...child.value.matchAll(MARK)].forEach((match, i) => {
          const mark = found[i];
          if (!mark?.live) return;
          parts.push(...styled(child.value!.slice(last, match.index)));
          last = match.index + match[0].length;
          // Where a line sits belongs to the whole line, so those are left in place for the next step.
          if (isSide(mark.kind)) parts.push({ type: SIDE, value: mark.opens ? mark.kind : `/${mark.kind}` });
          else if (mark.opens) active.push(mark);
          else active.splice(active.findLastIndex((m) => m.kind === mark.kind), 1);
        });
        return [...parts, ...styled(child.value.slice(last))];
      });
    };
    rebuild(tree);
    if ([...marks.values()].flat().some((m) => m.live && isSide(m.kind))) settle(tree, []);
  };
}

const SIDE = "side";
/** Blocks whose words can be moved to one side. */
const LINES = new Set(["paragraph", "heading", "tableCell"]);
const nothing = (node: MdNode) => node.type === "break" || (node.type === "text" && !node.value?.trim());
const seat = (node: MdNode, side: Alignment | undefined) => {
  if (side) node.data = { ...node.data, hProperties: { ...node.data?.hProperties, className: [`to-${side}`] } };
};

/** Turns the alignment marks into where each block sits. `sides` has the ones that are open, which can run on over many paragraphs. */
function settle(node: MdNode, sides: Alignment[]) {
  const turn = (mark: string) => {
    if (mark.startsWith("/")) sides.splice(sides.lastIndexOf(mark.slice(1) as Alignment), 1);
    else sides.push(mark as Alignment);
  };
  node.children = node.children?.filter((block) => {
    if (!LINES.has(block.type)) {
      settle(block, sides);
      return true;
    }
    const runs: { side: Alignment | undefined; nodes: MdNode[] }[] = [];
    let marked = false;
    const put = (side: Alignment | undefined, child: MdNode) => {
      if (runs.at(-1)?.side === side && runs.length > 0) runs.at(-1)!.nodes.push(child);
      else runs.push({ side, nodes: [child] });
    };
    for (const child of block.children ?? []) {
      if (child.type === SIDE) {
        marked = true;
        turn(child.value!);
        continue;
      }
      // "**[center]like this[/center]**" moves the bold words as one piece.
      const inside = takeOut(child);
      const first = inside.find((m) => !m.startsWith("/")) as Alignment | undefined;
      if (inside.length > 0) marked = true;
      put(first ?? sides.at(-1), child);
      inside.forEach(turn);
    }
    const full = runs.filter((r) => !r.nodes.every(nothing));
    // A mark on a line of its own leaves an empty paragraph behind.
    if (full.length === 0) return !marked || block.type === "tableCell";
    if (full.every((r) => r.side === full[0].side)) {
      block.children = runs.flatMap((r) => r.nodes);
      while (block.children[0]?.type === "break") block.children.shift();
      seat(block, full[0].side);
      return true;
    }
    block.children = full.flatMap((r): MdNode[] => {
      if (!r.side) return r.nodes;
      const nodes = r.nodes.slice(r.nodes.findIndex((n) => n.type !== "break"), r.nodes.findLastIndex((n) => n.type !== "break") + 1);
      return [{ type: "emphasis", data: { hName: "span", hProperties: { className: ["own-line", `to-${r.side}`] } }, children: nodes }];
    });
    return true;
  });
}

/** Removes every alignment mark from inside a node, and says which ones there were. */
function takeOut(node: MdNode): string[] {
  const found: string[] = [];
  node.children = node.children?.filter((child) => {
    if (child.type === SIDE) found.push(child.value!);
    else found.push(...takeOut(child));
    return child.type !== SIDE;
  });
  return found;
}
