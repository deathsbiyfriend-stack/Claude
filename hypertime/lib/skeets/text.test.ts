import { describe, expect, it } from "vitest";
import { fit, plainName } from "./names";
import { attributeNamed, bar, clip, excerpt, firstPicture, plain, statBars, toDiscord, stack } from "./text";

const SITE = "https://forum.example";

describe("plainName", () => {
  it("sees through every style in the server guide", () => {
    for (const name of ["news", "📰┃news", "📰・𝗻𝗲𝘄𝘀", "📰|ɴᴇᴡꜱ", "✦ 𝚗𝚎𝚠𝚜 ✦", "NEWS"]) expect(plainName(name), name).toBe("news");
    expect(plainName("💚┃green-lanterns")).toBe("green-lanterns");
    expect(plainName("Justice League Dark")).toBe("justice-league-dark");
    expect(plainName("📥┃ʀᴇᴠɪᴇᴡ-ǫᴜᴇᴜᴇ")).toBe("review-queue");
    expect(plainName("🔥")).toBe("");
  });
  it("knows the gaming role however staff wrote it", () => {
    for (const name of ["Gaming Ping", "🎮 Gaming Pings", "˙⋆✮ 𝐆𝐚𝐦𝐢𝐧𝐠 𝐏𝐢𝐧𝐠 ✮⋆.°", "ɢᴀᴍɪɴɢ ᴘɪɴɢ", "GamingPing", "game-pings"]) expect(fit("Gaming Ping", name), name).toBeTruthy();
    for (const name of ["Gaming", "Event pings", "Fight pings", "Gaming Moderator", "Ping"]) expect(fit("Gaming Ping", name), name).toBeNull();
  });
  it("knows the partnerships role, and leaves the people who run them alone", () => {
    for (const name of ["Partnerships", "🤝┃Partnership", "˙⋆✮ 𝐏𝐚𝐫𝐭𝐧𝐞𝐫𝐬𝐡𝐢𝐩𝐬 ✮⋆.°", "Partnership Ping", "partner pings"]) expect(fit("Partnerships", name), name).toBeTruthy();
    for (const name of ["Partner", "Partners", "Partnership Manager", "Gaming Ping"]) expect(fit("Partnerships", name), name).toBeNull();
  });
});

describe("text for Discord", () => {
  it("drops the forum's own marks and makes links whole", () => {
    expect(toDiscord("[color=#ff0000]Red[/color] and [u]under[/u] with [a link](/rules)", SITE)).toBe("Red and __under__ with [a link](https://forum.example/rules)");
    expect(toDiscord("Look:\n\n![The cave](/api/files/a-1.webp)", SITE)).toBe("Look:\n\n[Picture: The cave](https://forum.example/api/files/a-1.webp)");
    expect(firstPicture("x ![a](/api/files/a-1.webp)", SITE)).toBe("https://forum.example/api/files/a-1.webp");
    expect(firstPicture("x ![a](https://evil.example/a.webp)", SITE)).toBeNull();
  });

  it("keeps names from turning into formatting", () => {
    expect(plain("**Bat_man** [x](http://a)")).toBe("\\*\\*Bat\\_man\\*\\* \\[x\\]\\(http://a\\)");
  });

  it("makes short excerpts without breaking an emoji", () => {
    expect(excerpt("## Title\n\n> *Hello* **there** ![x](/a.webp) [friend](/u/x)")).toBe("Title Hello there friend");
    expect(clip("word ".repeat(50), 20).length).toBeLessThanOrEqual(20);
    expect(clip("🦇🦇🦇🦇", 4)).toBe("🦇…");
  });

  it("draws bars that never overflow", () => {
    expect(bar(0, 40)).toBe("▱▱▱▱▱▱▱▱▱▱");
    expect(bar(1, 999)).toBe("▰▱▱▱▱▱▱▱▱▱");
    expect(bar(9999, 40)).toBe("▰▰▰▰▰▰▰▰▰▰");
    expect(statBars({ strength: 999, speed: 5, intelligence: 5, durability: 5, energy: 5, combat: 5 })).toContain("STR ▰▰▰▰▰▰▰▰▰▰ 999");
    expect(attributeNamed("str")).toBe("strength");
    expect(attributeNamed("luck")).toBeNull();
  });
});

describe("stack", () => {
  it("keeps whole lines and says how many are left", () => {
    expect(stack(["a", "b"])).toBe("a\nb");
    const cut = stack(Array.from({ length: 50 }, (_, i) => `line ${i} ${"x".repeat(90)}`), 1000);
    expect(cut.length).toBeLessThanOrEqual(1000);
    expect(cut).toMatch(/x\n…and 40 more$/);
  });
});
