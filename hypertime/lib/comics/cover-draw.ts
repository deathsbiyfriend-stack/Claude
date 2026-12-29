import { contrast, mix } from "../accent";
import { place } from "../cards/crop";
import { FRAMES } from "../cards/frames";
import { COVER, type CoverDesign } from "./cover-design";
import { GRAIN } from "./grain";
import type { Dress } from "./interior";
import { PUBLISHER, RATINGS, type Rating } from "./kinds";
import { breakTitle, logoPath, textPath, wrap, type LetterFont, type Letters, type LogoShape, type PrintFont } from "./letters";
import { imprintMark } from "./marks";

/**
 * Draws a cover, bottom layer to top, as one SVG. The studio shows it as it is, and lib/comics/print.ts turns the same drawing
 * into a picture. All words are outlines, so it needs no fonts, and nothing a player typed ends up in it as text.
 */
type Pic = { href: string; width: number; height: number };
export type CoverFacts = {
  art: Pic | null;
  faces: { id: string; href: string }[];
  /** Null for a cover that is not made for a run yet. */
  rating: Rating | null;
  annual: boolean;
  /** The creator's own imprint, which takes the publisher's place in the corner. */
  imprint: { name: string; logo: Pic | null } | null;
  dress: Dress;
  /** "Written by … Art by …", unless the cover says something else. */
  credits: string;
  /** Always draws the same bars and stars for the same comic. */
  seed: string;
};

const { width: W, height: H } = COVER;
const n = (v: number) => Math.round(v * 10) / 10;
const safe = (href: string) => (/^(data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+|\/(?:api\/files|art)\/[\w./-]+)$/.test(href) ? href : "");
/** The small print every cover needs, next to the font of its title. */
export const lettersFor = (design: CoverDesign): PrintFont[] => [...new Set<PrintFont>([design.logo.font, "print", "headline", "caption", "comic"])];

function random(seed: string) {
  let s = [...seed].reduce((v, c) => (v * 31 + c.charCodeAt(0)) >>> 0, 11) || 1;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}
const burst = (cx: number, cy: number, far: number, near: number, points = 16) =>
  `M${Array.from({ length: points * 2 }, (_, i) => {
    const [a, d] = [(i * Math.PI) / points, i % 2 ? near : far * (0.94 + 0.06 * Math.cos(i * 3))];
    return `${n(cx + d * Math.sin(a))} ${n(cy - d * Math.cos(a))}`;
  }).join("L")}Z`;

