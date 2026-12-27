import { inOrder, readLocal, reconcile, type SavedDraft } from "./draft-sync";

/** What a form keeps, and what counts as having written something. */
export type DraftKind<T extends object> = {
  /** How the form starts out. */
  blank: T;
  /** Worth keeping: choosing a board without a word of writing is not. */
  worth: (data: T) => boolean;
  /** Makes sense of a stored copy, which may be from an older version of the form. */
  read: (stored: Record<string, unknown>) => T;
  /** A copy from before drafts were on the account. */
  fromText: (text: string) => T;
};
/** Where the two copies live. Handed in, so that this can be tested without a browser or a server. */
export type DraftPlaces = {
  readLocal: () => string | null;
  writeLocal: (text: string | null) => void;
  load: () => Promise<SavedDraft<Record<string, unknown>> | null>;
  save: (data: object | null, base: string | null, closing: boolean) => Promise<{ savedAt: string } | { clash: SavedDraft<Record<string, unknown>> }>;
  /** Whether trying again later could help. */
  passing: (error: unknown) => boolean;
};
export type DraftView<T> = {
  data: T;
  /** `account` is saved for every device, `device` only here for now, and `idle` means there is nothing to save. */
  state: "idle" | "saving" | "account" | "device";
  /** Another version of the same writing, which they can swap to. */
  other: T | null;
  /** It was here when the page opened, or came from another device. */
  back: boolean;
  /** Goes up whenever the data was replaced by something other than typing. */
  turn: number;
};

const PAUSE = 1200;
const LONGEST = 6000;
const RETRY = 15_000;

/**
 * Looks after one piece of unfinished writing. Every change goes into this browser at once, and to the account
 * a moment later, so a dead connection, a closed tab or a different device never costs anybody their words.
 */
export class DraftKeeper<T extends object> {
  private view: DraftView<T>;
  private listeners = new Set<() => void>();
  private synced: string | null = null;
  private dirty = false;
  /** The account's copy has been looked at, so it is safe to write over it. */
  private checked = false;
  /** There was something here and they took it away, before the account could say what it has. */
  private emptied = false;
  private held = false;
  private busy: Promise<void> | null = null;
  private looking: Promise<void> | null = null;
  private looked = 0;
  /** Goes up with everything that changes the account's copy, so that an answer from before it can be ignored. */
  private moves = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private since = 0;

