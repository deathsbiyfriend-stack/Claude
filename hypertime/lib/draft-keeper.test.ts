import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DraftKeeper, type DraftKind, type DraftPlaces } from "./draft-keeper";

type Text = { text: string };
const kind: DraftKind<Text> = { blank: { text: "" }, worth: (d) => d.text !== "", read: (s) => ({ text: String(s.text ?? "") }), fromText: (text) => ({ text }) };

/** An account that works the way lib/drafts.ts does, and any number of devices with a browser each. */
function world() {
  let row: { data: Record<string, unknown> | null; savedAt: string } | null = null;
  let clock = 0;
  const net = { up: true, saves: 0 };
  const now = () => new Date(++clock * 1000).toISOString();
  const wire = async () => {
    await new Promise((done) => setTimeout(done, 50));
    if (!net.up) throw new Error("offline");
  };
  const device = (stored: string | null = null) => {
    const disk = { text: stored };
    const places: DraftPlaces = {
      readLocal: () => disk.text,
      writeLocal: (text) => void (disk.text = text),
      load: async () => {
        await wire();
        return row && { ...row };
      },
      save: async (data, base) => {
        await wire();
        net.saves++;
        if (row && (row.data || base) && row.savedAt !== base) return { clash: { ...row } };
        row = { data: data as Record<string, unknown> | null, savedAt: now() };
        return { savedAt: row.savedAt };
      },
      passing: () => true,
    };
    const open = () => {
      const keeper = new DraftKeeper(kind, places);
      void keeper.open();
      return keeper;
    };
    return { disk, open, places };
  };
  return { net, device, account: () => row && row.data, finish: () => row && (row = { data: null, savedAt: now() }) };
}
const wait = (ms = 3000) => vi.advanceTimersByTimeAsync(ms);
const text = (k: DraftKeeper<Text>) => k.read().data.text;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("a draft", () => {
  it("is on the account a moment after typing stops, and on the next device after that", async () => {
    const w = world();
    const phone = w.device().open();
    await wait();
    phone.set({ text: "The rain" });
    expect(phone.read().state).toBe("saving");
    await wait();
    expect([phone.read().state, w.account()]).toEqual(["account", { text: "The rain" }]);
    const laptop = w.device().open();
    await wait();
    expect([text(laptop), laptop.read().back, laptop.read().state]).toEqual(["The rain", true, "account"]);
  });
  it("saves now and then while somebody types without stopping", async () => {
    const w = world();
    const k = w.device().open();
    await wait();
    for (let i = 1; i <= 80; i++) {
      k.set({ text: "a".repeat(i) });
      await wait(200);
    }
    expect(w.net.saves).toBeGreaterThanOrEqual(2);
    expect(w.net.saves).toBeLessThanOrEqual(4);
    await wait();
    expect(w.account()).toEqual({ text: "a".repeat(80) });
  });
  it("picks up what the other device wrote when somebody comes back to it", async () => {
    const w = world();
    const [phone, laptop] = [w.device().open(), w.device().open()];
    await wait();
    phone.set({ text: "One" });
    await wait(6000);
    laptop.back();
    await wait();
    laptop.set({ text: "One two" });
    await wait(6000);
    phone.back();
    await wait();
    expect([text(phone), phone.read().other]).toEqual(["One two", null]);
  });
  it("stays in this browser while there is no connection, and goes up when there is", async () => {
    const w = world();
    const d = w.device();
    const k = d.open();
    await wait();
    w.net.up = false;
    k.set({ text: "Underground" });
    await wait();
    expect([k.read().state, w.account()]).toEqual(["device", null]);
    // Closed and opened again, still without one.
    k.close();
    const again = d.open();
    await wait();
    expect(text(again)).toBe("Underground");
    w.net.up = true;
    void again.check();
    await wait();
    expect([again.read().state, w.account()]).toEqual(["account", { text: "Underground" }]);
  });
  it("keeps drafts from before accounts had them", async () => {
    const w = world();
    const k = w.device("Old words").open();
    expect(text(k)).toBe("Old words");
    await wait();
    expect(w.account()).toEqual({ text: "Old words" });
  });
});

it("does not lose a saved draft to a choice made before it arrived", async () => {
  type Reply = { text: string; speaker: string };
  const w = world();
  const first = w.device().open();
  await wait();
  first.set({ text: "Saved words" });
  await wait();
  const replies: DraftKind<Reply> = { blank: { text: "", speaker: "Batman" }, worth: (d) => d.text !== "", read: (s) => ({ text: String(s.text ?? ""), speaker: String(s.speaker ?? "Batman") }), fromText: (text) => ({ text, speaker: "Batman" }) };
  const open = () => new DraftKeeper(replies, w.device().places);
  const k = open();
  void k.open();
  k.set({ speaker: "Robin" });
  await wait();
  expect([k.read().data, k.read().other]).toEqual([{ text: "Saved words", speaker: "Batman" }, null]);
  // With nothing saved, the choice stands.
  w.finish();
  const fresh = open();
  void fresh.open();
  fresh.set({ speaker: "Robin" });
  await wait();
  expect(fresh.read().data).toEqual({ text: "", speaker: "Robin" });
});

