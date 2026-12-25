import { describe, expect, it } from "vitest";
import { articleFromWikitext, redirectTarget, splitTopLevel, templateFields, toMarkdown } from "./wikitext";

describe("templateFields", () => {
  it("is not fooled by pipes inside links and nested templates", () => {
    const fields = templateFields("{{DC Database:Concept Template\n| Name = Speed Force\n| First = {{c|The Flash Vol 2 91}}\n| Overview = Made by [[Mark Waid|Waid]]. x = y\n}} trailing");
    expect(fields).toEqual({ Name: "Speed Force", First: "{{c|The Flash Vol 2 91}}", Overview: "Made by [[Mark Waid|Waid]]. x = y" });
  });
  it("splits only at the top level", () => {
    expect(splitTopLevel("a|[[b|c]]|{{d|{{e|f}}}}", "|")).toEqual(["a", "[[b|c]]", "{{d|{{e|f}}}}"]);
  });
});

describe("toMarkdown", () => {
  it("converts links, emphasis and headings", () => {
    expect(toMarkdown("====Origin====\nThe '''Speed Force''' powers [[Barry Allen (Prime Earth)|Barry]] and [[Wally West (New Earth)]]. ''Really.''")).toBe(
      "#### Origin\n\nThe **Speed Force** powers Barry and Wally West. *Really.*",
    );
  });
  it("drops references, comments, files, tables and unknown templates", () => {
    expect(toMarkdown("Fast.<ref>{{c|The Flash Vol 1 1}}</ref><!-- note --> [[File:A.jpg|thumb|by [[Someone]]]]{{Clear}}{| class=x\n| cell\n|}<ref name=a />")).toBe("Fast.");
  });
  it("turns wiki lists into Markdown lists without breaking bold lines", () => {
    expect(toMarkdown("* '''Flight:''' he flies\n** fast\n# first")).toBe("- **Flight:** he flies\n  - fast\n- first");
    expect(toMarkdown("'''Bold''' start")).toBe("**Bold** start");
  });
  it("keeps nested bullets that open with italics or bold", () => {
    expect(toMarkdown("* Inconsistent:\n** In ''DC Versus Marvel'', no\n**''JLA/Avengers'', yes\n*'''Helmet''' - spare")).toBe("- Inconsistent:\n  - In *DC Versus Marvel*, no\n  - *JLA/Avengers*, yes\n- **Helmet** - spare");
  });
  it("drops headings with nothing under them", () => {
    expect(toMarkdown("==A==\nIntro.\n===Empty===\n===Full===\nText.\n==Last==\n[[File:x.jpg]]")).toBe("### A\n\nIntro.\n\n### Full\n\nText.");
  });
  it("leaves no raw HTML", () => {
    expect(toMarkdown('<span onclick="x()">hi</span><script>alert(1)</script>&lt;b&gt;')).not.toMatch(/<(span|script)/);
  });
});

describe("articleFromWikitext", () => {
  const source = "{{DC Database:Concept Template\n| Overview = The '''Speed Force''' is a cosmic field.\n\nSecond paragraph.\n| HistoryText = ==Origin==\nIt began.\n| Quotation = Time. All of time.\n| Speaker = [[Eobard Thawne]]\n}}";
  it("builds a readable entry with a plain summary", () => {
    const article = articleFromWikitext(source);
    expect(article.summary).toBe("The Speed Force is a cosmic field.");
    expect(article.content).toContain("> Time. All of time.");
    expect(article.content).toContain("## History\n\n### Origin");
    expect(article.truncated).toBe(false);
  });
  it("cuts very long pages at a paragraph", () => {
    const long = articleFromWikitext(`{{T\n| HistoryText = ${"A sentence of history.\n\n".repeat(4000)}\n}}`);
    expect(long.truncated).toBe(true);
    expect(long.content.length).toBeLessThanOrEqual(40_000);
    expect(long.content.endsWith("history.")).toBe(true);
  });
  it("finds redirect targets", () => {
    expect(redirectTarget("#REDIRECT [[Paradise Island]]")).toBe("Paradise Island");
    expect(redirectTarget("Text about [[Paradise Island]]")).toBeNull();
  });
});
