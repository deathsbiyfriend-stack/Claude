"use client";
import { ArrowLeft, ArrowRight, BookOpen, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { Pills, Slider, Toggle } from "@/components/cards/studio/parts";
import { Field, FormError, selectClass } from "@/components/field";
import Link from "@/components/link";
import { pasteStyled } from "@/components/paste";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, useRequest } from "@/lib/client";
import { lettersFor } from "@/lib/comics/cover-draw";
import { BARCODES, BORDERS, CREDIT_STYLES, GRADES, GRIDS, GUTTER_COLORS, GUTTERS, IMPRINT_MARKS, NUMBER_STYLES, PAGE_BORDERS, PAPERS, PART_KEYS, SHAPES, TONES, VOICES, type Dress, type Grid, type Interior, type PartKey, type Shape, type Voice as VoiceKey } from "@/lib/comics/interior";
import { COMICS, ROLE_KEYS } from "@/lib/comics/kinds";
import type { PictureView } from "@/lib/comics/pictures";
import type { AdView, IssueReading, RunChoice } from "@/lib/comics/read";
import type { InteriorDesk } from "@/lib/comics/studio";
import { fontOf, FONTS, type FontKey } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import { CoverPreview } from "./cover-studio";
import { CreditsEditor } from "./credits-editor";
import { Colors, Layer } from "./drawer";
import { Finder } from "./finder";
import { ComicLeaf, type Leaf } from "./page/view";
import { RunLine } from "./pick-desk";
import { PictureField } from "./picture-field";
import { leavesOf } from "./reader";
import { sampleIssue, sampleLeaf, StyleSample } from "./style-sample";
import { useLetters } from "./use-letters";

type Desk = InteriorDesk;
type Other = Desk["others"][number];
/** What belongs to the whole comic. */
type Whole = { preset: string | null; interior: Interior; dress: Dress; subImprintId: string | null; soapbox: Desk["soapbox"]; others: Other[] };
type SplashState = { picture: PictureView | null; caption: string; style: "FULL_BLEED" | "FRAMED" | "SPLIT"; focusX: number; focusY: number };
/** What belongs to the one issue that is on the table. */
type One = { grid: Grid | null; shape: Shape | null; out: string[]; splash: SplashState; recap: { text: string; off: boolean } };
type Tab = "house" | "page" | "splash" | "recap" | "credits" | "lettering" | "ads" | "pinUps" | "soapbox" | "dress";

const names = <K extends string>(of: Record<K, { name: string }>) => Object.fromEntries(Object.entries(of).map(([k, v]) => [k, (v as { name: string }).name])) as Record<K, string>;
const SPLASHES = { FULL_BLEED: "To the edges", FRAMED: "In a frame", SPLIT: "With the title below" } as const;
const PIN_KINDS = { SOLO: "One character", TEAM: "A team", VARIANT: "Another version" } as const;
const AD_PLACES = { MID: "In the middle", END: "At the end", BACK: "On the back" } as const;
const PAGE_NAMES: Record<Leaf["kind"], string> = { cover: "Cover", splash: "Splash page", recap: "Recap", credits: "Credits", panels: "Story", ad: "House ad", pinup: "Pin-up", teaser: "Next issue", letters: "Letters", soapbox: "Soapbox" };

