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
