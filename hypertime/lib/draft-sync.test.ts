import { describe, expect, it } from "vitest";
import { inOrder, readLocal, reconcile, type LocalDraft } from "./draft-sync";

type Text = { text: string };
const same = (a: Text, b: Text) => a.text === b.text;
const local = (text: string, synced: string | null, dirty: boolean): LocalDraft<Text> => ({ data: { text }, synced, dirty });
const saved = (text: string | null, savedAt: string) => ({ data: text === null ? null : { text }, savedAt });

describe("which copy of a draft to show", () => {
  it("brings the account's copy to a device that has none", () => {
    expect(reconcile(null, saved("a", "1"), same)).toEqual({ keep: "account", data: { text: "a" } });
    expect(reconcile<Text>(null, null, same)).toEqual({ keep: "nothing" });
    expect(reconcile(null, saved(null, "1"), same)).toEqual({ keep: "nothing" });
  });
  it("sends what was typed here, from before accounts had drafts or while offline", () => {
    expect(reconcile(local("a", null, true), null, same)).toEqual({ keep: "local", push: true, other: null });
    expect(reconcile(local("ab", "1", true), saved("a", "1"), same)).toEqual({ keep: "local", push: true, other: null });
  });
  it("leaves things alone when both have the same", () => {
    expect(reconcile(local("a", "1", false), saved("a", "1"), same)).toEqual({ keep: "local", push: false, other: null });
  });
  it("takes the newer one when only the other device wrote", () => {
    expect(reconcile(local("a", "1", false), saved("a and b", "2"), same)).toEqual({ keep: "account", data: { text: "a and b" } });
  });
  it("lets go of a copy that was sent from the other device", () => {
    expect(reconcile(local("a", "1", false), saved(null, "2"), same)).toEqual({ keep: "nothing" });
  });
  it("never throws away typing: with two versions, it offers the other one", () => {
    expect(reconcile(local("mine", "1", true), saved("theirs", "2"), same)).toEqual({ keep: "local", push: true, other: { text: "theirs" } });
    expect(reconcile(local("mine", null, true), saved("mine", "2"), same)).toEqual({ keep: "local", push: true, other: null });
    expect(reconcile(local("mine", "1", true), saved(null, "2"), same)).toEqual({ keep: "local", push: true, other: null });
  });
  it("keeps a copy that the account has forgotten", () => {
    expect(reconcile(local("a", "1", false), null, same)).toEqual({ keep: "local", push: true, other: null });
  });
});

it("compares by what is in them, not by the order it is in", () => {
  expect(inOrder({ b: 1, a: [{ d: 1, c: 2 }] })).toBe(inOrder({ a: [{ c: 2, d: 1 }], b: 1 }));
  expect(inOrder({ a: [1, 2] })).not.toBe(inOrder({ a: [2, 1] }));
});

describe("what is in the browser", () => {
  const read = (raw: string | null) => readLocal<Text>(raw, (text) => ({ text }));
  it("still opens drafts from before, which were only the words", () => {
    expect(read("The rain")).toEqual(local("The rain", null, true));
    expect(read('{"not":"a draft"}')).toEqual(local('{"not":"a draft"}', null, true));
    expect(read("42")).toEqual(local("42", null, true));
  });
  it("opens its own", () => {
    expect(read(JSON.stringify(local("a", "1", false)))).toEqual(local("a", "1", false));
    expect(read(null)).toBeNull();
    expect(read('{"data":null,"dirty":true}')).toBeNull();
  });
});