describe("two devices at once", () => {
  it("offers the other version, and lets them swap back and forth", async () => {
    const w = world();
    const [a, b] = [w.device(), w.device()];
    const [phone, laptop] = [a.open(), b.open()];
    await wait();
    phone.set({ text: "Phone" });
    laptop.set({ text: "Laptop" });
    await wait(6000);
    const loser = phone.read().other ? phone : laptop;
    expect(loser.read().other).not.toBeNull();
    const [mine, theirs] = [text(loser), loser.read().other!.text];
    expect([mine, theirs].sort()).toEqual(["Laptop", "Phone"]);
    expect(w.account()).toEqual({ text: mine });
    loser.swap();
    await wait();
    expect([text(loser), loser.read().other?.text, w.account()]).toEqual([theirs, mine, { text: theirs }]);
    // Still there after a reload.
    const again = (loser === phone ? a : b).open();
    await wait();
    expect([text(again), again.read().other?.text]).toEqual([theirs, mine]);
  });
});

describe("sending", () => {
  const post = (w: ReturnType<typeof world>, ms = 100) => async () => {
    await new Promise((done) => setTimeout(done, ms));
    w.finish();
    return "sent";
  };
  it("clears it everywhere, even right after typing", async () => {
    const w = world();
    const [d, other] = [w.device(), w.device()];
    const k = d.open();
    await wait();
    k.set({ text: "Half" });
    await wait();
    const laptop = other.open();
    await wait();
    k.set({ text: "Half and half" });
    await wait(1210); // the save is on its way
    const done = k.send(post(w));
    await wait(8000);
    expect(await done).toBe("sent");
    expect([text(k), k.read().state, w.account(), d.disk.text]).toEqual(["", "idle", null, null]);
    laptop.back();
    await wait();
    expect(text(laptop)).toBe("");
    const again = d.open();
    await wait();
    expect(text(again)).toBe("");
  });
  it("keeps everything when the post does not go through", async () => {
    const w = world();
    const k = w.device().open();
    await wait();
    k.set({ text: "Precious" });
    const failed = k.send(async () => Promise.reject(new Error("no"))).catch(() => "kept");
    await wait();
    expect([await failed, text(k), w.account()]).toEqual(["kept", "Precious", { text: "Precious" }]);
  });
  it("starts the next one clean", async () => {
    const w = world();
    const k = w.device().open();
    await wait();
    k.set({ text: "First" });
    await wait();
    const done = k.send(post(w));
    await wait();
    await done;
    k.set({ text: "Second" });
    await wait();
    expect([w.account(), k.read().other, k.read().state]).toEqual([{ text: "Second" }, null, "account"]);
  });
  it("ignores an answer from before the post", async () => {
    const w = world();
    const k = w.device().open();
    await wait();
    k.set({ text: "Words" });
    await wait(6000);
    k.back(); // asks the account, which still has it
    const done = k.send(post(w, 10));
    await wait();
    await done;
    expect(text(k)).toBe("");
  });
});

it("starts over without losing what was there", async () => {
  const w = world();
  const k = w.device().open();
  await wait();
  k.set({ text: "Bad idea" });
  await wait();
  k.startOver();
  await wait();
  expect([text(k), k.read().other?.text, w.account()]).toEqual(["", "Bad idea", null]);
  k.swap();
  await wait();
  expect([text(k), w.account()]).toEqual(["Bad idea", { text: "Bad idea" }]);
});

describe("emptying it before the account has answered", () => {
  /** This browser has the words, and so has the account, but the page closed before it heard so. */
  const half = async () => {
    const w = world();
    const first = w.device();
    first.open().set({ text: "Blue Beetle" });
    await wait();
    const again = w.device(JSON.stringify({ data: { text: "Blue Beetle" }, synced: null, dirty: true }));
    return { ...w, again };
  };
  it("stays started over, with the old one a press away", async () => {
    const { again, account } = await half();
    const k = again.open();
    expect(text(k)).toBe("Blue Beetle");
    k.startOver();
    await wait();
    expect([text(k), k.read().other?.text]).toEqual(["", "Blue Beetle"]);
    expect(account()).toBeNull();
    k.swap();
    await wait();
    expect([text(k), account()]).toEqual(["Blue Beetle", { text: "Blue Beetle" }]);
  });
  it("stays empty when they delete the words themselves, even after a reload", async () => {
    const { again } = await half();
    const k = again.open();
    k.set({ text: "" });
    k.close();
    const next = again.open();
    expect(text(next)).toBe("");
    await wait();
    expect([text(next), next.read().other?.text]).toEqual(["", "Blue Beetle"]);
  });
});