  constructor(private kind: DraftKind<T>, private places: DraftPlaces) {
    this.view = { data: kind.blank, state: "idle", other: null, back: false, turn: 0 };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  read = () => this.view;
  private show(change: Partial<DraftView<T>>) {
    this.view = { ...this.view, ...change };
    this.listeners.forEach((l) => l());
  }
  private same = (a: T, b: T) => a === b || inOrder(this.kind.read(a as Record<string, unknown>)) === inOrder(this.kind.read(b as Record<string, unknown>));
  private get worth() {
    return this.kind.worth(this.view.data) && !this.same(this.view.data, this.kind.blank);
  }

  private get cleared() {
    return this.dirty && (this.emptied || this.synced !== null);
  }

  /** Brings back whatever is here, then asks the account. Runs again each time somebody returns to the page. */
  async open() {
    const local = readLocal(this.places.readLocal(), this.kind.fromText);
    if (local && !this.dirty) {
      const data = this.kind.read(local.data as Record<string, unknown>);
      this.synced = local.synced;
      this.dirty = local.dirty;
      this.emptied = local.dirty && !this.kind.worth(data);
      if (!this.same(data, this.view.data)) this.show({ data, back: this.kind.worth(data), turn: this.view.turn + 1 });
      if (local.other) this.show({ other: this.kind.read(local.other as Record<string, unknown>) });
      this.keep();
    }
    await this.check();
  }

  /** Somebody came back to the page. Phones say so often, and once every few seconds is plenty. */
  back() {
    if (Date.now() - this.looked > 5000) void this.check();
  }

  check(): Promise<void> {
    if (this.held || this.busy) return Promise.resolve();
    return (this.looking ??= this.compare().finally(() => (this.looking = null)));
  }

  private async compare() {
    const { moves } = this;
    this.looked = Date.now();
    let saved: SavedDraft<T> | null;
    try {
      const found = await this.places.load();
      saved = found && { savedAt: found.savedAt, data: found.data && this.kind.read(found.data) };
    } catch (error) {
      if (this.dirty && this.places.passing(error)) this.soon(RETRY);
      return this.show({ state: this.worth ? "device" : "idle" });
    }
    if (this.held || this.busy || moves !== this.moves) return;
    this.checked = true;
    // Something they emptied counts. Choosing a speaker in the first second does not.
    const here = this.worth || this.cleared ? { data: this.view.data, synced: this.synced, dirty: this.dirty } : null;
    const verdict = reconcile(here, saved, this.same);
    this.synced = saved?.savedAt ?? null;
    this.emptied = false;
    if (verdict.keep === "local") {
      if (verdict.other) this.show({ other: verdict.other });
      if (verdict.push) this.dirty = true;
      this.keep();
      if (verdict.push) return this.push();
      return this.show({ state: this.worth ? "account" : "idle" });
    }
    const data = verdict.keep === "account" ? verdict.data : this.worth ? this.kind.blank : this.view.data;
    this.dirty = false;
    if (!this.same(data, this.view.data)) this.show({ data, back: verdict.keep === "account", turn: this.view.turn + 1 });
    this.show({ state: this.worth ? "account" : "idle" });
    this.keep();
  }

  set(change: Partial<T>) {
    const data = { ...this.view.data, ...change };
    if (this.same(data, this.view.data)) return;
    const had = this.worth;
    this.dirty = true;
    this.show({ data });
    if (had && !this.worth) this.emptied = true;
    this.show({ state: this.worth ? "saving" : "idle" });
    this.keep();
    this.soon();
  }

  /** Puts the other version in the box, and keeps this one in its place. */
  swap() {
    const { other, data, turn } = this.view;
    if (!other) return;
    this.dirty = true;
    this.show({ data: other, other: this.kind.worth(data) ? data : null, turn: turn + 1, state: "saving" });
    this.keep();
    this.soon();
  }

  /** Back to how the form started. What was there stays one press away. */
  startOver() {
    const { data, turn } = this.view;
    this.emptied ||= this.worth;
    this.dirty = true;
    this.show({ data: this.kind.blank, other: this.worth ? data : null, back: false, turn: turn + 1, state: "idle" });
    this.keep();
    this.soon();
  }

  /** Sends the writing somewhere. Saving stops first, so that a late copy cannot bring back what was just posted. */
  async send<R>(work: () => Promise<R>, after: T = this.kind.blank): Promise<R> {
    this.held = true;
    clearTimeout(this.timer);
    // A slow connection should not hold up the post itself. If the copy is still on its way by then, it is thrown out when it lands.
    if (this.busy) await Promise.race([this.busy, new Promise((done) => setTimeout(done, 4000))]);
    try {
      const result = await work();
      this.moves++;
      this.dirty = false;
      this.emptied = false;
      this.synced = null;
      this.since = 0;
      this.show({ data: after, state: "idle", other: null, back: false, turn: this.view.turn + 1 });
      this.places.writeLocal(null);
      return result;
    } catch (error) {
      if (this.dirty) this.soon();
      throw error;
    } finally {
      this.held = false;
    }
  }

  /** The page is going away, or out of sight. */
  close() {
    clearTimeout(this.timer);
    if (this.dirty && !this.held && this.checked) void this.push(true);
  }

  private keep() {
    const { data, other } = this.view;
    // Something emptied while offline is remembered too, or the account's copy would come back.
    this.places.writeLocal(this.worth || other || this.cleared ? JSON.stringify({ data, synced: this.synced, dirty: this.dirty, other }) : null);
  }

  private soon(wait = PAUSE) {
    this.since ||= Date.now();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void (this.checked ? this.push() : this.check()), Math.max(0, Math.min(wait, wait === PAUSE ? this.since + LONGEST - Date.now() : wait)));
  }

  private push(closing = false): Promise<void> {
    if (this.held) return Promise.resolve();
    if (this.busy) return this.busy;
    clearTimeout(this.timer);
    this.since = 0;
    this.busy = this.save(closing).finally(() => (this.busy = null));
    return this.busy.then(() => {
      // More was typed while that was on its way.
      if (this.dirty && this.view.state === "saving") this.soon();
    });
  }

  private async save(closing: boolean) {
    const { data } = this.view;
    const { moves } = this;
    const sent = () => moves !== this.moves;
    try {
      let answer = await this.places.save(this.worth ? data : null, this.synced, closing);
      if ("clash" in answer) {
        // Another device got there first. Theirs is offered, and this one goes on the account.
        const { clash } = answer;
        if (sent()) return;
        const theirs = clash.data && this.kind.read(clash.data);
        if (theirs && !this.same(theirs, data)) this.show({ other: theirs });
        this.synced = clash.savedAt;
        answer = await this.places.save(this.worth ? data : null, clash.savedAt, closing);
        if ("clash" in answer) throw new Error("Two devices are saving this at once.");
      }
      if (sent()) return void (await this.places.save(null, answer.savedAt, closing));
      this.moves++;
      this.synced = answer.savedAt;
      this.dirty = this.view.data !== data;
      if (!this.dirty) this.show({ state: this.worth ? "account" : "idle" });
    } catch (error) {
      if (sent()) return;
      this.show({ state: this.worth ? "device" : "idle" });
      if (this.places.passing(error) && !closing) this.soon(RETRY);
    }
    this.keep();
  }
}
