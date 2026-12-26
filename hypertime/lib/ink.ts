/**
 * Coloured and underlined text in posts, which Markdown has no way to write:
 * [color=#ff8494]like this[/color] and [u]like this[/u].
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

const VALUE = "#[0-9a-f]{6}|#[0-9a-f]{3}|[a-z]{3,20}";
const MARK = new RegExp(`\\[(?:color=(${VALUE})|(u)|/(color|u))\\]`, "gi");
/** The inside of a mark on its own, for when Markdown mistook "[u](like this)" for a link. */
const BARE = new RegExp(`^(?:color=(?:${VALUE})|u|/(?:color|u))$`, "i");

type Point = { offset?: number };
export type MdNode = { type: string; value?: string; url?: string; children?: MdNode[]; data?: object; position?: { start: Point; end: Point } };
type Mark = { kind: "color" | "u"; color?: string; opens: boolean; live: boolean };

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
      const found = [...node.value!.matchAll(MARK)].map(([, color, u, close]): Mark => {
        const mark: Mark = { kind: (close ?? (u || "color")).toLowerCase() as Mark["kind"], color: color?.toLowerCase(), opens: !close, live: false };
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
    const styled = (value: string): MdNode[] => {
      if (!value) return [];
      const text: MdNode = { type: "text", value };
      const color = active.findLast((m) => m.kind === "color")?.color;
      const underlined = active.some((m) => m.kind === "u");
      if (!color && !underlined) return [text];
      const className = [color && "ink", underlined && "underlined"].filter(Boolean);
      // Both kinds of value were matched letter by letter above, so nothing else can get into the style.
      return [{ type: "emphasis", data: { hName: "span", hProperties: { className, ...(color && { style: `--ink: ${color}` }) } }, children: [text] }];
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
          if (mark.opens) active.push(mark);
          else active.splice(active.findLastIndex((m) => m.kind === mark.kind), 1);
        });
        return [...parts, ...styled(child.value.slice(last))];
      });
    };
    rebuild(tree);
  };
}
