"use client";
import { ArrowLeft, ArrowRight, BookOpen, GalleryVertical, PanelTop, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type TouchEvent } from "react";
import Link from "@/components/link";
import { useCalm } from "@/components/providers/motion-provider";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/client";
import { composeIssue } from "@/lib/comics/compose";
import { GRIDS, SHAPES } from "@/lib/comics/interior";
import { issueName, readTime } from "@/lib/comics/kinds";
import type { AdView, IssueReading, ReaderHead } from "@/lib/comics/read";
import type { TradeExtras } from "@/lib/comics/schemas";
import { cn } from "@/lib/utils";
import { PullButton } from "./pull-button";
import { ComicPanel } from "./page/panel";
import { ComicLeaf, houseStyle, PlainCover, type Leaf } from "./page/view";

type View = "page" | "panel" | "scroll";
const VIEWS: Record<View, { name: string; icon: typeof BookOpen }> = { page: { name: "Pages", icon: BookOpen }, panel: { name: "Panel by panel", icon: PanelTop }, scroll: { name: "Scroll", icon: GalleryVertical } };
const KEPT = "comic-view";

/** Every page of an issue, in order. A book leaves out the ads, and whatever its maker did not want in it. */
export function leavesOf(issue: IssueReading, book?: TradeExtras | null, first = true): Leaf[] {
  const leaves = composeIssue(
    { issueId: issue.id, scenes: issue.scenes, grid: issue.grid, shape: issue.shape, hasSplash: !!issue.splash, hasRecap: !!issue.recap, hasWriter: issue.credits.some((c) => c.role === "WRITER"), ads: issue.ads, pinUps: issue.pinUps, hasTeaser: !!issue.teaser, hasLetters: issue.letters.length > 0, hasSoapbox: !!issue.soapbox },
    issue.interior,
  );
  if (!book) return leaves;
  return leaves.filter((l) => (l.kind === "ad" ? false : l.kind === "pinup" ? book.pinUps : l.kind === "soapbox" ? book.soapbox : l.kind === "cover" ? book.covers || first : true));
}

/** One stop on the way: a page, two pages next to each other, or a single panel. */
type Step = { key: string; at: number; leaves: (Leaf | null)[]; panel?: number; end?: true };
function stepsOf(leaves: Leaf[], view: View, two: boolean, end: boolean): Step[] {
  const steps: Step[] = [];
  if (view === "panel") {
    for (const leaf of leaves) {
      if (leaf.kind !== "panels") steps.push({ key: leaf.key, at: leaf.at, leaves: [leaf] });
      else leaf.page.panels.forEach((p, i) => !p.quiet && steps.push({ key: `${leaf.key}:${i}`, at: p.at, leaves: [leaf], panel: i }));
    }
  } else if (two) {
    // The cover is by itself on the right, as on a comic that is still closed.
    if (leaves[0]) steps.push({ key: leaves[0].key, at: leaves[0].at, leaves: [null, leaves[0]] });
    for (let i = 1; i < leaves.length; i += 2) steps.push({ key: leaves[i].key, at: leaves[i].at, leaves: [leaves[i], leaves[i + 1] ?? null] });
  } else {
    for (const leaf of leaves) steps.push({ key: leaf.key, at: leaf.at, leaves: [leaf] });
  }
  if (end) steps.push({ key: "end", at: 1, leaves: [], end: true });
  return steps;
}
/** The step that shows this place in the issue. */
function stepAt(steps: Step[], place: number) {
  if (place <= 0) return 0;
  let found = 0;
  steps.forEach((s, i) => {
    if (s.at <= place + 1e-6 && s.at > steps[found].at) found = i;
  });
  return found;
}

/** How much room there is, for deciding between one page and two. */
const sizeNow = () => `${window.innerWidth}x${window.innerHeight}`;
const onResize = (tell: () => void) => {
  window.addEventListener("resize", tell);
  return () => window.removeEventListener("resize", tell);
};

