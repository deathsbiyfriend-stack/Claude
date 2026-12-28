import { describe, expect, it } from "vitest";
import { merge, Store } from "./store";

/** A server that answers when it is told to, with whatever is true at the moment it was asked. */
function slow(truth: { messages: { id: string }[]; more: boolean }) {
  const waiting: (() => void)[] = [];
  let asked = 0;
  const store = new Store(() => {
    asked++;
    const answer = structuredClone(truth);
    return new Promise((done) => waiting.push(() => done(answer)));
  });
  const answer = async () => {
    waiting.shift()!();
    await new Promise((r) => setTimeout(r));
  };
  const ids = () => (store.get("chat").data as typeof truth | undefined)?.messages.map((m) => m.id);
  return { store, answer, ids, asked: () => asked, truth };
}
const add = (t: ReturnType<typeof slow>, id: string) => {
  t.truth.messages.push({ id });
  t.store.set<{ messages: { id: string }[] }>("chat", (d) => ({ ...d, messages: [...d.messages, { id }] }));
};

describe("what the phone remembers", () => {
  it("does not lose a message that arrives while the chat is still loading", async () => {
    const t = slow({ messages: [{ id: "a" }], more: false });
    void t.store.load("chat", 4000);
    add(t, "b");
    await t.answer();
    expect(t.ids()).toEqual(["a"]);
    expect(t.asked()).toBe(2);
    await t.answer();
    expect(t.ids()).toEqual(["a", "b"]);
    expect(t.asked()).toBe(2);
  });
  it("does not take a message away again because an older answer comes in after it", async () => {
    const t = slow({ messages: [{ id: "a" }], more: false });
    void t.store.load("chat");
    await t.answer();
    void t.store.load("chat");
    add(t, "b");
    await t.answer();
    expect(t.ids()).toEqual(["a", "b"]);
    await t.answer();
    expect(t.ids()).toEqual(["a", "b"]);
  });
  it("asks once for two screens that want the same thing", async () => {
    const t = slow({ messages: [], more: false });
    void t.store.load("chat", 4000);
    void t.store.load("chat", 4000);
    await t.answer();
    expect(t.asked()).toBe(1);
  });
  it("keeps the older pages when only the newest one is read again", () => {
    const of = (...ids: string[]) => ids.map((id) => ({ id }));
    expect(merge({ messages: of("a", "b", "c", "d"), more: false }, { messages: of("c", "d"), more: true })).toEqual({ messages: of("a", "b", "c", "d"), more: false });
    expect(merge({ posts: of("d", "c", "b", "a"), more: false }, { posts: of("e", "d"), more: true })).toEqual({ posts: of("e", "d", "c", "b", "a"), more: false });
    expect(merge({ posts: of("b", "a"), more: false }, { posts: of("z", "y"), more: true })).toEqual({ posts: of("z", "y"), more: true });
  });
});
