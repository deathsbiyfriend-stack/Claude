import { describe, expect, it } from "vitest";
import { coinsForLength, coinsForPost, worthNow, writtenLength } from "./writing-coins";

describe("coins for writing", () => {
  it("pays 5 for every full 100 characters", () => {
    expect([0, 99, 100, 199, 200, 1234, 9999].map(coinsForLength)).toEqual([0, 0, 5, 5, 10, 60, 495]);
  });
  it("adds 5 for the post itself", () => {
    expect([20, 1000, 1500, 4000].map(coinsForPost)).toEqual([5, 55, 80, 205]);
  });
  it("stops at 10,000 characters", () => {
    expect([10_000, 10_100, 20_000].map(coinsForLength)).toEqual([500, 500, 500]);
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

describe("what a post is worth after it changes", () => {
  const fresh = { paidLength: 0, paidFor: 0 };
  it("is what its length pays the first time", () => {
    expect(worthNow(fresh, 1500)).toBe(75);
    expect(worthNow(fresh, 60)).toBe(0);
  });
  it("follows the writing down and up again", () => {
    const long = { paidLength: 4000, paidFor: 200 };
    expect(worthNow(long, 4000)).toBe(200);
    expect(worthNow(long, 1000)).toBe(50);
    expect(worthNow(long, 1)).toBe(0);
    expect(worthNow(long, 5000)).toBe(250);
  });
  it("never takes back more than an older rate paid", () => {
    // 2 coins for every 100, as it once was.
    const old = { paidLength: 4000, paidFor: 80 };
    expect(worthNow(old, 2000)).toBe(40);
    expect(worthNow(old, 4100)).toBe(85);
    // Posts from before there were coins for writing were never paid, so there is nothing to take.
    const never = { paidLength: 3000, paidFor: 0 };
    expect(worthNow(never, 100)).toBe(0);
    expect(worthNow(never, 3000)).toBe(0);
  });
});