export function Reader({ head, first, place = 0, book, pulling }: { head: ReaderHead; first: IssueReading; place?: number; book?: TradeExtras | null; pulling: boolean }) {
  const router = useRouter();
  const reduced = useCalm();
  const [issues, setIssues] = useState<Record<string, IssueReading>>({ [first.id]: first });
  const [now, setNow] = useState(first.id);
  const [read, setRead] = useState(() => new Set(head.mark?.read ?? []));
  const [problem, setProblem] = useState<string | null>(null);
  const [chosen, setChosen] = useState<View | null>(null);
  const [w, h] = useSyncExternalStore(onResize, sizeNow, () => "1280x800").split("x").map(Number);
  const stage = useRef<HTMLDivElement>(null);

  const issue = issues[now];
  const { page } = issue.interior;
  const shape = SHAPES[issue.shape ?? page.shape];
  const flows = !!GRIDS[issue.grid ?? page.grid].flows || shape.ratio < 0.5;
  // Until somebody chooses: the way it was made to be read, or a panel at a time on a small screen.
  const view: View = chosen ?? (flows ? "scroll" : w < 700 ? "panel" : "page");
  const two = view === "page" && !shape.wide && w >= 1000 && w - 48 >= (h - 118) * shape.ratio * 1.8;

  const order = head.issues.findIndex((i) => i.id === now);
  const next = head.issues[order + 1] ?? null;
  const before = head.issues[order - 1] ?? null;
  const leaves = useMemo(() => leavesOf(issue, book, order <= 0), [issue, book, order]);
  // A book goes straight on. Anywhere else there is a page to catch your breath on.
  const steps = useMemo(() => stepsOf(leaves, view, two, !book || !next), [leaves, view, two, book, next]);
  const [at, setAt] = useState<{ place: number; key: string | null }>({ place, key: null });
  const exact = at.key ? steps.findIndex((s) => s.key === at.key) : -1;
  // After a change of view the same words are still on the screen.
  const step = exact >= 0 ? exact : at.key ? Math.max(steps.findIndex((s) => s.leaves.some((l) => l && at.key!.startsWith(l.key))), stepAt(steps, at.place)) : stepAt(steps, at.place);
  const [flip, setFlip] = useState<{ from: Step; back: boolean; n: number } | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows what was chosen here before
    setChosen((localStorage.getItem(KEPT) as View | null) ?? null);
  }, []);

  // ---- Where they are, for next time
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<{ issueId: string; place: number; done: boolean } | null>(null);
  const save = useCallback(
    (keepalive = false) => {
      clearTimeout(timer.current);
      const json = latest.current;
      latest.current = null;
      if (json && head.saveTo) void api(head.saveTo, { method: "PATCH", json, keepalive }).catch(() => {});
    },
    [head.saveTo],
  );
  const remember = useCallback(
    (issueId: string, place: number, done: boolean) => {
      latest.current = { issueId, place: Math.min(1, Math.max(0, place)), done: done || (latest.current?.issueId === issueId && latest.current.done) };
      if (done) setRead((r) => (r.has(issueId) ? r : new Set(r).add(issueId)));
      clearTimeout(timer.current);
      timer.current = setTimeout(save, 900);
    },
    [save],
  );
  useEffect(() => {
    const leave = () => save(true);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [save]);

  // ---- Going somewhere
  const load = useCallback(
    async (id: string) => {
      if (issues[id]) return issues[id];
      const got = await api<IssueReading>(`/api/comics/issues/${id}/read`);
      setIssues((all) => ({ ...all, [id]: got }));
      return got;
    },
    [issues],
  );
  const open = useCallback(
    async (id: string, place = 0) => {
      setProblem(null);
      try {
        await load(id);
      } catch (e) {
        return setProblem(errorMessage(e));
      }
      setFlip(null);
      setNow(id);
      setAt({ place, key: null });
      stage.current?.scrollTo(0, 0);
      remember(id, place, false);
      window.history.replaceState(null, "", `?issue=${id}`);
    },
    [load, remember],
  );
  const to = useCallback(
    (n: number) => {
      const s = steps[n];
      if (!s || n === step) return;
      if (view === "page" && !reduced && !s.end && !steps[step].end && Math.abs(n - step) === 1) setFlip((f) => ({ from: steps[step], back: n < step, n: (f?.n ?? 0) + 1 }));
      else setFlip(null);
      setAt({ place: s.at, key: s.key });
      stage.current?.scrollTo(0, 0);
      remember(now, s.at, s.at >= 1 || n === steps.length - 1);
    },
    [steps, step, view, reduced, now, remember],
  );
  const forward = useCallback(() => {
    if (step < steps.length - 1) return to(step + 1);
    remember(now, 1, true);
    if (next) void open(next.id);
  }, [step, steps.length, to, next, open, now, remember]);
  const back = useCallback(() => {
    if (step > 0) return to(step - 1);
    if (before) void open(before.id, book ? 1 : 0);
  }, [step, to, before, open, book]);

  // The next issue is ready by the time they get there.
  useEffect(() => {
    if (!next || step < steps.length - 4) return;
    const soon = setTimeout(() => void load(next.id).catch(() => {}), 250);
    return () => clearTimeout(soon);
  }, [next, step, steps.length, load]);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input, select, textarea, [role=dialog]")) return;
      const button = (e.target as HTMLElement).closest("button, a, [tabindex='0']");
      if (e.key === "Escape") router.push(head.back);
      else if (view === "scroll") return;
      else if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !button)) forward();
      else if (e.key === "ArrowLeft" || e.key === "PageUp") back();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [forward, back, router, head.back, view]);

  const touch = useRef<[number, number] | null>(null);
  const swipe = {
    onTouchStart: (e: TouchEvent) => void (touch.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null),
    onTouchEnd: (e: TouchEvent) => {
      if (!touch.current) return;
      const [x, y] = [e.changedTouches[0].clientX - touch.current[0], e.changedTouches[0].clientY - touch.current[1]];
      touch.current = null;
      if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.6) (x < 0 ? forward : back)();
    },
  };
  /** A click on the outer thirds of the page turns it. The buttons below do the same for everybody else. */
  const tap = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a, button, .cx-scroll") || window.getSelection()?.toString()) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    if (x > 0.62) forward();
    else if (x < 0.38) back();
  };
  const choose = (v: View) => {
    localStorage.setItem(KEPT, v);
    setFlip(null);
    setAt({ place: steps[step].at, key: steps[step].end ? null : steps[step].key });
    setChosen(v);
  };

  const ads = (ad: AdView): ReactNode => (ad.kind === "subscribe" ? <PullButton plain runId={issue.runId} title={issue.runTitle} pulling={pulling && issue.runId === first.runId} /> : ad.kind === "next" && next ? <button type="button" onClick={() => void open(next.id)}>Read it now</button> : null);
  const here = steps[step];
  const part = head.kind === "order" ? `Part ${order + 1} of ${head.title}` : head.kind === "trade" ? head.title : null;
  const place01 = view === "scroll" ? at.place : steps.length > 1 ? step / (steps.length - 1) : 1;

  const count = view === "panel" ? steps.filter((s) => !s.end).length : leaves.length;
  const pages = here.leaves.flatMap((l) => (l ? leaves.indexOf(l) + 1 : []));
  const whereNow = here.end ? "The end" : view === "panel" ? `Panel ${step + 1} of ${count}` : `${pages.length > 1 ? `Pages ${pages.join(" and ")}` : `Page ${pages[0]}`} of ${count}`;

  return (
    <div className="cx-reader dark" data-view={view} style={{ "--pages": two ? 2 : 1, "--leaf": shape.ratio } as CSSProperties}>
      <header className="flex min-h-14 items-center gap-2 px-2 sm:px-4">
        <Button asChild variant="ghost" size="icon">
          <Link href={head.back} aria-label="Close the comic">
            <X />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className="truncate font-bold [font-stretch:84%]">
            {issueName(issue.runTitle, issue.number)}
            {issue.title && <span className="font-normal text-muted-foreground">, {issue.title}</span>}
          </h1>
          {part && (
            <p className="truncate text-sm text-muted-foreground">
              {part}
              {head.issues[order]?.note && `. ${head.issues[order].note}`}
            </p>
          )}
        </div>
        {head.issues.length > 1 && (
          <select aria-label="Go to an issue" value={now} onChange={(e) => void open(e.target.value)} className="h-10 max-w-20 rounded-md border border-input bg-field px-2 sm:max-w-56">
            {head.issues.map((i, n) => (
              <option key={i.id} value={i.id}>
                {head.kind === "run" ? `#${i.number}${i.title ? ` ${i.title}` : ""}` : `${n + 1}. ${issueName(i.runTitle, i.number)}`}
                {read.has(i.id) ? " ✓" : ""}
              </option>
            ))}
          </select>
        )}
        <div role="radiogroup" aria-label="How to read" className="flex rounded-md border border-input">
          {(Object.keys(VIEWS) as View[]).map((v) => {
            const { name, icon: Icon } = VIEWS[v];
            return (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={name} title={name} onClick={() => choose(v)} className={cn("grid size-10 place-items-center text-muted-foreground outline-none first:rounded-l-md last:rounded-r-md hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring", view === v && "bg-accent text-gold-ink")}>
                <Icon className="size-5" aria-hidden />
              </button>
            );
          })}
        </div>
      </header>

      <div className="flex gap-1 px-2 sm:px-4" role="progressbar" aria-label="How far you are" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(((order < 0 ? 0 : order) + place01) / Math.max(1, head.issues.length) * 100)}>
        {(head.issues.length > 0 ? head.issues : [{ id: now, words: 1 }]).map((i) => (
          <span key={i.id} className="h-1.5 min-w-1 overflow-hidden rounded-full bg-white/18" style={{ flex: Math.max(400, i.words) }}>
            <span className="block h-full origin-left rounded-full bg-gold transition-transform duration-300" style={{ transform: `scaleX(${i.id === now ? place01 : read.has(i.id) ? 1 : 0})` }} />
          </span>
        ))}
      </div>

      {problem && (
        <p role="alert" className="mx-4 mt-3 rounded-md bg-crimson px-4 py-2 font-semibold">
          {problem}
        </p>
      )}

      {view === "scroll" ? (
        <Scroll key={book ? "book" : now} issues={issues} now={now} order={order} head={head} book={book} start={at.place} ads={ads} load={load} onPlace={(id, place, done) => {
          if (id !== now) setNow(id);
          setAt({ place, key: null });
          remember(id, place, done);
        }} end={<TheEnd issue={issue} head={head} next={next} read={read} pulling={pulling && issue.runId === first.runId} onNext={() => next && void open(next.id)} />} />
      ) : (
        <>
          <div ref={stage} className="cx-stage" tabIndex={0} role="group" aria-label={`${issueName(issue.runTitle, issue.number)}. ${whereNow}`} {...swipe}>
            {here.end ? (
              <TheEnd issue={issue} head={head} next={next} read={read} pulling={pulling && issue.runId === first.runId} onNext={() => next && void open(next.id)} />
            ) : view === "panel" ? (
              <div key={here.key} className="cx-single" onClick={tap}>
                <OnePanel step={here} issue={issue} ads={ads} />
              </div>
            ) : (
              <Book step={here} flip={flip} two={two} issue={issue} ads={ads} onTap={tap} onDone={() => setFlip(null)} />
            )}
          </div>
          <nav aria-label="Turn the page" className="flex min-h-14 items-center justify-between gap-3 px-2 sm:px-4">
            <Button variant="outline" onClick={back} disabled={step === 0 && !before}>
              <ArrowLeft aria-hidden />
              {step === 0 && before ? "Last issue" : "Back"}
            </Button>
            <p className="num text-center text-sm text-muted-foreground" aria-live="polite">
              {whereNow}
            </p>
            <Button variant="gold" onClick={forward} disabled={step === steps.length - 1 && !next}>
              {step === steps.length - 1 && next ? "Next issue" : "Next"}
              <ArrowRight aria-hidden />
            </Button>
          </nav>
        </>
      )}
    </div>
  );
}

