import { describe, expect, it } from "vitest";
import { parseLettering, parsePost, type Segment } from "./lettering";

const types = (text: string) => parseLettering(text).map((s) => s.type);
const one = (text: string): Segment => {
  const all = parseLettering(text);
  expect(all).toHaveLength(1);
  return all[0];
};

describe("the lettering dialect", () => {
  it.each([
    ['"We should go."', "DIALOGUE", "We should go."],
    ["“We should go.”", "DIALOGUE", "We should go."],
    ["*Not again.*", "THOUGHT", "Not again."],
    ["*Thought*", "THOUGHT", "Thought"],
    ["_Not again._", "THOUGHT", "Not again."],
    ["(Stay down.)", "WHISPER", "Stay down."],
    ["(Whisper)", "WHISPER", "Whisper"],
    ["–Narration–", "NARRATION", "Narration"],
    ["—Later that night.—", "NARRATION", "Later that night."],
    ["!!SCREAM!!", "SCREAM", "SCREAM"],
    ["!!Get down!!!", "SCREAM", "Get down"],
    ['"!!NO!!"', "SCREAM", "NO"],
    ["[KRAKOOM!]", "SFX", "KRAKOOM!"],
    ["The rain does not stop.", "TEXT", "The rain does not stop."],
  ])("%s", (text, type, content) => expect(one(text)).toEqual({ type, content }));

  it("takes one paragraph apart in reading order", () => {
    expect(parseLettering('He turns. "Down!" *Too slow.* [BOOM] The wall is gone. (Bruce?) !!RUN!!')).toEqual([
      { type: "TEXT", content: "He turns." },
      { type: "DIALOGUE", content: "Down!" },
      { type: "THOUGHT", content: "Too slow." },
      { type: "SFX", content: "BOOM" },
      { type: "TEXT", content: "The wall is gone." },
      { type: "WHISPER", content: "Bruce?" },
      { type: "SCREAM", content: "RUN" },
    ]);
  });

  it("leaves ordinary writing alone", () => {
    expect(one("The *Batwing* drops out of the clouds.").content).toBe("The Batwing drops out of the clouds.");
    expect(one("He ran (faster than ever) to the door.").content).toBe("He ran (faster than ever) to the door.");
    expect(one("He waited – as always – in the dark.").type).toBe("TEXT");
    expect(one("The well-known two-thirds rule.").type).toBe("TEXT");
    expect(one("What!! Again?").type).toBe("TEXT");
    expect(one("See [the file] on the desk.").content).toBe("See [the file] on the desk.");
    expect(one("It was 5 * 3 * 2 tonnes.").type).toBe("TEXT");
    expect(one("Don't, he's not 'ready' yet.").type).toBe("TEXT");
  });

  it("drops formatting and keeps the words", () => {
    expect(parseLettering('[center][color=#ff0000]**"Mine."**[/color][/center]')).toEqual([{ type: "DIALOGUE", content: "Mine." }]);
    expect(one("## The *Watchtower*, [today](https://example.com)").content).toBe("The Watchtower, today");
    expect(parseLettering("One.\n\n***\n\nTwo.")).toEqual([{ type: "TEXT", content: "One." }, { type: "TEXT", content: "Two." }]);
    expect(parseLettering("![a cat](/api/files/x.webp)")).toEqual([]);
    expect(one('"This is *important*, Clark."').content).toBe("This is important, Clark.");
  });

  it("closes a quote its writer left open at the end of the paragraph", () => {
    expect(types('"First part of a speech.\n\n"And the second."')).toEqual(["DIALOGUE", "DIALOGUE"]);
  });

  it("never loses a word", () => {
    const text = 'Rain. "It is late," she said (as she always did), *he knows*, and then: !!GO!! [THWIP] –Meanwhile.– Everything "ends" here';
    const words = (t: string) => t.match(/[\p{L}\p{N}’']+/gu);
    expect(words(parseLettering(text).map((s) => s.content).join(" "))).toEqual(words(text));
  });

  it("leaves out what the writers say to each other", () => {
    expect(parsePost("((Loving this. Is Arthur free next week?))")).toEqual([]);
    expect(parseLettering("He ran.\n\n((Back on Sunday.\n\nGo ahead without me (really)!))\n\nHe did not stop.").map((s) => s.content)).toEqual(["He ran.", "He did not stop."]);
    // An aside inside a whisper is a whisper, and marks that were never closed take nothing with them.
    expect(parseLettering("((He never came back.")).toHaveLength(1);
  });

  it("is quick on a very long post", () => {
    // Both are longer than any post can be.
    const start = performance.now();
    parseLettering('He said "no" *again* (and again) – and – then !!what [X] '.repeat(1000));
    parseLettering("((".repeat(30_000));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
