import { describe, expect, it } from "vitest";
import { contrast, READABLE } from "../accent";
import { SHOP } from "../shop-stock";
import { handleFrom, normalizeHandle, withNumber } from "./handles";
import { mayWear, PAID_SKINS, paint, SKINS, wornSkin } from "./skins";
import { groupName, mentionsIn, tagsIn, typingLine, words } from "./words";

describe("handles", () => {
  it("are saved in one way, however they are typed", () => {
    expect(["@Nightwing", " nightwing ", "NIGHTWING"].map(normalizeHandle)).toEqual(["nightwing", "nightwing", "nightwing"]);
    expect(normalizeHandle("Ra's")).toBeNull();
    expect(["ab", "2face", "_robin", "a".repeat(31), "red hood", ""].map(normalizeHandle)).toEqual([null, null, null, null, null, null]);
    expect(normalizeHandle("red_hood.2")).toBe("red_hood.2");
  });
  it("start out as what people call the character", () => {
    expect(handleFrom("Nightwing", "x")).toBe("nightwing");
    expect(handleFrom("Ra's al Ghūl", "x")).toBe("rasalghul");
    expect(handleFrom("7 of Clubs", "x")).toBe("ofclubs");
    expect(handleFrom("Ω", "0198-abc-123456")).toBe("name_123456");
    expect(normalizeHandle(handleFrom("The Most Extraordinarily Long Name In Gotham City", "x"))).not.toBeNull();
  });
  it("get a number when somebody else has them", () => {
    expect([1, 2, 3].map((n) => withNumber("nightwing", n))).toEqual(["nightwing", "nightwing_2", "nightwing_3"]);
    expect(withNumber("a".repeat(30), 12)).toHaveLength(30);
  });
});

describe("words", () => {
  it("finds handles, tags and links, and leaves the rest alone", () => {
    expect(words("Ask @Nightwing. He was in #Gotham, see https://example.com/a?b=1.").map((w) => [w.kind, w.to])).toEqual([
      ["text", ""], ["mention", "nightwing"], ["text", ""], ["tag", "gotham"], ["text", ""], ["link", "https://example.com/a?b=1"], ["text", ""],
    ]);
  });
  it("never loses a letter of what was written", () => {
    for (const text of ["a@b.com is mail", "@@robin", "#1 fan, #1!", "@red.hood... hi", "(https://x.org/)", "", "@ab", "50% #café <b>no</b>"]) {
      const shown = words(text).map((w) => (w.kind === "link" ? w.to : w.text)).join("");
      expect(shown).toBe(text);
    }
  });
  it("does not take an email address or a number for something else", () => {
    expect(mentionsIn("write to bruce@wayne.example")).toEqual([]);
    expect(tagsIn("we are #1, #Gotham and #gotham")).toEqual(["gotham"]);
  });
  it("says who is typing", () => {
    expect([[], ["Robin"], ["Robin", "Raven"], ["Robin", "Raven", "Cyborg"]].map(typingLine)).toEqual([null, "Robin is typing", "Robin and Raven are typing", "3 people are typing"]);
  });
  it("names a group after who is in it", () => {
    expect(groupName("Titans", ["A"])).toBe("Titans");
    expect(groupName(null, ["A", "B", "C"])).toBe("A, B, C");
    expect(groupName(null, ["A", "B", "C", "D"])).toBe("A, B and 2 more");
  });
});

describe("skins", () => {
  it("are eleven: three free, seven in the shop and one lent to Guardians", () => {
    expect(SKINS.filter((s) => s.price === undefined && s.booster === undefined)).toHaveLength(3);
    expect(PAID_SKINS).toHaveLength(7);
    expect(SKINS.filter((s) => s.booster === 3).map((s) => s.key)).toEqual(["guardian"]);
    expect(SHOP.some((i) => i.sku!.startsWith("phone-"))).toBe(false);
  });
  it("fall back to the plain one when a loan ends", () => {
    const guardian = SKINS.find((s) => s.key === "guardian")!;
    expect([0, 1, 2, 3].map((tier) => mayWear(guardian, new Set(), tier))).toEqual([false, false, false, true]);
    expect(wornSkin("guardian", new Set(), 3).key).toBe("guardian");
    expect(wornSkin("guardian", new Set(), 0).key).toBe("borderless");
    expect(wornSkin("gotham", new Set(), 3).key).toBe("borderless");
    expect(wornSkin("gotham", new Set(["phone-gotham"]), 0).key).toBe("gotham");
  });
  it("stay readable, whatever accent somebody picks", () => {
    for (const skin of SKINS)
      for (const pick of [null, "#ffffff", "#000000", "#ffff00", "#0000ff", "#7f7f7f", "#ff0088"])
        for (const dark of [true, false]) {
          const p = paint(skin, pick, dark);
          for (const surface of [p.bg, p.card, p.raised]) for (const ink of [p.ink, p.muted, p.accentInk, p.bad, p.good]) expect(contrast(ink, surface), `${skin.key} ${pick} ${ink} on ${surface}`).toBeGreaterThanOrEqual(READABLE);
          for (const fill of [p.accent, p.accent2]) expect(contrast(p.on, fill), `${skin.key} ${pick} button`).toBeGreaterThanOrEqual(READABLE);
        }
  });
});