type Shown = { issue: IssueReading; ads: (ad: AdView) => ReactNode };
function OnePanel({ step: { leaves, panel }, issue, ads }: { step: Step } & Shown) {
  const leaf = leaves[0]!;
  if (leaf.kind !== "panels" || panel === undefined) return <ComicLeaf leaf={leaf} issue={issue} ads={ads} loose sizes="(min-width: 700px) 576px, 100vw" />;
  return (
    <div className="cx-page cx-loose cx-alone" style={houseStyle(issue.interior, leaf.page.shape)}>
      <div className="cx-sheet">
        <ComicPanel panel={{ ...leaf.page.panels[panel], opens: true }} interior={issue.interior} place={issue.place?.art ?? null} loose sizes="(min-width: 700px) 576px, 100vw" />
      </div>
    </div>
  );
}

/** An open comic. While a page turns there are three layers: what was there, what will be there, and the page itself, printed on both sides. */
function Book({ step, flip, two, issue, ads, onTap, onDone }: { step: Step; flip: { from: Step; back: boolean; n: number } | null; two: boolean; onTap: (e: React.MouseEvent<HTMLDivElement>) => void; onDone: () => void } & Shown) {
  const half = (s: Step, side: 0 | 1) => (two ? s.leaves[side] : side === 1 ? s.leaves[0] : null) ?? null;
  const show = (leaf: Leaf | null) => leaf && <ComicLeaf key={leaf.key} leaf={leaf} issue={issue} ads={ads} />;
  const back = flip?.back ?? false;
  const [left, right] = flip ? (back ? [half(step, 0), half(flip.from, 1)] : [half(flip.from, 0), half(step, 1)]) : [half(step, 0), half(step, 1)];
  return (
    <div className="cx-book" data-two={two || undefined} data-closed={two ? (!half(step, 0) ? "front" : !half(step, 1) ? "back" : undefined) : undefined} onClick={onTap}>
      {two && <div className="cx-half" data-side="left">{show(left)}</div>}
      <div className="cx-half" data-side="right">{show(right)}</div>
      {flip && (
        <div key={flip.n} className="cx-turning" data-back={back || undefined} onAnimationEnd={(e) => e.target === e.currentTarget && onDone()} aria-hidden inert>
          <div className="cx-face">{show(back ? (two ? half(flip.from, 0) : half(step, 1)) : half(flip.from, 1))}</div>
          <div className="cx-face cx-verso">{two ? show(back ? half(step, 1) : half(step, 0)) : <span className="cx-blank" />}</div>
        </div>
      )}
    </div>
  );
}

