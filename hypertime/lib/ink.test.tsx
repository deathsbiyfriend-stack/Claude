import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Story } from "../components/story";

// Links get their page ready ahead of a click, which needs a router. There is none out here.
vi.mock("next/navigation", () => ({ useRouter: () => ({ prefetch() {} }) }));

const html = (text: string) => renderToStaticMarkup(<Story>{text}</Story>).replace(/^<div class="story">|<\/div>$/g, "");
const ink = (color: string, text: string) => `<span class="ink" style="--ink:${color}">${text}</span>`;
const FILE = "/api/files/0123abcd-0123-0123-0123-0123456789ab.webp";

describe("coloured text", () => {
  it("colours what is between the marks", () => {
    expect(html("a [color=#FF0000]b[/color] c")).toBe(`<p>a ${ink("#ff0000", "b")} c</p>`);
    expect(html("[color=crimson]b[/color]")).toBe(`<p>${ink("crimson", "b")}</p>`);
  });
  it("reaches through bold, italics and paragraphs", () => {
    expect(html("[color=#f00]a *b*\n\nc[/color] d")).toBe(`<p>${ink("#f00", "a ")}<em>${ink("#f00", "b")}</em></p>\n<p>${ink("#f00", "c")} d</p>`);
  });
  it("nests, and mixes with underline", () => {
    expect(html("[color=#f00]a[color=#00f]b[/color]c[/color]")).toBe(`<p>${ink("#f00", "a")}${ink("#00f", "b")}${ink("#f00", "c")}</p>`);
    expect(html("[u]a[/u]")).toBe(`<p><span class="underlined">a</span></p>`);
  });
  it("copes with brackets right after a mark, which Markdown reads as a link", () => {
    expect(html("[color=#f00](sigh)[/color](quietly)")).toBe(`<p>${ink("#f00", "(sigh)")}(quietly)</p>`);
  });
  it("leaves a mark with no partner as it was typed", () => {
    expect(html("[color=#f00]a")).toBe("<p>[color=#f00]a</p>");
    expect(html("a[/color] b")).toBe("<p>a[/color] b</p>");
    expect(html("`[u]a[/u]`")).toBe("<p><code>[u]a[/u]</code></p>");
  });
  it("lets nothing but a colour into the style", () => {
    expect(html("[color=red;background:url(x)]a[/color]")).not.toContain("style");
    expect(html('[color="><script>]a[/color]')).not.toContain("<script");
  });
});

describe("sizes and fonts", () => {
  it("makes words bigger, smaller, or drawn another way", () => {
    expect(html("[size=big]a[/size]")).toBe('<p><span style="font-size:1.35em;line-height:1.25">a</span></p>');
    expect(html("[size=small]a[/size]")).toBe('<p><span style="font-size:0.82em">a</span></p>');
    expect(html("[font=horror]a[/font]")).toBe('<p><span class="face one-weight" style="font-family:Creepster, sans-serif;font-size:calc(1.12em / var(--face, 1))">a</span></p>');
  });
  it("keeps them together with colour, and lets the innermost one win", () => {
    const out = html("[size=huge][color=#f00][font=typewriter]a[size=small]b[/size][/font][/color][/size]");
    expect(out).toContain('<span class="ink face one-weight" style="--ink:#f00;font-family:&quot;Special Elite&quot;, monospace;font-size:calc(1.9em / var(--face, 1));line-height:1.25">a</span>');
    expect(out).toContain("font-size:calc(0.82em / var(--face, 1))");
  });
  it("leaves anything it does not know as it was typed", () => {
    for (const text of ["[size=99px]a[/size]", "[font=Arial]a[/font]", "[font=book;color:red]a[/font]"]) expect(html(text)).toBe(`<p>${text}</p>`);
  });
});

describe("where lines sit", () => {
  it("moves a paragraph, a heading and a picture", () => {
    expect(html("[center]a **b**[/center]\n\nc")).toBe('<p class="to-center">a <strong>b</strong></p>\n<p>c</p>');
    expect(html("## [right]KENT FARM.[/right]")).toBe('<h3 class="to-right">KENT FARM.</h3>');
    expect(html(`[centre]![](${FILE}#10x10)[/centre]`)).toContain('<p class="to-center"><img');
    expect(html("**[center]a[/center]**")).toBe('<p class="to-center"><strong>a</strong></p>');
  });
  it("runs on over everything between two marks on lines of their own", () => {
    expect(html("[center]\n\na\n\n> b\n\n[/center]\n\nc")).toBe('<p class="to-center">a</p>\n<blockquote>\n<p class="to-center">b</p>\n</blockquote>\n<p>c</p>');
    expect(html("[center]\na\nb\n[/center]")).toBe('<p class="to-center">\na\nb\n</p>');
  });
  it("gives part of a paragraph a line of its own", () => {
    expect(html("a\n[center]b *c*[/center]\n[right]d[/right]")).toBe('<p>a\n<span class="own-line to-center">b <em>c</em></span><span class="own-line to-right">d</span></p>');
  });
  it("goes back to the outer side when an inner one ends", () => {
    expect(html("[center]a\n\n[right]b[/right]\n\nc[/center]")).toBe('<p class="to-center">a</p>\n<p class="to-right">b</p>\n<p class="to-center">c</p>');
  });
  it("copes with brackets right after a mark, and with one that has no partner", () => {
    expect(html("[center](softly)[/center]")).toBe('<p class="to-center">(softly)</p>');
    expect(html("[center]a")).toBe("<p>[center]a</p>");
  });
  it("keeps every cell of a table", () => {
    expect(html("| a | b |\n| - | - |\n| [center][/center] | [right]c[/right] |").match(/<td/g)).toHaveLength(2);
  });
});

describe("pictures", () => {
  it("shows ones uploaded here, at the right size before they load", () => {
    const out = html(`![Rooftop](${FILE}#1200x800)`);
    expect(out).toContain(`<img src="${FILE}" alt="Rooftop"`);
    expect(out).toContain("aspect-ratio:1200/800");
  });
  it("turns pictures from anywhere else into links, so a post cannot track its readers", () => {
    for (const src of ["https://example.com/a.png", `https://example.com${FILE}`, `${FILE}/../../x`]) expect(html(`![x](${src})`)).not.toContain("<img");
  });
});

it("still links @mentions, coloured or not", () => {
  expect(html("[u]@Bruce_W[/u]")).toContain('href="/u/Bruce_W"');
});
