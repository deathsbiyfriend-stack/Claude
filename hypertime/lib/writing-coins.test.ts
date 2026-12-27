import { describe, expect, it } from "vitest";
import { coinsForLength, coinsForPost, writtenLength } from "./writing-coins";

describe("coins for writing", () => {
  it("pays 2 for every full 100 characters", () => {
    expect([0, 99, 100, 199, 200, 1234, 20_000].map(coinsForLength)).toEqual([0, 0, 2, 2, 4, 24, 400]);
  });
  it("adds 5 for the post itself", () => {
    expect([20, 1000, 1500, 4000].map(coinsForPost)).toEqual([5, 25, 35, 85]);
  });
  it("counts the words and the single spaces between them", () => {
    expect(writtenLength("He runs.")).toBe(8);
    expect(writtenLength("He\n\n\n   runs.        ")).toBe(8);
    expect(writtenLength("Zoë 🦇")).toBe(5);
  });
  it("does not pay for formatting, addresses or pictures", () => {
    expect(writtenLength("**He** [color=#ff0000]*runs*[/color]. [u]Fast[/u]")).toBe(writtenLength("He runs. Fast"));
    expect(writtenLength(`[here](https://example.com/${"a".repeat(500)})`)).toBe(4);
    expect(writtenLength(`![${"a".repeat(300)}](/api/files/x.webp)`)).toBe(0);
    expect(writtenLength("*".repeat(500))).toBe(0);
    expect(writtenLength("[center][size=huge][font=typewriter]He runs.[/font][/size][/center]")).toBe(8);
    expect(writtenLength("[size=big][/size]".repeat(60))).toBe(0);
  });
});