/** Everything below each other. A book carries on by itself, issue after issue. */
function Scroll({ issues, now, order, head, book, start, ads, load, onPlace, end }: { issues: Record<string, IssueReading>; now: string; order: number; head: ReaderHead; book?: TradeExtras | null; start: number; ads: Shown["ads"]; load: (id: string) => Promise<IssueReading>; onPlace: (id: string, place: number, done: boolean) => void; end: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const [from] = useState(Math.max(0, order));
  const [until, setUntil] = useState(from);
  const list = head.issues.slice(from, until + 1).flatMap((i) => issues[i.id] ?? []);
  const shown = list.length > 0 ? list : [issues[now]];
  const more = book ? head.issues[until + 1] : undefined;
  const [startedAt] = useState(start);

  useEffect(() => {
    if (startedAt <= 0) return;
    const pages = [...box.current!.querySelectorAll<HTMLElement>("[data-at]")];
    pages.findLast((p) => Number(p.dataset.at) <= startedAt + 1e-6)?.scrollIntoView({ block: "start" });
  }, [startedAt]);
  useEffect(() => {
    if (!more || !foot.current) return;
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && void load(more.id).then(() => setUntil((u) => u + 1), () => {}), { root: box.current, rootMargin: "1200px" });
    seen.observe(foot.current);
    return () => seen.disconnect();
  }, [more, load]);

  const waiting = useRef(0);
  const look = () => {
    cancelAnimationFrame(waiting.current);
    waiting.current = requestAnimationFrame(() => {
      const b = box.current;
      if (!b) return;
      const line = b.getBoundingClientRect().top + b.clientHeight * 0.4;
      const page = [...b.querySelectorAll<HTMLElement>("[data-at]")].findLast((p) => p.getBoundingClientRect().top <= line);
      if (page) onPlace(page.dataset.issue!, Number(page.dataset.at), Number(page.dataset.at) >= 1 || b.scrollTop + b.clientHeight >= b.scrollHeight - 80);
    });
  };
  return (
    <div ref={box} className="cx-stage cx-long" tabIndex={0} role="group" aria-label="The whole comic, one page after another" onScroll={look}>
      {shown.map((issue, n) =>
        leavesOf(issue, book, from + n === 0).map((leaf) => (
          <div key={leaf.key} data-at={leaf.at} data-issue={issue.id}>
            <ComicLeaf leaf={leaf} issue={issue} ads={ads} loose sizes="(min-width: 700px) 672px, 100vw" />
          </div>
        )),
      )}
      <div ref={foot}>{!more && end}</div>
    </div>
  );
}