export function drawCover(design: CoverDesign, facts: CoverFacts, letters: Letters, id = "c"): string {
  const print = letters.print!;
  const caption = letters.caption ?? print;
  const defs: string[] = [];
  const out: string[] = [];
  const ref = (name: string) => `url(#${id}-${name})`;
  const def = (name: string, make: (id: string) => string) => {
    defs.push(make(`${id}-${name}`));
    return ref(name);
  };
  const gradient = (name: string, stops: [at: number, color: string, opacity?: number][], turn = 90) =>
    def(name, (i) => `<linearGradient id="${i}" x1="0" y1="0" x2="1" y2="0" gradientTransform="rotate(${turn} .5 .5)">${stops.map(([at, c, o = 1]) => `<stop offset="${at}" stop-color="${c}"${o < 1 ? ` stop-opacity="${o}"` : ""}/>`).join("")}</linearGradient>`);
  const words = (font: LetterFont, text: string, at: Parameters<typeof textPath>[2], fill: string, extra = "") => {
    const shape = textPath(font, text, at);
    return { svg: `<path d="${shape.d}" fill="${fill}"${extra}/>`, ...shape };
  };

  // ---- 1. Backdrop
  const { from, to, kind } = design.backdrop;
  const rnd = random(facts.seed);
  if (kind === "solid") out.push(`<rect width="${W}" height="${H}" fill="${from}"/>`);
  else if (kind === "gradient" || kind === "leak" || kind === "dots" || kind === "city" || kind === "stars") {
    out.push(`<rect width="${W}" height="${H}" fill="${gradient("sky", kind === "stars" ? [[0, mix(from, "#000000", 0.45)], [0.55, from], [1, mix(from, to, 0.55)]] : kind === "city" ? [[0, from], [0.75, to], [1, from]] : [[0, from], [1, to]])}"/>`);
    if (kind === "leak") out.push(`<ellipse cx="${W * 0.95}" cy="${H * 0.2}" rx="620" ry="760" fill="${def("leak", (i) => `<radialGradient id="${i}"><stop offset="0" stop-color="${mix(to, "#ffffff", 0.45)}" stop-opacity=".95"/><stop offset="1" stop-color="${to}" stop-opacity="0"/></radialGradient>`)}"/>`);
    if (kind === "dots") {
      def("bigdots", (i) => `<pattern id="${i}" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="23" cy="23" r="15" fill="${mix(from, "#ffffff", 0.22)}"/></pattern>`);
      out.push(`<rect width="${W}" height="${H}" fill="${ref("bigdots")}" mask="${def("bigfade", (i) => `<mask id="${i}"><rect width="${W}" height="${H}" fill="${gradient("bigfade-g", [[0, "#ffffff"], [0.8, "#000000"]])}"/></mask>`)}"/>`);
    }
    if (kind === "stars") {
      let d = "";
      for (let i = 0; i < 170; i++) {
        const [x, y, r] = [rnd() * W, rnd() * H, 0.8 + rnd() * rnd() * 5];
        d += `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;
      }
      out.push(`<path d="${d}" fill="#ffffff" opacity=".85"/>`);
    }
    if (kind === "city") {
      for (const [tone, base, tall] of [[mix(to, from, 0.45), 900, 420], [mix(from, "#000000", 0.35), 1080, 520]] as const) {
        let d = `M0 ${H}`;
        let lit = "";
        for (let x = 0; x < W; ) {
          const w = 46 + rnd() * 92;
          const y = base - rnd() * tall;
          d += `V${n(y)}H${n(x + w)}`;
          for (let k = 0; k < 7; k++) if (rnd() > 0.55) lit += `M${n(x + 10 + rnd() * (w - 26))} ${n(y + 24 + rnd() * 300)}h9v14h-9Z`;
          x += w;
        }
        out.push(`<path d="${d}V${H}Z" fill="${tone}"/><path d="${lit}" fill="${mix(to, "#ffffff", 0.55)}" opacity=".7"/>`);
      }
    }
  } else {
    out.push(`<rect width="${W}" height="${H}" fill="${from}"/>`);
    let d = "";
    for (let i = 0; i < 18; i++) {
      const [a, b] = [(i * Math.PI) / 9, (i * Math.PI) / 9 + Math.PI / 18];
      d += `M${W / 2} ${H * 0.55}L${n(W / 2 + 1700 * Math.sin(a))} ${n(H * 0.55 - 1700 * Math.cos(a))}L${n(W / 2 + 1700 * Math.sin(b))} ${n(H * 0.55 - 1700 * Math.cos(b))}Z`;
    }
    out.push(`<path d="${d}" fill="${to}"/>`);
  }

  // ---- 2. Main art, with its colours and its shape
  if (facts.art && safe(facts.art.href)) {
    const { mask, grade } = design.art;
    // Two shapes leave a border of backdrop around the picture.
    const box = mask === "circle" ? { x: 90, y: 300, w: 820, h: 820 } : mask === "window" ? { x: 70, y: 330, w: 860, h: 960 } : { x: 0, y: 0, w: W, h: H };
    const p = place(facts.art, box.w / box.h, design.art);
    const image = `<image href="${safe(facts.art.href)}" x="${n(box.x + (p.left / 100) * box.w)}" y="${n(box.y + (p.top / 100) * box.h)}" width="${n((p.width / 100) * box.w)}" height="${n((p.height / 100) * box.h)}" preserveAspectRatio="none"${grade === "full" ? "" : ` filter="${grading(grade)}"`}/>`;
    const clip = (shape: string) => ` clip-path="${def("art", (i) => `<clipPath id="${i}">${shape}</clipPath>`)}"`;
    // Only the one that is used, because they share a name.
    const cut = {
      none: () => "",
      fade: () => ` mask="${def("art", (i) => `<mask id="${i}"><rect width="${W}" height="${H}" fill="${gradient("fade", [[0, "#ffffff"], [0.58, "#ffffff"], [0.96, "#000000"]])}"/></mask>`)}"`,
      circle: () => clip(`<circle cx="500" cy="710" r="410"/>`),
      slant: () => clip(`<path d="M0 250L${W} 90V${H - 190}L0 ${H - 40}Z"/>`),
      strips: () => clip(`<path d="M40 250L330 200V1380L40 1430ZM355 196L645 146V1326L355 1376ZM670 142L960 92V1272L670 1322Z"/>`),
      window: () => clip(`<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="10"/>`),
    }[mask]();
    if (mask === "circle") out.push(`<circle cx="500" cy="710" r="428" fill="${to}"/>`);
    if (mask === "window") out.push(`<rect x="${box.x - 12}" y="${box.y - 12}" width="${box.w + 24}" height="${box.h + 24}" rx="16" fill="${mix(from, "#000000", 0.6)}"/>`);
    out.push(`<g${cut}>${image}</g>`);
  }
  function grading(kind: Exclude<CoverDesign["art"]["grade"], "full">) {
    const grey = `<feColorMatrix type="matrix" values=".3 .59 .11 0 0 .3 .59 .11 0 0 .3 .59 .11 0 0 0 0 0 1 0" result="g"/>`;
    const channel = (hex: string, at: number) => (Number.parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(3);
    const [dark, light] = [mix(from, "#000000", 0.72), mix(to, "#ffffff", 0.35)];
    const inside = {
      muted: `<feColorMatrix type="saturate" values=".45"/>`,
      mono: `${grey}<feComponentTransfer>${["R", "G", "B"].map((c) => `<feFunc${c} type="linear" slope="1.35" intercept="-.16"/>`).join("")}</feComponentTransfer>`,
      duo: `${grey}<feComponentTransfer>${(["R", "G", "B"] as const).map((c, i) => `<feFunc${c} type="table" tableValues="${channel(dark, 1 + i * 2)} ${channel(mix(from, to, 0.5), 1 + i * 2)} ${channel(light, 1 + i * 2)}"/>`).join("")}</feComponentTransfer>`,
      // Pencil: the picture laid over its own blurred negative leaves only the edges.
      sketch: `${grey}<feComponentTransfer in="g" result="i">${["R", "G", "B"].map((c) => `<feFunc${c} type="table" tableValues="1 0"/>`).join("")}</feComponentTransfer><feGaussianBlur in="i" stdDeviation="5" result="b"/><feBlend in="b" in2="g" mode="color-dodge" result="s"/><feComponentTransfer in="s">${["R", "G", "B"].map((c) => `<feFunc${c} type="gamma" exponent="2.6"/>`).join("")}</feComponentTransfer>`,
    }[kind];
    return def(`grade-${kind}`, (i) => `<filter id="${i}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">${inside}</filter>`);
  }

  // ---- 3. Cast strip
  const faces = facts.faces.filter((f) => safe(f.href)).slice(0, 7);
  if (faces.length > 0) {
    const { slot, shape } = design.cast;
    const count = faces.length;
    const side = slot === "side";
    const gap = 14;
    // The faces share the width, but no face gets bigger than a third of it.
    const w = side ? Math.min(150, (H - 760 - gap * (count - 1)) / count / 1.12) : Math.min(230, (W - 90 - gap * (count - 1)) / count);
    const h = shape === "circle" ? w : w * (side ? 1.12 : 1.22);
    const long = count * w + gap * (count - 1);
    const y0 = { bottom: H - 206 - h, top: 470, row: 790, side: 470 }[slot];
    faces.forEach((f, i) => {
      const x = side ? W - 44 - w : (W - long) / 2 + i * (w + gap);
      const y = side ? y0 + i * (h + gap) : y0;
      const lean = shape === "slant" ? Math.min(24, w * 0.14) : 0;
      const path = shape === "circle" ? `M${n(x)} ${n(y + h / 2)}a${n(w / 2)} ${n(w / 2)} 0 1 0 ${n(w)} 0a${n(w / 2)} ${n(w / 2)} 0 1 0 ${n(-w)} 0Z` : `M${n(x + lean)} ${n(y)}H${n(x + w)}L${n(x + w - lean)} ${n(y + h)}H${n(x)}Z`;
      const p = place({ width: 3, height: 4 }, w / h, { x: 0.5, y: 0.3, zoom: 1.25 });
      const clip = def(`face-${i}`, (k) => `<clipPath id="${k}"><path d="${path}"/></clipPath>`);
      out.push(
        `<path d="${path}" fill="${design.border.kind === "none" ? "#000000" : design.border.color}" stroke="#000000" stroke-width="16" stroke-linejoin="round"/><g clip-path="${clip}"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${to}"/><image href="${safe(f.href)}" x="${n(x + (p.left / 100) * w)}" y="${n(y + (p.top / 100) * h)}" width="${n((p.width / 100) * w)}" height="${n((p.height / 100) * h)}" preserveAspectRatio="none"/></g><path d="${path}" fill="none" stroke="#ffffff" stroke-width="7" stroke-linejoin="round"/>`,
      );
    });
  }

  // ---- 4. Effects over everything so far
  const e = design.effects;
  if (e.wash > 0) out.push(`<rect width="${W}" height="${H}" fill="${e.washColor}" opacity="${n(e.wash) / 130}" style="mix-blend-mode:color"/>`);
  if (e.lines > 0) {
    let d = "";
    for (let i = 0; i < 26 + e.lines / 2; i++) {
      const a = rnd() * Math.PI * 2;
      const [near, thin] = [430 + rnd() * 330, 0.004 + rnd() * 0.012];
      const at = (angle: number, r: number) => `${n(W / 2 + r * Math.sin(angle))} ${n(H * 0.5 - r * 1.35 * Math.cos(angle))}`;
      d += `M${at(a, near)}L${at(a - thin, 1300)}L${at(a + thin, 1300)}Z`;
    }
    out.push(`<path d="${d}" fill="#ffffff" opacity="${(0.25 + e.lines / 160).toFixed(2)}"/>`);
  }
  if (e.shade > 0) {
    const s = e.shade / 100;
    out.push(`<rect width="${W}" height="${H}" fill="${gradient("shade", [[0, "#000000", 0.75 * s], [0.3, "#000000", 0], [0.6, "#000000", 0], [1, "#000000", 0.92 * s]])}"/>`);
  }
  if (e.dots > 0) {
    const r = 1.5 + (e.dots / 100) * 3.2;
    out.push(`<rect width="${W}" height="${H}" fill="${def("dots", (i) => `<pattern id="${i}" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="6.5" cy="6.5" r="${n(r)}" fill="#000000"/></pattern>`)}" opacity="${(0.1 + e.dots / 420).toFixed(2)}"/>`);
  }
  if (e.grain > 0) out.push(`<rect width="${W}" height="${H}" fill="${def("grain", (i) => `<pattern id="${i}" width="144" height="144" patternUnits="userSpaceOnUse"><image href="${GRAIN}" width="144" height="144" preserveAspectRatio="none"/></pattern>`)}" opacity="${(e.grain / 150).toFixed(2)}"/>`);

  // ---- 6. Trade dress. It is worked out before the title, because the title has to go around it.
  const dress: string[] = [];
  const { paper, ink } = design.dress;
  // The first colour of this cover that shows up on the paper of the mark.
  const accent = [design.logo.fill, design.logo.to, design.logo.shadow, to, from].find((c) => contrast(c, paper) > 2.2 && contrast(c, ink) > 1.3) ?? "#c1121f";
  const price = design.book ? "" : design.dress.price || facts.dress.price;
  const date = design.dress.date || facts.dress.coverDate;
  const number = design.dress.number;
  const shown = design.book ? (number ? `VOL. ${number}` : "") : number ? `#${number}` : "";
  // A thick border needs room at the top.
  const rim = { none: 0, thin: 0, thick: 18, double: 30, panel: 30, hud: 26, ornate: 34, film: 0 }[design.border.kind];
  let top = 44 + rim;
  let left = 44;
  const mark = (x: number, y: number, size: number, on: { ink: string; paper: string }) => {
    const own = facts.imprint;
    if (own?.logo && safe(own.logo.href)) {
      const scale = Math.min(size / own.logo.width, size / own.logo.height);
      return `<image href="${safe(own.logo.href)}" x="${n(x + (size - own.logo.width * scale) / 2)}" y="${n(y + (size - own.logo.height * scale) / 2)}" width="${n(own.logo.width * scale)}" height="${n(own.logo.height * scale)}"/>`;
    }
    if (own) {
      const font = letters.headline ?? print;
      const lines = wrap(font, own.name.toUpperCase(), size * 0.2, size, 3);
      return lines.map((l, i) => words(font, l, { x: x + size / 2, y: y + size / 2 + (i - (lines.length - 1) / 2 + 0.36) * size * 0.27, size: size * 0.2, align: "middle", fit: size }, on.ink).svg).join("");
    }
    return `<g transform="translate(${n(x)} ${n(y)}) scale(${n((size / 100) * 1000) / 1000})">${imprintMark(facts.dress.mark, { ...on, accent }, letters)}</g>`;
  };
  if (facts.annual) {
    const band = letters.headline ?? print;
    dress.push(`<path d="M0 0H${W}V104H0Z" fill="${ink}"/><path d="M0 104H${W}V112H0Z" fill="${accent}"/>`, words(band, "GIANT-SIZE ANNUAL", { x: W / 2, y: 82, size: 62, align: "middle", tracking: 40, fit: W - 90 }, paper).svg);
    top = 142;
  }
  const publisher = PUBLISHER;
  const place_ = design.dress.place;
  if (place_ === "strip") {
    dress.push(`<path d="M0 ${facts.annual ? 112 : 0}H${W}V${top + 26}H0Z" fill="${paper}"/><path d="M0 ${top + 26}h${W}v6H0Z" fill="${ink}"/>`);
    const y = top + 26 - (facts.annual ? 16 : 24);
    const bits = [shown, date.toUpperCase(), price.toUpperCase()].filter(Boolean).join("   •   ");
    dress.push(words(print, facts.imprint ? facts.imprint.name.toUpperCase() : publisher, { x: 38 + rim / 2, y, size: 22, tracking: 90, fit: 430 }, ink).svg, words(print, bits, { x: W - 38 - rim / 2, y, size: 22, align: "right", tracking: 40, fit: 460 }, ink).svg);
    top += 62;
    if (!facts.imprint || facts.imprint.logo) {
      dress.push(mark(38, top, 104, { ink, paper }));
    }
  } else if (place_ === "corner") {
    const w = 176;
    const rows: { text: string; size: number; font: LetterFont }[] = [];
    if (shown) rows.push({ text: shown, size: 50, font: letters.headline ?? print });
    if (price) rows.push({ text: price.toUpperCase(), size: 19, font: print });
    if (date) rows.push({ text: date.toUpperCase(), size: 17, font: print });
    let y = top + 14 + 148;
    const lines = rows.map((r) => {
      y += r.size + (r.size > 30 ? 20 : 15);
      return words(r.font, r.text, { x: left + w / 2, y, size: r.size, align: "middle", fit: w - 26 }, ink).svg;
    });
    dress.push(`<rect x="${left}" y="${top}" width="${w}" height="${n(y - top + 18)}" fill="${paper}" stroke="${ink}" stroke-width="6"/>`, mark(left + 16, top + 12, w - 32, { ink, paper }), ...lines);
    left += w + 28;
  } else if (place_ === "foot") {
    dress.push(mark(44, top, 110, { ink, paper }));
  } else {
    dress.push(mark(44, top, 92, { ink, paper: design.dress.paper }));
    if (shown) dress.push(words(letters.headline ?? print, shown, { x: W - 46, y: top + 62, size: 56, align: "right" }, paper, ` stroke="${ink}" stroke-width="5" paint-order="stroke" stroke-linejoin="round"`).svg);
  }
  if (facts.dress.number !== "plain" && shown && place_ !== "corner" && place_ !== "quiet" && !design.book) {
    // The number again, big enough to read from across the shop.
    const [cx, cy, r] = [W - 96, top + (place_ === "strip" ? 52 : 56), 54];
    dress.push(facts.dress.number === "circle" ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${paper}" stroke="${ink}" stroke-width="7"/>` : `<rect x="${cx - r}" y="${cy - r * 0.8}" width="${r * 2}" height="${r * 1.6}" fill="${paper}" stroke="${ink}" stroke-width="7"/>`, words(letters.headline ?? print, shown, { x: cx, y: cy + 20, size: 40, align: "middle", fit: r * 1.6 }, ink).svg);
  }

  // The bottom row: barcode on one side, the stamp of the Comic Code on the other.
  const foot: string[] = [];
  let footLeft = 44;
  let footRight = W - 44;
  const footY = H - 44;
  if (!design.book && (place_ === "foot" || place_ === "corner") && facts.dress.barcode !== "none") {
    const [w, h] = [214, place_ === "foot" ? 132 : 104];
    const bars = random(facts.seed);
    let d = "";
    if (facts.dress.barcode === "bars") for (let x = 12; x < w - 74; ) {
      const b = 2 + Math.round(bars() * 5);
      d += `M${footLeft + x} ${footY - h + 12}h${b}v${h - 40}h${-b}Z`;
      x += b + 2 + Math.round(bars() * 5);
    }
    else for (let x = 12; x < w - 74; x += 15) {
      const tall = 18 + bars() * (h - 62);
      d += `M${footLeft + x} ${n(footY - 28 - tall)}h12v${n(tall)}h-12Z`;
    }
    foot.push(`<rect x="${footLeft}" y="${footY - h}" width="${w}" height="${h}" fill="#ffffff"/><path d="${d}" fill="#0b0c10"/>`);
    const tail = Array.from({ length: 9 }, () => Math.floor(bars() * 10)).join("");
    foot.push(words(print, tail, { x: footLeft + 12, y: footY - 9, size: 12, tracking: 170, fit: w - 88 }, "#0b0c10").svg);
    if (shown) foot.push(words(letters.headline ?? print, shown, { x: footLeft + w - 36, y: footY - h / 2 + 6, size: 32, align: "middle", fit: 56 }, "#0b0c10").svg);
    if (price) foot.push(words(print, price.toUpperCase(), { x: footLeft + w - 36, y: footY - 14, size: 13, align: "middle", fit: 58 }, "#0b0c10").svg);
    footLeft += w + 24;
  }
  if (facts.rating && facts.dress.rating) {
    const [w, h] = [104, 132];
    const [x, y] = [footRight - w, footY - h];
    const { mark: rating } = RATINGS[facts.rating];
    const red = facts.rating === "ADULTS_ONLY" ? "#b3141c" : facts.rating === "MATURE" ? "#7a1f8f" : "#0b0c10";
    const lines = rating.split(" ");
    // A postage stamp: the teeth are a dotted line in the colour of the paper.
    foot.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-dasharray="0 14.6"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/><rect x="${x + 7}" y="${y + 7}" width="${w - 14}" height="${h - 14}" fill="none" stroke="${red}" stroke-width="3.5"/><rect x="${x + 7}" y="${y + 32}" width="${w - 14}" height="${h - 64}" fill="${red}"/>`,
      words(print, "RATED", { x: x + w / 2, y: y + 26, size: 12, align: "middle", tracking: 140, fit: w - 30 }, red).svg,
      ...lines.map((l, i) => words(letters.headline ?? print, l, { x: x + w / 2, y: y + h / 2 + (lines.length > 1 ? (i === 0 ? -5 : 25) : 11), size: 24, align: "middle", fit: w - 28 }, "#ffffff").svg),
      words(print, "COMIC CODE", { x: x + w / 2, y: y + h - 14, size: 10, align: "middle", tracking: 60, fit: w - 26 }, red).svg,
    );
    footRight -= w + 24;
  }

  // ---- 5. The title
  const logo = design.logo;
  let below = 0;
  const font = letters[logo.font];
  if (font && logo.text) {
    const corner = place_ === "corner" && logo.place === "top";
    const free = corner ? W - left - 44 : W - 88;
    const width = (free * logo.size) / 100;
    const upper = logo.font === "script" || logo.font === "gothic" ? logo.text : logo.text.toUpperCase();
    const lines = upper.includes("/") ? upper.split("/").map((l) => l.trim()).filter(Boolean) : breakTitle(font, upper);
    let shape: LogoShape = logoPath(font, lines, { width, warp: logo.warp, bend: logo.bend });
    const most = H * (logo.place === "middle" ? 0.3 : 0.33);
    const scale = Math.min(1, most / shape.height);
    shape = { d: shape.d, width: shape.width * scale, height: shape.height * scale };
    const x = corner ? left + (free - shape.width) / 2 : (W - shape.width) / 2;
    const kicker = logo.kicker ? 46 : 0;
    const subtitle = logo.subtitle ? 58 : 0;
    const under = (place_ === "strip" || place_ === "foot" || place_ === "quiet") && logo.place === "top" ? 128 : 0;
    const bottomRow = Math.max(foot.length > 0 ? 176 : 90, design.credits.on ? 120 : 0);
    const cast = faces.length > 0 && design.cast.slot === "bottom" ? 330 : 0;
    const y = logo.place === "top" ? top + under + kicker : logo.place === "middle" ? H * 0.52 - shape.height / 2 : H - bottomRow - 30 - subtitle - cast - shape.height;
    defs.push(`<path id="${id}-title" d="${shape.d}"/>`);
    below = y + shape.height + subtitle;
    const at = `translate(${n(x)} ${n(y)})${scale < 1 ? ` scale(${scale.toFixed(4)})` : ""}`;
    const place = (attrs: string, dx = 0, dy = 0) => `<use href="#${id}-title"${dx || dy ? ` x="${dx}" y="${dy}"` : ""} ${attrs}/>`;
    const thick = Math.max(6, Math.min(20, shape.height / scale / 18));
    const line = (color: string, w: number) => `stroke="${color}" stroke-width="${n(w)}" stroke-linejoin="round"`;
    const light = mix(logo.fill, "#ffffff", 0.75);
    const dark = mix(logo.fill, "#000000", 0.45);
    const shape_: Record<CoverDesign["logo"]["effect"], () => string> = {
      flat: () => (logo.shadow === logo.fill ? "" : place(`fill="${logo.shadow}" opacity=".7"`, 5, 7)) + place(`fill="${logo.fill}"`),
      outlined: () => place(`fill="${logo.shadow}" ${line(logo.shadow, thick * 3.4)}`, 0, 4) + place(`fill="${logo.stroke}" ${line(logo.stroke, thick * 1.8)}`) + place(`fill="${logo.fill}"`),
      gradient: () => place(`fill="${logo.shadow}" ${line(logo.shadow, thick * 1.6)}`, 4, 8) + place(`fill="${logo.stroke}" ${line(logo.stroke, thick * 1.6)}`) + place(`fill="${gradient("logo", [[0, logo.fill], [1, logo.to]])}"`),
      metallic: () =>
        place(`fill="${logo.shadow}" ${line(logo.shadow, thick * 2)}`, 5, 9) + place(`fill="${logo.stroke}" ${line(logo.stroke, thick * 2)}`) + place(`fill="${light}" ${line(light, thick * 0.7)}`) + place(`fill="${gradient("logo", [[0, light], [0.3, logo.fill], [0.47, logo.to], [0.53, light], [0.75, logo.fill], [1, logo.to]])}"`),
      chrome: () =>
        place(`fill="${logo.shadow}" ${line(logo.shadow, thick * 2.8)}`) + place(`fill="${logo.stroke}" ${line(logo.stroke, thick * 1.6)}`) + place(`fill="${gradient("logo", [[0, mix(logo.fill, "#5aa9ff", 0.45)], [0.32, "#ffffff"], [0.49, mix(logo.fill, "#bcd8ff", 0.5)], [0.5, mix(logo.to, "#000000", 0.62)], [0.62, logo.to], [0.86, mix(logo.to, "#ffffff", 0.7)], [1, "#ffffff"]])}" stroke="#ffffff" stroke-width="2.5"`),
      embossed: () => place(`fill="${logo.shadow}" ${line(logo.shadow, thick)}`, 6, 9) + place(`fill="${light}" ${line(light, 3)}`, -4, -4) + place(`fill="${dark}" ${line(dark, 3)}`, 4, 4) + place(`fill="${logo.fill}"`),
      extrude: () => {
        const deep = Math.round(Math.min(34, shape.height / scale / 9));
        let block = "";
        for (let i = deep; i > 0; i -= 3) block += place(`fill="${mix(logo.shadow, "#000000", 0.12 + (0.35 * i) / deep)}" ${line(logo.stroke, thick * 0.9)}`, n(i * 0.55), i);
        return block + place(`fill="${logo.stroke}" ${line(logo.stroke, thick * 1.7)}`) + place(`fill="${gradient("logo", [[0, light], [0.28, logo.fill], [1, logo.fill]])}"`);
      },
      glow: () => {
        const blur = def("glow", (i) => `<filter id="${i}" x="-.2" y="-.4" width="1.4" height="1.8"><feGaussianBlur stdDeviation="${n(thick * 1.5)}"/></filter>`);
        return place(`fill="${logo.shadow}" ${line(logo.shadow, thick * 3)} filter="${blur}"`) + place(`fill="${logo.shadow}" ${line(logo.shadow, thick * 1.2)} filter="${blur}"`) + place(`fill="${logo.fill}" ${line(logo.to, thick * 0.35)}`);
      },
    };
    if (logo.kicker) out.push(words(print, logo.kicker.toUpperCase(), { x: x + shape.width / 2, y: y - 18, size: 25, align: "middle", tracking: 130, fit: shape.width * 0.94 }, logo.fill, ` stroke="${logo.stroke}" stroke-width="7" paint-order="stroke" stroke-linejoin="round"`).svg);
    out.push(`<g transform="${at}">${shape_[logo.effect]()}</g>`);
    if (logo.subtitle) out.push(words(print, logo.subtitle.toUpperCase(), { x: x + shape.width / 2, y: y + shape.height + 58, size: 30, align: "middle", tracking: 60, fit: shape.width * 0.96 }, logo.fill, ` stroke="${logo.stroke}" stroke-width="8" paint-order="stroke" stroke-linejoin="round"`).svg);
  }
  out.push(...dress);

  // ---- 7. Credits, between the barcode and the stamp
  const credit = design.credits.text || facts.credits;
  const variant = design.variant.text;
  if (design.credits.on && credit) {
    const wide = footRight - footLeft;
    const lines = wrap(print, credit.toUpperCase(), 19, wide, variant ? 2 : 3);
    lines.forEach((l, i) => out.push(words(print, l, { x: (footLeft + footRight) / 2, y: footY - 8 - (lines.length - 1 - i) * 32 - (variant ? 40 : 0), size: 19, align: "middle", tracking: 55, fit: wide }, design.credits.ink, ` stroke="${contrastOf(design.credits.ink)}" stroke-width="5" stroke-opacity=".75" paint-order="stroke" stroke-linejoin="round"`).svg));
  }
  // ---- 8. Which variant it is
  if (variant) {
    const line = words(print, variant.toUpperCase(), { x: (footLeft + footRight) / 2, y: footY - 9, size: 17, align: "middle", tracking: 90, fit: footRight - footLeft - 40 }, paper);
    out.push(`<rect x="${n((footLeft + footRight - line.width) / 2 - 18)}" y="${footY - 40}" width="${n(line.width + 36)}" height="42" fill="${ink}"/>`, line.svg);
  }
  out.push(...foot);
  // The publisher of record stays on the cover, whoever's imprint is in the corner.
  if (facts.imprint) out.push(words(print, `A ${publisher} IMPRINT`, { x: W / 2, y: H - 14, size: 12, align: "middle", tracking: 130 }, design.credits.ink, ` stroke="${contrastOf(design.credits.ink)}" stroke-width="4" stroke-opacity=".7" paint-order="stroke" stroke-linejoin="round"`).svg);

  // ---- 9. Teaser
  const t = design.teaser;
  if (t.kind !== "none" && t.text) {
    const right = t.side === "right";
    if (t.kind === "burst") {
      const comic = letters.comic ?? print;
      const [cx, cy, r] = [right ? W - 178 : 178, 830, 158];
      const lines = wrap(comic, t.text.toUpperCase(), 44, r * 1.45, 4);
      const size = Math.min(58, (r * 1.15) / lines.length / 1.05);
      out.push(
        `<g transform="rotate(${right ? 8 : -8} ${cx} ${cy})"><path d="${burst(cx + 7, cy + 9, r, r * 0.76)}" fill="#000000" opacity=".55"/><path d="${burst(cx, cy, r, r * 0.76)}" fill="${t.fill}" stroke="${t.ink}" stroke-width="7" stroke-linejoin="round"/>${lines.map((l, i) => words(comic, l, { x: cx, y: cy + (i - (lines.length - 1) / 2) * size * 1.18 + size / 2, size, align: "middle", fit: r * 1.42 }, t.ink).svg).join("")}</g>`,
      );
    } else if (t.kind === "ribbon") {
      const ribbon = design.logo.place === "middle" ? Math.round(below + 44) : 960;
      const line = words(letters.headline ?? print, t.text.toUpperCase(), { x: right ? W - 60 : 60, y: ribbon + 52, size: 40, align: right ? "right" : "left", fit: W - 240 }, t.ink);
      const w = line.width + 120;
      out.push(right ? `<path d="M${W} ${ribbon}H${n(W - w)}L${n(W - w + 34)} ${ribbon + 35}L${n(W - w)} ${ribbon + 70}H${W}Z" fill="${t.fill}" stroke="${t.ink}" stroke-width="4"/>${line.svg}` : `<path d="M0 ${ribbon}H${n(w)}L${n(w - 34)} ${ribbon + 35}L${n(w)} ${ribbon + 70}H0Z" fill="${t.fill}" stroke="${t.ink}" stroke-width="4"/>${line.svg}`);
    } else {
      const lines = wrap(caption, t.text, 27, 380, 5);
      const h = lines.length * 42 + 40;
      const [x, y] = [right ? W - 484 : 60, 1210 - h];
      out.push(`<rect x="${x + 7}" y="${y + 8}" width="424" height="${h}" fill="#000000" opacity=".5"/><rect x="${x}" y="${y}" width="424" height="${h}" fill="${t.fill}" stroke="${t.ink}" stroke-width="5"/>`, ...lines.map((l, i) => words(caption, l, { x: x + 212, y: y + 48 + i * 42, size: 27, align: "middle", fit: 388 }, t.ink).svg));
    }
  }

  // ---- 10. Border. Four of them are the frames from the card studio.
  const b = design.border;
  const box = (inset: number, w: number) => `<rect x="${inset}" y="${inset}" width="${W - 2 * inset}" height="${H - 2 * inset}" fill="none" stroke="${b.color}" stroke-width="${w}"/>`;
  if (b.kind === "thin") out.push(box(16, 5));
  else if (b.kind === "thick") out.push(box(9, 18));
  else if (b.kind === "double") out.push(box(10, 8), box(26, 4));
  else if (b.kind !== "none") {
    const tone: Record<string, string> = { accent: b.color, second: mix(b.color, "#000000", 0.35), glow: mix(b.color, "#ffffff", 0.5), paper, black: "#0b0c10", white: "#ffffff", bronze: "#8a5a10", gold: "#eab13a", pale: "#ffeeb5" };
    const marks = (FRAMES[b.kind].marks?.(150) ?? []).map((m) => `<path d="${m.d}" fill="${m.fill ? tone[m.fill] : "none"}"${m.stroke ? ` stroke="${tone[m.stroke]}" stroke-width="${m.width ?? 1}"` : ""}${m.opacity ? ` opacity="${m.opacity}"` : ""}${m.at ? ` transform="${m.at}"` : ""}/>`);
    out.push(box(6, 12), `<g transform="translate(25 37.5) scale(9.5)">${marks.join("")}</g>`);
  }
  return `<defs>${defs.join("")}</defs>${out.join("")}`;
}

/** The dark or the light to put behind small type, whichever is further from it. */
const contrastOf = (hex: string) => (Number.parseInt(hex.slice(1, 3), 16) * 0.3 + Number.parseInt(hex.slice(3, 5), 16) * 0.59 + Number.parseInt(hex.slice(5, 7), 16) * 0.11 > 128 ? "#000000" : "#ffffff");

export const coverSvg = (inside: string, attrs = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${attrs}>${inside}</svg>`;

/** The spine of a trade paperback: 110 wide, as tall as its cover. */
export function drawSpine(design: CoverDesign, facts: Pick<CoverFacts, "dress" | "imprint">, text: string, volume: number, letters: Letters): string {
  const font = letters.headline ?? letters.print!;
  const { from, to } = design.backdrop;
  const back = mix(from, "#000000", 0.35);
  const title = textPath(font, text.toUpperCase(), { x: 170, y: -38, size: 40, fit: 1010 });
  const v = textPath(font, String(volume), { x: 55, y: 84, size: 44, align: "middle", fit: 80 });
  const ink = contrastOf(back) === "#000000" ? "#101018" : "#ffffff";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 ${H}"><rect width="110" height="${H}" fill="${back}"/><rect width="110" height="118" fill="${to}"/><path d="${v.d}" fill="${contrastOf(to)}"/><path d="${title.d}" transform="rotate(90)" fill="${ink}"/><g transform="translate(13 ${H - 108}) scale(.84)">${imprintMark(facts.dress.mark, { ink: "#0b0c10", paper: "#ffffff", accent: to }, letters)}</g><path d="M0 0H8V${H}H0Z" fill="#ffffff" opacity=".14"/><path d="M98 0H110V${H}H98Z" fill="#000000" opacity=".28"/></svg>`;
}
