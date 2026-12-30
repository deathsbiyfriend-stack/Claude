import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/components/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { Story } from "@/components/story";
import { fit, fromCopy, tidy, type Leaf } from "./paste";

/** Enough of a browser to read well-formed pages. */
function page(html: string): Leaf {
  type Made = Leaf & { childNodes: Made[] };
  const make = (nodeType: number, nodeName: string, nodeValue: string | null, own: Record<string, string> = {}): Made => ({ nodeType, nodeName, nodeValue, childNodes: [], getAttribute: (k) => own[k] ?? null });
  const root = make(1, "BODY", null);
  const path = [root];
  const words = (t: string) => t.replace(/&nbsp;/g, "\u00a0").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  for (const [bit, end, name, inside] of html.matchAll(/<(\/?)([a-z][\w:]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|[^<]+/gi)) {
    if (!name) path.at(-1)!.childNodes.push(make(3, "#text", words(bit)));
    else if (end) path.pop();
    else {
      const own = Object.fromEntries([...inside.matchAll(/([\w-]+)=(?:"([^"]*)"|'([^']*)'|(\S+))/g)].map(([, k, a, b, c]) => [k.toLowerCase(), words(a ?? b ?? c)]));
      const el = make(1, name.toUpperCase(), null, own);
      path.at(-1)!.childNodes.push(el);
      if (!/^(br|hr|img|meta|link)$/i.test(name) && !inside.endsWith("/")) path.push(el);
    }
  }
  expect(path.length, "the test page is well formed").toBe(1);
  return root;
}
const copy = (html: string, plain = "") => fromCopy(page(html), plain).text;
const shown = (text: string) => renderToStaticMarkup(<Story>{text}</Story>).replace(/^<div class="story">|<\/div>$/g, "");

/** What Google Docs puts on the clipboard. */
const span = (words: string, css = "") => `<span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:400;font-style:normal;font-variant:normal;text-decoration:none;vertical-align:baseline;white-space:pre;white-space:pre-wrap;${css}">${words}</span>`;
const para = (inside: string, css = "") => `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;${css}">${inside}</p>`;
const docs = (...parts: string[]) => `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1f2e3d4c-7fff">${parts.join("")}</b><br class="Apple-interchange-newline">`;

describe("from Google Docs", () => {
  it("keeps bold, italics, underlines and struck words", () => {
    expect(copy(docs(para(span("Kara ") + span("landed", "font-weight:700;") + span(" hard. ") + span("Too hard.", "font-style:italic;") + span(" ") + span("Always", "text-decoration:underline;") + span(" ") + span("never", "text-decoration:line-through;"))))).toBe("Kara **landed** hard. *Too hard.* [u]Always[/u] ~~never~~");
  });
  it("gives every paragraph its empty line, whether Enter was pressed once or twice", () => {
    expect(copy(docs(para(span("Kara landed hard.")), para(span("The street cracked."))))).toBe("Kara landed hard.\n\nThe street cracked.");
    expect(copy(docs(para(span("Kara landed hard.")), "<br />", para(span("The street cracked."))))).toBe("Kara landed hard.\n\nThe street cracked.");
    expect(copy(docs(para(span("One.")), "<br /><br /><br />", para(span("Two."))))).toBe("One.\n\nTwo.");
  });
  it("lets go of indents, which would turn a paragraph into code", () => {
    const tab = '<span class="Apple-tab-span" style="white-space:pre;">\t</span>';
    const text = copy(docs(para(span(tab) + span("Kara landed hard.")), para(span(`${tab}The street cracked.`)), para(span("&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Glass fell.")), para(span("Then quiet."), "text-indent: 36pt;")));
    expect(text).toBe("Kara landed hard.\n\nThe street cracked.\n\nGlass fell.\n\nThen quiet.");
    expect(shown(text)).not.toContain("<code>");
  });
  it("keeps what is in the middle or on the right", () => {
    expect(copy(docs(para(span("Chapter One", "font-weight:700;"), "text-align: center;"), para(span("It rained.")), para(span("Kara"), "text-align: right;"), para(span("All of it."), "text-align: justify;")))).toBe("[center]**Chapter One**[/center]\n\nIt rained.\n\n[right]Kara[/right]\n\nAll of it.");
  });
  it("reads headings, and the big letters of a title", () => {
    const text = copy(docs(para(span("The Long Fall", "font-size:26pt;")), para(span("It rained all night, and nobody in the city slept.")), `<h2 dir="ltr" style="line-height:1.38;margin-top:18pt;margin-bottom:6pt;">${span("Later", "font-size:16pt;font-weight:700;")}</h2>`, para(span("The rain stopped."))));
    expect(text).toBe("## The Long Fall\n\nIt rained all night, and nobody in the city slept.\n\n## Later\n\nThe rain stopped.");
    expect(copy(docs(para(span("Everything here is big.", "font-size:26pt;")), para(span("All of it.", "font-size:26pt;"))))).toBe("Everything here is big.\n\nAll of it.");
  });
  it("turns a row of signs into a break between scenes, not a heading or a box", () => {
    for (const sign of ["---", "***", "~~~", "===", "___", "* * *", "——————", "----------"]) {
      const text = copy(docs(para(span("She flew away.")), para(span(sign), "text-align: center;"), para(span("Later that night."))));
      expect(shown(text), sign).toBe("<p>She flew away.</p>\n<hr/>\n<p>Later that night.</p>");
    }
    expect(copy(docs(para(span("One.")), "<p><hr /></p>", para(span("Two."))))).toBe("One.\n\n***\n\nTwo.");
    expect(shown(copy(docs(para(span("~*~*~*~")), para(span("~~~ Later ~~~")), para(span("Then quiet.")))))).toBe("<p>~*~*~*~</p>\n<p>~~~ Later ~~~</p>\n<p>Then quiet.</p>");
  });
  it("leaves a dash that somebody speaks with alone", () => {
    expect(shown(copy(docs(para(span("- Stay back, she said.")), para(span("- No.")), para(span("+ And him.")))))).toBe("<p>– Stay back, she said.</p>\n<p>– No.</p>\n<p>+ And him.</p>");
  });
  it("keeps lists, and lists inside them", () => {
    const li = (words: string, kind: string) => `<li dir="ltr" style="list-style-type:${kind};font-size:11pt;color:#000000;font-weight:400;white-space:pre;" aria-level="1">${para(span(words)).replace("<p ", '<p role="presentation" ')}</li>`;
    const text = copy(docs(para(span("She packed:")), `<ul style="margin-top:0;margin-bottom:0;">${li("Rope", "disc")}${li("Maps", "disc")}<ul style="margin-top:0;margin-bottom:0;">${li("Gotham", "circle")}</ul><ul>${li("Metropolis", "circle")}</ul>${li("Tea", "disc")}</ul>`, `<ol style="margin-top:0;">${li("Go", "decimal")}${li("Win", "decimal")}</ol>`, para(span("And left."))));
    expect(text).toBe("She packed:\n\n- Rope\n- Maps\n  - Gotham\n  - Metropolis\n- Tea\n\n1. Go\n2. Win\n\nAnd left.");
    expect(shown(text).match(/<ul>/g)).toHaveLength(2);
  });
  it("keeps links, and names somebody was called by", () => {
    const link = (to: string, words: string) => `<a href="${to}" style="text-decoration:none;">${span(words, "color:#1155cc;text-decoration:underline;")}</a>`;
    expect(copy(docs(para(span("Read ") + link("https://example.com/a_(b)", "this") + span(" or ") + link("https://example.com/", "https://example.com/"))))).toBe("Read [this](https://example.com/a_%28b%29) or https://example.com/");
    expect(copy(docs(para(link("https://www.google.com/url?q=https://example.com/x&amp;sa=D", "Here") + link("#heading=h.1", " there") + link("javascript:alert(1)", " nowhere"))))).toBe("[Here](https://example.com/x) there nowhere");
    expect(copy('<p><a href="https://forum.example/u/kara">@kara</a> look</p>')).toBe("@kara look");
  });
  it("keeps a colour somebody chose, but not black, grey or the blue of a link", () => {
    expect(copy(docs(para(span("Red", "color:#cc0000;") + span(" and ") + span("grey", "color:#666666;") + span(" and ") + span("pink.", "color:rgb(234, 153, 153);font-weight:700;"))))).toBe("[color=#cc0000]Red[/color] and grey and [color=#ea9999]**pink.**[/color]");
  });
  it("keeps short lines together when the page does", () => {
    const text = copy(docs(para(span("Name: Kara")), para(span("Home: Krypton")), "<br />", para(span("She fell for a long time."))));
    expect(text).toBe("Name: Kara  \nHome: Krypton\n\nShe fell for a long time.");
    expect(shown(text)).toBe("<p>Name: Kara<br/>\nHome: Krypton</p>\n<p>She fell for a long time.</p>");
    const long = "The rain came down over the city, and nobody on the street looked up to see who was falling through it. ";
    expect(copy(docs(para(span(long)), para(span("“Look!”")), "<br />", para(span(long)))).split("\n\n")).toHaveLength(3);
    expect(shown(copy(docs(para(span("Roses are red,<br />violets are blue"), "text-align:center;"))))).toBe('<p class="to-center">Roses are red,<br/>\nviolets are blue</p>');
  });
  it("counts the pictures that stay behind", () => {
    expect(fromCopy(page(docs(para(span('<img src="https://lh7-rt.googleusercontent.com/x" width="10" />')), para(span("Kara")))), "")).toEqual({ text: "Kara", pictures: 1 });
  });
  it("keeps the marks people already type", () => {
    expect(copy(docs(para(span("*She lands* “Hey.” [color=#ff0000]Red[/color] @kara")), para(span("*She smiles*", "font-style:italic;")), para(span("## Later"))))).toBe("*She lands* “Hey.” [color=#ff0000]Red[/color] @kara\n\n*She smiles*\n\n## Later");
    expect(shown(copy(docs(para(span("&lt;Kara&gt; I &lt;3 you, ~truly~ yours")))))).toBe("<p>&lt;Kara&gt; I &lt;3 you, ~truly~ yours</p>");
  });
  it("keeps the space at the edge of a few words", () => {
    expect(copy(docs(span(" hard", "font-weight:700;")), " hard")).toBe(" **hard**");
  });
});

describe("from other places", () => {
  it("reads Word", () => {
    const html = `<html><head><style>p.MsoNormal {margin:0in}</style></head><body lang=EN-US style='tab-interval:.5in'><p class=MsoNormal align=center style='text-align:center'><b><span style='font-size:12.0pt'>Chapter One<o:p></o:p></span></b></p><p class=MsoNormal><o:p>&nbsp;</o:p></p><p class=MsoNormal style='text-indent:.5in'>It <i>rained</i>.<o:p></o:p></p><p class=MsoListParagraph style='margin-left:.5in;mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;</span></span>Rope<o:p></o:p></p><p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·</span>Maps</p></body></html>`;
    expect(copy(html)).toBe("[center]**Chapter One**[/center]\n\nIt *rained*.\n\n- Rope\n- Maps");
  });
  it("reads a web page, where the usual colour is not a choice", () => {
    const calm = "color: rgb(120, 140, 220); font-weight: 400;";
    expect(copy(`<p style="${calm}">The rain fell on the city all night long.</p><p style="${calm}">It <strong style="font-weight: 650">never</strong> <span style="color: rgb(229, 56, 59)">stopped</span>.</p><blockquote><p>Look up.</p><p>Look out.</p></blockquote>`)).toBe("The rain fell on the city all night long.\n\nIt **never** [color=#e5383b]stopped[/color].\n\n> Look up.\n>\n> Look out.");
    expect(copy("<div>One</div><div><br></div><div>Two</div>")).toBe("One\n\nTwo");
  });
});

describe("words with no looks", () => {
  it("opens up paragraphs and drops their indents", () => {
    expect(tidy("Kara landed.\nThe street cracked.")).toBe("Kara landed.\n\nThe street cracked.");
    expect(tidy("\tKara landed.\r\n\r\n\tThe street cracked.")).toBe("Kara landed.\n\nThe street cracked.");
    expect(tidy("She flew away.\n---\nLater.")).toBe("She flew away.\n\n***\n\nLater.");
    expect(tidy("Name: Kara\nHome: Krypton\n\nShe fell.")).toBe("Name: Kara  \nHome: Krypton\n\nShe fell.");
  });
  it("leaves writing from the forum as it is", () => {
    for (const text of ["One.\n\nTwo.", "- a\n- b\n  - c", "> One\n> Two", "| a | b |\n| - | - |\n| 1 | 2 |", "one line", " word ", "\n\nTwo.\n", "[center]One[/center]\n\n***\n\nTwo  \nThree", "1. a\n2. b"]) expect(tidy(text), text).toBe(text);
  });
});

describe("where it lands", () => {
  it("does not run into the words around it", () => {
    expect(fit("One.\n\nTwo.", "", "")).toBe("One.\n\nTwo.");
    expect(fit("One.\n\nTwo.", "Zero.\n", "")).toBe("\nOne.\n\nTwo.");
    expect(fit("One.\n\nTwo.", "Zero.\n\n", "\nThree.")).toBe("One.\n\nTwo.\n");
    expect(fit("## Later", "She left.", "")).toBe("\n\n## Later");
    expect(fit("**hard**", "She landed ", ".")).toBe("**hard**");
    expect(fit(" word", "a", " b")).toBe(" word");
    expect(fit("    word", "", "")).toBe("word");
  });
});

/** Random mixes of looks, some right up against each other, read back from the page they make. */
it("looks the same on the forum as it did in the doc", () => {
  let seed = 7;
  const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const words = ["Kara", "landed ", " hard", "“Stay", "back,”", " she ", "said.", "—", " no", "way ", "(ever)", "it’s", "!", "Clark"];
  for (let round = 0; round < 1500; round++) {
    const runs = Array.from({ length: 1 + roll(6) }, () => ({ text: words[roll(words.length)], b: roll(3) === 0, i: roll(3) === 0, u: roll(6) === 0, s: roll(8) === 0, c: roll(6) === 0 }));
    const html = docs(para(runs.map((r) => span(r.text, `${r.b ? "font-weight:700;" : ""}${r.i ? "font-style:italic;" : ""}${r.u || r.s ? `text-decoration:${r.u ? "underline " : ""}${r.s ? "line-through" : ""};` : ""}${r.c ? "color:#cc0000;" : ""}`)).join("")));
    const text = copy(html);
    // Letters only: a mark may let go of the space, quote or dash at its edge.
    const want = runs.flatMap((r) => Array.from(r.text).filter((c) => /\p{L}/u.test(c)).map((c) => c + (r.b ? "b" : "") + (r.i ? "i" : "") + (r.u ? "u" : "") + (r.s ? "s" : "") + (r.c ? "c" : ""))).join(" ");
    const got: string[] = [];
    const on: string[] = [];
    for (const [bit, end, name, own] of shown(text).matchAll(/<(\/?)(\w+)([^>]*)>|&\w+;|[^<&]/gu)) {
      if (name) {
        if (end) on.pop();
        else on.push(name === "strong" ? "b" : name === "em" ? "i" : name === "del" ? "s" : name === "span" ? (own.includes("underlined") ? "u" : "") + (own.includes("ink") ? "c" : "") : "");
      } else if (/\p{L}/u.test(bit)) got.push(bit + [..."biusc"].filter((k) => on.some((o) => o.includes(k))).join(""));
    }
    const bare = shown(text).replace(/<[^>]+>|\ufeff/g, "").replace(/\s+/g, " ").trim();
    const said = runs.map((r) => r.text).join("").replace(/\s+/g, " ").trim();
    // No star or squiggle is ever left behind for people to see.
    if (!/^([—!])\s*(\1\s*){2,}$/.test(said)) expect({ text, bare }).toEqual({ text, bare: said });
    // Markdown has no way to write some looks that change in the middle of a word. Everywhere else, all of them stay.
    if (runs.every((r, n) => n === 0 || !/\p{L}$/u.test(runs[n - 1].text) || !/^\p{L}/u.test(r.text))) expect({ text, looks: got.join(" ") }).toEqual({ text, looks: want });
  }
});