function TheEnd({ issue, head, next, read, pulling, onNext }: { issue: IssueReading; head: ReaderHead; next: ReaderHead["issues"][number] | null; read: Set<string>; pulling: boolean; onNext: () => void }) {
  const all = head.issues.length > 1 && head.issues.every((i) => i.id === issue.id || read.has(i.id));
  const again = issue.type !== "ONE_SHOT" && (issue.status === "CANON" || issue.status === "ONGOING");
  return (
    <div className="mx-auto grid w-full max-w-2xl gap-8 px-5 py-10 sm:grid-cols-[11rem_1fr] sm:items-center" data-testid="the-end">
      {next && (
        <button type="button" onClick={onNext} className="cx-standing mx-auto w-40 rounded-[2px] outline-none focus-visible:ring-4 focus-visible:ring-ring sm:w-44">
          {/* eslint-disable-next-line @next/next/no-img-element -- printed at one size, and loaded long before this */}
          {next.cover?.src ? <img src={next.cover.src} alt="" className="absolute inset-0 size-full object-cover" /> : <PlainCover title={next.runTitle} number={next.number} />}
          <span className="sr-only">Read {issueName(next.runTitle, next.number)}</span>
        </button>
      )}
      <div className={cn(!next && "sm:col-span-2 sm:text-center")}>
        <h2 className="display text-5xl">{next ? "Up next" : all ? "That was all of it" : "The end"}</h2>
        <p className="mt-3 text-lg text-muted-foreground">
          {next ? (
            <>
              <strong className="text-foreground">{issueName(next.runTitle, next.number)}</strong>
              {next.title && `, ${next.title}`}. {readTime(next.words)}.{next.note && ` ${next.note}`}
            </>
          ) : again && head.kind !== "trade" ? (
            "You are up to date. The next issue has not been written yet."
          ) : (
            "Now is a good moment to tell whoever made this what you thought of it."
          )}
        </p>
        <div className={cn("mt-6 flex flex-wrap gap-2", !next && "sm:justify-center")}>
          {next && (
            <Button variant="gold" size="lg" onClick={onNext}>
              Read the next issue
            </Button>
          )}
          {!next && again && <PullButton runId={issue.runId} title={issue.runTitle} pulling={pulling} size="lg" />}
          <Button asChild variant="outline" size="lg">
            <Link href={`/comics/runs/${issue.runId}#letters`}>Write a letter</Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link href={`/threads/${issue.threadId}`}>See the thread</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