const wholeOf = (d: Desk): Whole => ({ preset: null, interior: d.interior, dress: d.dress, subImprintId: d.subImprintId, soapbox: d.soapbox, others: d.others });
const oneOf = (i: Desk["issue"]): One => ({
  grid: i?.grid ?? null,
  shape: i?.shape ?? null,
  out: i?.posts.filter((p) => p.out).map((p) => p.id) ?? [],
  splash: i?.splash ? { picture: i.splash.picture, caption: i.splash.caption ?? "", style: i.splash.style, focusX: i.splash.focusX, focusY: i.splash.focusY } : { picture: null, caption: "", style: "FULL_BLEED", focusX: 50, focusY: 35 },
  recap: i?.recap ?? { text: "", off: false },
});
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Everything between the covers, with the page it changes next to it. */
export function InteriorStudio({ desk }: { desk: Desk }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [whole, setWhole] = useState(() => wholeOf(desk));
  const [keptWhole, setKeptWhole] = useState(whole);
  const [one, setOne] = useState(() => oneOf(desk.issue));
  const [keptOne, setKeptOne] = useState(one);
  const [tab, setTab] = useState<Tab>("house");
  const [turned, setTurned] = useState<number | null>(null);
  const [voice, setVoice] = useState<VoiceKey>("DIALOGUE");
  const [at, setAt] = useState(desk.issue?.id);
  if (at !== desk.issue?.id) {
    const next = oneOf(desk.issue);
    setAt(desk.issue?.id);
    setOne(next);
    setKeptOne(next);
    setTurned(null);
  }
  const { interior, dress } = whole;
  const dirtyWhole = !same(whole, keptWhole);
  const dirtyOne = !same(one, keptOne);
  const dirty = dirtyWhole || dirtyOne;
  useEffect(() => {
    if (!dirty) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stay);
    return () => removeEventListener("beforeunload", stay);
  }, [dirty]);

  const set = <K extends PartKey>(part: K, change: Partial<Interior[K]>) => setWhole((w) => ({ ...w, interior: { ...w.interior, [part]: { ...w.interior[part], ...change } } }));
  const setDress = (change: Partial<Dress>) => setWhole((w) => ({ ...w, dress: { ...w.dress, ...change } }));
  const setSplash = (change: Partial<SplashState>) => setOne((o) => ({ ...o, splash: { ...o.splash, ...change } }));
  const setSoapbox = (change: Partial<Whole["soapbox"]>) => setWhole((w) => ({ ...w, soapbox: { ...w.soapbox, ...change } }));
  const setOthers = (others: Other[]) => setWhole((w) => ({ ...w, others, interior: { ...w.interior, ads: { ...w.interior.ads, others: others.map((o) => o.id) } } }));
  const open = (key: Tab) => {
    setTab(key);
    setTurned(null);
  };

  const save = async () => {
    if (dirtyWhole) {
      const parts = Object.fromEntries(PART_KEYS.filter((k) => whole.preset || !same(interior[k], keptWhole.interior[k])).map((k) => [k, interior[k]]));
      const { title, body, signature, picture } = whole.soapbox;
      await api(`/api/comics/runs/${desk.id}/interior`, {
        method: "PATCH",
        json: {
          ...(whole.preset && { preset: whole.preset }),
          parts,
          ...((whole.preset || !same(dress, keptWhole.dress)) && { dress }),
          ...(whole.subImprintId !== keptWhole.subImprintId && { subImprintId: whole.subImprintId }),
          ...(!same(whole.soapbox, keptWhole.soapbox) && { soapbox: { title, body, signature, pictureId: picture?.id ?? null } }),
        },
      });
      setKeptWhole(whole);
    }
    if (dirtyOne && desk.issue) {
      const to = `/api/comics/issues/${desk.issue.id}`;
      if (one.grid !== keptOne.grid || one.shape !== keptOne.shape || !same(one.out, keptOne.out)) await api(to, { method: "PATCH", json: { panelGrid: one.grid, pageShape: one.shape, leaveOut: one.out } });
      if (!same(one.recap, keptOne.recap)) await api(`${to}/recap`, { method: "PATCH", json: { overrideBody: one.recap.text, isDisabled: one.recap.off } });
      if (!same(one.splash, keptOne.splash)) {
        const { picture, ...rest } = one.splash;
        if (picture) await api(`${to}/splash`, { method: "PATCH", json: { pictureId: picture.id, ...rest } });
        else if (keptOne.splash.picture) await api(`${to}/splash`, { method: "DELETE" });
      }
      setKeptOne(one);
    }
  };
  const press = () =>
    void run(async () => {
      await save();
      toast.success("Saved");
      router.refresh();
    });
  const toIssue = (id: string) =>
    void run(async () => {
      if (dirty) await save();
      router.replace(`/comics/runs/${desk.id}/interior?issue=${id}`, { scroll: false });
    });

  // ---- The page on the table
  const late = useDeferredValue(whole);
  const lateOne = useDeferredValue(one);
  const issue: IssueReading = useMemo(() => {
    const from = desk.issue?.reading ?? { ...sampleIssue(late.interior), runTitle: desk.title };
    const splash = lateOne.splash;
    const ads = late.interior.ads;
    const wanted = (list: AdView[]) => list.filter((a) => a.kind === "custom" || (a.kind !== "others" && ads[a.kind]));
    const others: AdView[] = late.others.length > 0 ? [{ key: "others", kind: "others", headline: "Also on the rack", body: `If you like ${desk.title}, start here.`, href: null, covers: late.others, picture: null }] : [];
    return {
      ...from,
      interior: late.interior,
      dress: late.dress,
      grid: lateOne.grid,
      shape: lateOne.shape,
      scenes: from.scenes.filter((s) => !lateOne.out.includes(s.id)),
      splash: splash.picture && { ...splash, picture: splash.picture, caption: splash.caption || null },
      recap: lateOne.recap.off ? null : lateOne.recap.text.trim() ? { text: lateOne.recap.text, own: true } : from.recap,
      ads: { mid: [...others, ...wanted(from.ads.mid)], end: wanted(from.ads.end), back: wanted(from.ads.back) },
      pinUps: desk.issue?.pinUps.map((p) => ({ id: p.id, caption: p.caption, credit: p.artistCredit, type: p.pinUpType, picture: p.picture })) ?? [],
      credits: ROLE_KEYS.flatMap((role) => {
        const found = desk.credits.filter((c) => c.role === role).map((c) => ({ name: c.user?.username ?? c.name ?? "", username: c.user?.username ?? null }));
        return found.length > 0 ? [{ role, names: found }] : [];
      }),
      soapbox: late.soapbox.body.trim() ? { title: late.soapbox.title || null, body: late.soapbox.body, signature: late.soapbox.signature || null, picture: late.soapbox.picture } : null,
    };
  }, [desk, late, lateOne]);
  const leaves = useMemo(() => {
    const all = leavesOf(issue);
    // Without a story yet, a made-up page shows what the panels look like.
    return issue.scenes.length > 0 ? all : [...all.filter((l) => l.kind === "cover"), sampleLeaf(late.interior), ...all.filter((l) => l.kind !== "cover" && l.kind !== "panels")];
  }, [issue, late.interior]);
  const looksFor: Record<Tab, Leaf["kind"]> = { house: "panels", page: "panels", splash: "splash", recap: "recap", credits: "credits", lettering: "panels", ads: "ad", pinUps: "pinup", soapbox: "soapbox", dress: "cover" };
  const found = leaves.findIndex((l) => l.kind === looksFor[tab]);
  const page = Math.min(turned ?? (found >= 0 ? found : Math.max(0, leaves.findIndex((l) => l.kind === "panels"))), leaves.length - 1);
  const voices = useMemo(() => sampleLeaf(late.interior, true), [late.interior]);
  const speaking = tab === "lettering" && turned === null;
  const leaf = speaking ? voices : leaves[page];
  const shape = leaf.kind === "panels" ? leaf.page.shape : (issue.shape ?? late.interior.page.shape);
  const turn = (by: number) => setTurned(Math.min(leaves.length - 1, Math.max(0, (speaking ? leaves.findIndex((l) => l.kind === "panels") - (by > 0 ? 1 : 0) : page) + by)));

  // ---- The cover, for the trade dress
  const letters = useLetters(lettersFor(desk.cover.design));
  const facts = useMemo(() => {
    const imprint = desk.imprints.find((i) => i.id === late.subImprintId);
    return { ...desk.cover.facts, dress: late.dress, imprint: imprint ? { name: imprint.name, logo: imprint.logo } : null };
  }, [desk, late.dress, late.subImprintId]);

  const drawer = (key: Tab, title: string, now: string, children: ReactNode) => (
    <Layer title={title} now={now} open={tab === key} onOpen={() => open(key)}>
      {children}
    </Layer>
  );
  const only = desk.issue ? `#${desk.issue.number}` : null;
  const noIssue = (
    <p className="rounded-md border-2 border-dashed border-input p-4 text-muted-foreground">
      This goes with one issue. <Link href={`/comics/runs/${desk.id}/edit#issues`} className="inline-link">Add an issue first</Link>.
    </p>
  );
  const v = interior.lettering[voice];
  const fontPicker = (id: string, label: string, value: FontKey, pick: (key: FontKey) => void) => <FontPicker id={id} label={label} value={value} yours={desk.fonts} onPick={pick} />;

  return (
    <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,29rem)_minmax(0,1fr)]">
      <div className="cx-easel cx-table">
        <h2 className="sr-only">The page on the table</h2>
        {tab === "dress" && turned === null ? (
          <CoverPreview design={desk.cover.design} facts={facts} letters={letters} />
        ) : (
          <div className="cx-proof" data-shape={shape} style={{ "--r": SHAPES[shape].ratio } as CSSProperties} data-testid="proof" data-page={leaf.kind}>
            <ComicLeaf leaf={leaf} issue={issue} sizes="460px" />
          </div>
        )}
        <div className="cx-easel-tools">
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="icon" onClick={() => turn(-1)} disabled={page === 0 && !speaking} aria-label="The page before">
              <ArrowLeft />
            </Button>
            <Button variant="secondary" size="icon" onClick={() => turn(1)} disabled={page === leaves.length - 1 && !speaking} aria-label="The next page">
              <ArrowRight />
            </Button>
            <p className="text-sm leading-tight max-lg:hidden" aria-live="polite">
              <strong className="block">{speaking ? "Every voice once" : PAGE_NAMES[leaf.kind]}</strong>
              {!speaking && (
                <span className="text-muted-foreground">
                  Page {page + 1} of {leaves.length}
                </span>
              )}
            </p>
          </div>
          <Button variant="gold" onClick={press} disabled={pending || !dirty} className="lg:ml-auto lg:min-w-28" data-testid="save">
            {pending ? "One moment" : dirty ? "Save" : "Saved"}
          </Button>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        <FormError>{error}</FormError>
        {desk.issues.length > 0 && (
          <div className="flex flex-wrap items-end gap-3 pb-3">
            <label className="min-w-48 flex-1">
              <span className="mb-1 block font-bold">The issue on the table</span>
              <select value={desk.issue?.id ?? ""} disabled={pending} onChange={(e) => toIssue(e.target.value)} className={selectClass}>
                {desk.issues.map((i) => (
                  <option key={i.id} value={i.id}>
                    #{i.issueNumber} {i.title}
                  </option>
                ))}
              </select>
            </label>
            <Button asChild variant="outline">
              <Link href={`/comics/runs/${desk.id}/read?issue=${desk.issue?.id}`}>
                <BookOpen aria-hidden /> Read it
              </Link>
            </Button>
          </div>
        )}

        {drawer(
          "house",
          "House style",
          desk.presets.find((p) => p.key === (whole.preset ?? desk.preset))?.name ?? "Your own",
          <>
            <p className="text-muted-foreground">Start from one of these, then change what you like. Your words and pictures stay.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {desk.presets.map((p) => (
                <button key={p.key} type="button" aria-pressed={whole.preset === p.key} onClick={() => (setWhole((w) => ({ ...w, preset: p.key, interior: { ...w.interior, page: p.interior.page, lettering: p.interior.lettering, house: p.interior.house }, dress: { ...w.dress, ...p.dress } })), setTurned(null))} className="flex flex-col rounded-md border-2 border-input bg-card p-2 text-left outline-none hover:bg-accent focus-visible:ring-4 focus-visible:ring-ring aria-pressed:border-gold aria-pressed:bg-accent">
                  <StyleSample interior={p.interior} />
                  <span className="mt-2 font-bold">{p.name}</span>
                </button>
              ))}
            </div>
            <Colors items={[["Accent", interior.house.accent, (accent) => set("house", { accent })], ["Second colour", interior.house.second, (second) => set("house", { second })], ["Ink", interior.house.ink, (ink) => set("house", { ink })], ["Empty sky", interior.house.sky, (sky) => set("house", { sky })]]} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {fontPicker("house-heading", "Headings", interior.house.heading, (heading) => set("house", { heading }))}
              {fontPicker("house-body", "Everything else", interior.house.body, (body) => set("house", { body }))}
            </div>
            <Pills label="On the pictures" options={TONES} value={interior.house.tone} onChange={(tone) => set("house", { tone })} />
            <Pills label="Colours" options={GRADES} value={interior.house.grade} onChange={(grade) => set("house", { grade })} />
            <Toggle id="house-faces" label="Faces in the panels" hint="Whoever is speaking is drawn behind their words." checked={interior.house.faces} onChange={(faces) => set("house", { faces })} />
          </>,
        )}
        {drawer(
          "page",
          "Page layout",
          `${GRIDS[interior.page.grid].name}, ${SHAPES[interior.page.shape].name.toLowerCase()}`,
          <>
            <Pills label="Page shape" options={names(SHAPES)} value={interior.page.shape} onChange={(s) => set("page", { shape: s })} />
            <GridPicker value={interior.page.grid} wide={SHAPES[interior.page.shape].wide} onPick={(grid) => set("page", { grid })} />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Pills label="Space between panels" options={names(GUTTERS)} value={interior.page.gutter} onChange={(gutter) => set("page", { gutter })} />
              <Pills label="Colour of that space" options={GUTTER_COLORS} value={interior.page.gutterColor} onChange={(gutterColor) => set("page", { gutterColor })} />
              <Pills label="Lines around panels" options={BORDERS} value={interior.page.border} onChange={(border) => set("page", { border })} />
              <Pills label="Line around the page" options={PAGE_BORDERS} value={interior.page.pageBorder} onChange={(pageBorder) => set("page", { pageBorder })} />
              <Pills label="Paper" options={names(PAPERS)} value={interior.page.paper} onChange={(paper) => set("page", { paper })} />
              <Slider label="Round corners" min={0} max={16} step={1} value={interior.page.radius} onChange={(radius) => set("page", { radius })} show={String(interior.page.radius)} />
            </div>
            {desk.issue && (
              <div className="space-y-4 border-t border-input pt-5">
                <h3 className="text-xl">Only in {only}</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label>
                    <span className="mb-1 block font-bold">Panels</span>
                    <select value={one.grid ?? ""} onChange={(e) => setOne({ ...one, grid: (e.target.value as Grid) || null })} className={selectClass}>
                      <option value="">Like the rest of the comic</option>
                      {(Object.keys(GRIDS) as Grid[]).map((g) => (
                        <option key={g} value={g}>
                          {GRIDS[g].name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="mb-1 block font-bold">Page shape</span>
                    <select value={one.shape ?? ""} onChange={(e) => setOne({ ...one, shape: (e.target.value as Shape) || null })} className={selectClass}>
                      <option value="">Like the rest of the comic</option>
                      {(Object.keys(SHAPES) as Shape[]).map((k) => (
                        <option key={k} value={k}>
                          {SHAPES[k].name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Posts posts={desk.issue.posts} out={one.out} onChange={(out) => setOne({ ...one, out })} />
              </div>
            )}
          </>,
        )}
        {drawer(
          "lettering",
          "Lettering",
          fontOf(interior.lettering.DIALOGUE.font)?.name ?? "",
          <>
            <Pills label="Which voice?" options={names(VOICES)} value={voice} onChange={setVoice} />
            <p>
              Written in a post as <code className="rounded-sm bg-accent px-1.5 py-0.5 text-sm">{VOICES[voice].sample}</code>
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{fontPicker(`voice-${voice}`, "Font", v.font, (font) => set("lettering", { [voice]: { ...v, font } }))}</div>
            <Colors items={[["Words", v.ink, (ink) => set("lettering", { [voice]: { ...v, ink } })], [voice === "SFX" ? "Second colour" : "Balloon", v.fill, (fill) => set("lettering", { [voice]: { ...v, fill } })], ["Line", v.line, (line) => set("lettering", { [voice]: { ...v, line } })]]} />
            <div className="space-y-3 border-t border-input pt-4">
              <Slider label="Bend of the sound effects" min={0} max={30} step={1} value={interior.lettering.arc} onChange={(arc) => set("lettering", { arc })} show={`${interior.lettering.arc}°`} />
              <Toggle id="lettering-shadow" label="Shadow under sound effects" checked={interior.lettering.shadow} onChange={(shadow) => set("lettering", { shadow })} />
              <Toggle id="lettering-capitals" label="ALL CAPITALS" hint="The way it was done by hand. Whispers stay small." checked={interior.lettering.capitals} onChange={(capitals) => set("lettering", { capitals })} />
            </div>
          </>,
        )}
        {drawer(
          "splash",
          "Splash page",
          !interior.splash.on ? "Off" : one.splash.picture ? SPLASHES[one.splash.style] : "None yet",
          <>
            <Toggle id="splash-on" label="Splash pages in this comic" checked={interior.splash.on} onChange={(on) => set("splash", { on })} />
            {!desk.issue ? (
              noIssue
            ) : (
              <>
                <PictureField use="SPLASH" label={`The splash page of ${only}`} hint="At least 650 pixels wide. Tall pictures fill the page best." value={one.splash.picture} onChange={(picture) => setSplash({ picture })} />
                {one.splash.picture && (
                  <>
                    <Pills label="How it is printed" options={SPLASHES} value={one.splash.style} onChange={(style) => setSplash({ style })} />
                    <Field id="splash-caption" label="Words on it (optional)">
                      <Textarea id="splash-caption" rows={2} maxLength={300} value={one.splash.caption} onChange={(e) => setSplash({ caption: e.target.value })} />
                    </Field>
                    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                      <Slider label="Left and right" min={0} max={100} step={1} value={one.splash.focusX} onChange={(focusX) => setSplash({ focusX })} show={`${one.splash.focusX}%`} />
                      <Slider label="Up and down" min={0} max={100} step={1} value={one.splash.focusY} onChange={(focusY) => setSplash({ focusY })} show={`${one.splash.focusY}%`} />
                    </div>
                  </>
                )}
              </>
            )}
          </>,
        )}
        {drawer(
          "recap",
          "Recap",
          !interior.recap.on || one.recap.off ? "Off" : one.recap.text.trim() ? "Your own" : "Writes itself",
          <>
            <Toggle id="recap-on" label="Recap pages in this comic" hint="From the second issue on, a page says what came before." checked={interior.recap.on} onChange={(on) => set("recap", { on })} />
            <Field id="recap-heading" label="Heading">
              <Input id="recap-heading" value={interior.recap.heading} maxLength={40} placeholder="Previously" onChange={(e) => set("recap", { heading: e.target.value })} />
            </Field>
            {!desk.issue ? (
              noIssue
            ) : (
              <>
                <Toggle id="recap-one" label={`A recap in ${only}`} checked={!one.recap.off} onChange={(on) => setOne({ ...one, recap: { ...one.recap, off: !on } })} />
                <Field id="recap-text" label="Your own words (optional)" hint={desk.issue.reading?.recap ? "Leave it empty, and it is put together from the blurb and the teaser of the issue before." : "This is the first issue, so there is only a recap if you write one."}>
                  <Textarea id="recap-text" rows={5} maxLength={1500} value={one.recap.text} disabled={one.recap.off} placeholder={desk.issue.reading?.recap?.text.slice(0, 400)} onChange={(e) => setOne({ ...one, recap: { ...one.recap, text: e.target.value } })} />
                </Field>
              </>
            )}
          </>,
        )}
        {drawer(
          "credits",
          "Credits",
          interior.credits.on ? CREDIT_STYLES[interior.credits.style] : "Off",
          <>
            <Toggle id="credits-on" label="A page with everybody who helped" checked={interior.credits.on} onChange={(on) => set("credits", { on })} />
            <Field id="credits-heading" label="Heading">
              <Input id="credits-heading" value={interior.credits.heading} maxLength={40} placeholder="The Bullpen" onChange={(e) => set("credits", { heading: e.target.value })} />
            </Field>
            <Pills label="Style" options={CREDIT_STYLES} value={interior.credits.style} onChange={(style) => set("credits", { style })} />
            <CreditsEditor runId={desk.id} credits={desk.credits} />
          </>,
        )}
        {drawer(
          "ads",
          "House ads",
          interior.ads.on ? "On" : "Off",
          <>
            <Toggle id="ads-on" label="Ads in this comic" hint="For comics, never for anything else." checked={interior.ads.on} onChange={(on) => set("ads", { on })} />
            <div className={cn("space-y-5", !interior.ads.on && "opacity-50")} inert={!interior.ads.on}>
              <div>
                <Toggle id="ads-next" label="The next issue" checked={interior.ads.next} onChange={(next) => set("ads", { next })} />
                <Toggle id="ads-subscribe" label="Your pull list" hint="Shown in the newest issue." checked={interior.ads.subscribe} onChange={(subscribe) => set("ads", { subscribe })} />
                <Toggle id="ads-letters" label="Write us a letter" checked={interior.ads.letters} onChange={(letters) => set("ads", { letters })} />
                <Toggle id="ads-event" label="The event that is on now" hint="Whenever there is one." checked={interior.ads.event} onChange={(event) => set("ads", { event })} />
              </div>
              <div>
                <h3 className="mb-2 text-xl">Other comics</h3>
                {whole.others.length > 0 && (
                  <ul className="mb-3 flex flex-wrap gap-2">
                    {whole.others.map((o) => (
                      <li key={o.id} className="flex items-center gap-1.5 rounded-md bg-accent py-1 pr-1 pl-3 font-semibold">
                        {o.title}
                        <button type="button" onClick={() => setOthers(whole.others.filter((x) => x.id !== o.id))} aria-label={`Take out ${o.title}`} className="grid size-7 place-items-center rounded-sm outline-none hover:bg-card focus-visible:ring-3 focus-visible:ring-ring">
                          <X className="size-4" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {whole.others.length < 4 ? (
                  <Finder<RunChoice> id="ad-runs" from="/api/comics/search?q=" read={(r: never) => (r as { runs: RunChoice[] }).runs} row={(r) => <RunLine run={r} />} onPick={(r) => setOthers([...whole.others, { id: r.id, title: r.title, cover: r.cover }])} skip={[desk.id, ...whole.others.map((o) => o.id)]} label="Find a comic to put in the ad" placeholder="Find a comic" empty="There are no other comics yet." />
                ) : (
                  <p className="text-muted-foreground">Four is as many as fit on a page.</p>
                )}
              </div>
              <OwnAds runId={desk.id} ads={desk.ads} />
            </div>
          </>,
        )}
        {drawer(
          "pinUps",
          "Pin-ups",
          !interior.pinUps.on ? "Off" : desk.issue && desk.issue.pinUps.length > 0 ? String(desk.issue.pinUps.length) : "None yet",
          <>
            <Toggle id="pins-on" label="Pin-ups in this comic" hint="A whole page for one picture, at the end of the issue." checked={interior.pinUps.on} onChange={(on) => set("pinUps", { on })} />
            {desk.issue ? <PinUps issue={desk.issue} /> : noIssue}
          </>,
        )}
        {drawer(
          "soapbox",
          "Soapbox",
          !interior.soapbox.on ? "Off" : whole.soapbox.body.trim() ? whole.soapbox.title || "Yours" : "Empty",
          <>
            <Toggle id="soapbox-on" label="A page for your own words" checked={interior.soapbox.on} onChange={(on) => set("soapbox", { on })} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="soapbox-heading" label="Name of the column">
                <Input id="soapbox-heading" value={interior.soapbox.heading} maxLength={40} placeholder="The Soapbox" onChange={(e) => set("soapbox", { heading: e.target.value })} />
              </Field>
              <Field id="soapbox-title" label="Headline (optional)">
                <Input id="soapbox-title" value={whole.soapbox.title} maxLength={80} onChange={(e) => setSoapbox({ title: e.target.value })} />
              </Field>
            </div>
            <Field id="soapbox-body" label="What do you want to say?" hint={`${whole.soapbox.body.length} of ${COMICS.soapbox}. *One star* around a word makes it italic, and **two** make it bold.`}>
              <Textarea id="soapbox-body" rows={8} maxLength={COMICS.soapbox} value={whole.soapbox.body} onChange={(e) => setSoapbox({ body: e.target.value })} onPaste={pasteStyled} />
            </Field>
            <Field id="soapbox-signature" label="Signed (optional)">
              <Input id="soapbox-signature" value={whole.soapbox.signature} maxLength={60} onChange={(e) => setSoapbox({ signature: e.target.value })} />
            </Field>
            <PictureField use="SOAPBOX" label="Picture (optional)" value={whole.soapbox.picture} onChange={(picture) => setSoapbox({ picture })} />
          </>,
        )}
        {drawer(
          "dress",
          "Trade dress",
          IMPRINT_MARKS[dress.mark],
          <>
            <p className="text-muted-foreground">The small print of a comic. It goes on every cover this comic has, and those are printed again when you save.</p>
            <Field id="dress-imprint" label="Imprint" hint={<>Make your own in <Link href="/me/shelf#imprints" className="inline-link">your Long Box</Link>.</>}>
              <select id="dress-imprint" value={whole.subImprintId ?? ""} onChange={(e) => setWhole({ ...whole, subImprintId: e.target.value || null })} className={selectClass}>
                <option value="">Skepseis Comics</option>
                {desk.imprints.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </Field>
            {!whole.subImprintId && <Pills label="Skepseis logo" options={IMPRINT_MARKS} value={dress.mark} onChange={(mark) => setDress({ mark })} />}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="dress-price" label="Price" hint={desk.cover.design.dress.price ? `The main cover says ${desk.cover.design.dress.price} by itself. Change that in the Cover Studio.` : "Whatever you like. Nobody pays it."}>
                <Input id="dress-price" value={dress.price} maxLength={16} onChange={(e) => setDress({ price: e.target.value })} />
              </Field>
              <Field id="dress-date" label="Cover date" hint={desk.cover.design.dress.date ? `The main cover says ${desk.cover.design.dress.date} by itself.` : "Empty for none."}>
                <Input id="dress-date" value={dress.coverDate} maxLength={24} placeholder="JAN 1986" onChange={(e) => setDress({ coverDate: e.target.value })} />
              </Field>
            </div>
            <Pills label="Issue number" options={NUMBER_STYLES} value={dress.number} onChange={(number) => setDress({ number })} />
            <Pills label="Barcode" options={BARCODES} value={dress.barcode} onChange={(barcode) => setDress({ barcode })} />
            <Toggle id="dress-rating" label="The mark of the Comic Code" checked={dress.rating} onChange={(rating) => setDress({ rating })} />
          </>,
        )}
      </div>
    </div>
  );
}

function FontPicker({ id, label, value, yours, onPick }: { id: string; label: string; value: FontKey; yours: FontKey[]; onPick: (key: FontKey) => void }) {
  const locked = FONTS.filter((f) => !yours.includes(f.key) && f.key !== value);
  return (
    <label htmlFor={id}>
      <span className="mb-1 block font-bold">{label}</span>
      <select id={id} value={value} onChange={(e) => onPick(e.target.value as FontKey)} className={selectClass} style={{ fontFamily: fontOf(value)?.css }}>
        {FONTS.filter((f) => !locked.includes(f)).map((f) => (
          <option key={f.key} value={f.key} style={{ fontFamily: f.css }}>
            {f.name}
          </option>
        ))}
        {locked.length > 0 && (
          <optgroup label="In the shop">
            {locked.map((f) => (
              <option key={f.key} value={f.key} disabled>
                {f.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  );
}

/** Ten ways to cut up a page, each drawn small. */
function GridPicker({ value, wide, onPick }: { value: Grid; wide: boolean; onPick: (grid: Grid) => void }) {
  return (
    <div>
      <p className="mb-1.5 font-bold">Panels</p>
      <div role="radiogroup" aria-label="Panels" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {(Object.keys(GRIDS) as Grid[]).map((key) => {
          const { cols, rows, cells } = (wide && GRIDS[key].wide) || GRIDS[key].tall;
          const [w, h] = wide ? [64, 36] : [40, 60];
          return (
            <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onPick(key)} className="flex flex-col items-center gap-1.5 rounded-md border-2 border-input bg-card px-1 py-2.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent">
              <svg viewBox={`0 0 ${w} ${h}`} className="h-12 w-auto" aria-hidden>
                <rect width={w} height={h} rx="1.5" className="fill-foreground/15" />
                {cells.map(([c, r, cw, ch], i) => (
                  <rect key={i} x={2 + (c * (w - 4)) / cols + 0.8} y={2 + (r * (h - 4)) / rows + 0.8} width={(cw * (w - 4)) / cols - 1.6} height={(ch * (h - 4)) / rows - 1.6} className="fill-foreground/75" />
                ))}
              </svg>
              <span className="text-center text-sm leading-tight font-bold">{GRIDS[key].name}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-muted-foreground">{GRIDS[value].about}</p>
    </div>
  );
}

/** Which posts of the thread are in the issue. The first one always is. */
function Posts({ posts, out, onChange }: { posts: NonNullable<Desk["issue"]>["posts"]; out: string[]; onChange: (out: string[]) => void }) {
  const [open, setOpen] = useState(out.length > 0);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="rounded-md border border-input">
      <summary className="cursor-pointer px-4 py-3 font-bold">Leave posts out{out.length > 0 && ` (${out.length})`}</summary>
      <p className="px-4 pb-2 text-muted-foreground">For a word between writers that is not part of the story. The post stays in the thread.</p>
      <ul className="max-h-80 divide-y divide-border overflow-y-auto overscroll-contain border-t border-input">
        {posts.map((p) => (
          <li key={p.id}>
            <label className={cn("flex gap-3 px-4 py-2.5", p.opening ? "opacity-60" : "cursor-pointer hover:bg-accent")}>
              <input type="checkbox" checked={!out.includes(p.id)} disabled={p.opening} onChange={(e) => onChange(e.target.checked ? out.filter((id) => id !== p.id) : [...out, p.id])} className="mt-1 size-4.5 shrink-0 accent-(--gold)" />
              <span className="min-w-0">
                <strong className="block">{p.by}</strong>
                <span className="line-clamp-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{p.words}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}

const Waits = ({ status, comment }: { status: string; comment?: string | null }) =>
  status === "APPROVED" ? null : <span className={cn("block text-sm font-semibold", status === "DENIED" ? "text-destructive" : "text-gold-ink")}>{status === "DENIED" ? `Sent back${comment ? `: ${comment}` : ""}` : "A moderator looks at it first."}</span>;

type Ad = Desk["ads"][number];
function OwnAds({ runId, ads }: { runId: string; ads: Ad[] }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const blank = { id: null as string | null, headline: "", body: "", placement: "MID" as Ad["placement"], picture: null as PictureView | null };
  const [draft, setDraft] = useState<typeof blank | null>(null);
  return (
    <div className="space-y-3">
      <h3 className="text-xl">Ads you write</h3>
      {ads.length > 0 && (
        <ul className="divide-y divide-border rounded-md border border-input">
          {ads.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <strong className="block [overflow-wrap:anywhere]">{a.headline}</strong>
                <span className="text-sm text-muted-foreground">{AD_PLACES[a.placement]}</span>
                <Waits status={a.moderationStatus} comment={a.modComment} />
              </span>
              <Button type="button" variant="outline" size="sm" onClick={() => setDraft({ id: a.id, headline: a.headline, body: a.body ?? "", placement: a.placement, picture: a.picture })}>
                Change
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={pending}
                aria-label={`Take out ${a.headline}`}
                onClick={() =>
                  void run(async () => {
                    await api(`/api/comics/house-ads/${a.id}`, { method: "DELETE" });
                    router.refresh();
                  })
                }
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {draft ? (
        <form
          className="space-y-4 rounded-md border border-input p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const { id, picture, ...rest } = draft;
              const json = { ...rest, pictureId: picture?.id ?? null };
              const { moderationStatus } = await api<{ moderationStatus: string }>(id ? `/api/comics/house-ads/${id}` : `/api/comics/runs/${runId}/house-ads`, { method: id ? "PATCH" : "POST", json });
              toast.success(moderationStatus === "APPROVED" ? "The ad is in the comic." : "A moderator reads it first. Then it goes into the comic.");
              setDraft(null);
              router.refresh();
            });
          }}
        >
          <Field id="ad-headline" label="Headline" error={fields.headline}>
            <Input id="ad-headline" value={draft.headline} maxLength={80} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} />
          </Field>
          <Field id="ad-body" label="Text (optional)" error={fields.body}>
            <Textarea id="ad-body" rows={3} value={draft.body} maxLength={400} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          </Field>
          <PictureField use="AD" label="Picture (optional)" value={draft.picture} onChange={(picture) => setDraft({ ...draft, picture })} />
          <Pills label="Where?" options={AD_PLACES} value={draft.placement} onChange={(placement) => setDraft({ ...draft, placement })} />
          <FormError>{Object.keys(fields).length === 0 && error}</FormError>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {draft.id ? "Change the ad" : "Add the ad"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
              Never mind
            </Button>
          </div>
        </form>
      ) : ads.length < COMICS.ads ? (
        <Button type="button" variant="outline" onClick={() => setDraft(blank)}>
          Write an ad
        </Button>
      ) : (
        <p className="text-muted-foreground">That is as many as a comic has room for.</p>
      )}
      {!draft && <FormError>{error}</FormError>}
    </div>
  );
}

type Pin = NonNullable<Desk["issue"]>["pinUps"][number];
function PinUps({ issue }: { issue: NonNullable<Desk["issue"]> }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const blank = { id: null as string | null, caption: "", artistCredit: "", pinUpType: "SOLO" as Pin["pinUpType"], picture: null as PictureView | null };
  const [draft, setDraft] = useState<typeof blank | null>(null);
  return (
    <div className="space-y-3">
      <h3 className="text-xl">In #{issue.number}</h3>
      {issue.pinUps.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {issue.pinUps.map((p) => (
            <li key={p.id} className="min-w-0">
              <button type="button" onClick={() => setDraft({ id: p.id, caption: p.caption ?? "", artistCredit: p.artistCredit ?? "", pinUpType: p.pinUpType, picture: p.picture })} className="block w-full rounded-sm text-left outline-none focus-visible:ring-4 focus-visible:ring-ring">
                <span className="relative block aspect-[2/3] overflow-hidden rounded-sm bg-accent">
                  <Image src={p.picture.src} alt={p.picture.alt} fill sizes="160px" className="object-cover" placeholder="blur" blurDataURL={p.picture.blur} />
                </span>
                <span className="mt-1 block text-sm font-bold [overflow-wrap:anywhere]">{p.caption || PIN_KINDS[p.pinUpType]}</span>
              </button>
              <Waits status={p.picture.status} comment={p.picture.comment} />
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                disabled={pending}
                onClick={() =>
                  void run(async () => {
                    await api(`/api/comics/pin-ups/${p.id}`, { method: "DELETE" });
                    router.refresh();
                  })
                }
              >
                Take it down
              </Button>
            </li>
          ))}
        </ul>
      )}
      {draft ? (
        <form
          className="space-y-4 rounded-md border border-input p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const { id, picture, ...rest } = draft;
              await api(id ? `/api/comics/pin-ups/${id}` : `/api/comics/issues/${issue.id}/pin-ups`, { method: id ? "PATCH" : "POST", json: { ...rest, pictureId: picture?.id } });
              toast.success("The pin-up is in the issue.");
              setDraft(null);
              router.refresh();
            });
          }}
        >
          <PictureField use="PIN_UP" label="Picture" hint="At least 650 pixels each way." value={draft.picture} onChange={(picture) => setDraft({ ...draft, picture })} />
          <Pills label="Who is on it?" options={PIN_KINDS} value={draft.pinUpType} onChange={(pinUpType) => setDraft({ ...draft, pinUpType })} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="pin-caption" label="Caption (optional)" error={fields.caption}>
              <Input id="pin-caption" value={draft.caption} maxLength={200} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} />
            </Field>
            <Field id="pin-credit" label="Drawn by (optional)" error={fields.artistCredit}>
              <Input id="pin-credit" value={draft.artistCredit} maxLength={80} onChange={(e) => setDraft({ ...draft, artistCredit: e.target.value })} />
            </Field>
          </div>
          <FormError>{fields.pictureId ?? (Object.keys(fields).length === 0 && error)}</FormError>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {draft.id ? "Change the pin-up" : "Hang it up"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
              Never mind
            </Button>
          </div>
        </form>
      ) : issue.pinUps.length < COMICS.pinUps ? (
        <Button type="button" variant="outline" onClick={() => setDraft(blank)}>
          Add a pin-up
        </Button>
      ) : (
        <p className="text-muted-foreground">That is as many as an issue has room for.</p>
      )}
      {!draft && <FormError>{error}</FormError>}
    </div>
  );
}
