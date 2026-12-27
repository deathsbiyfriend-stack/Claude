"use client";
import { Check, Dices, Plus, Star, Swords, Undo2, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { PERK_ENDED, tierName } from "@/lib/boosters/perks";
import { itemName, keysOf, pieceOf, type Part, type Piece } from "@/lib/cards/catalog";
import type { StudioData } from "@/lib/cards/cards";
import { fromCode, toCode } from "@/lib/cards/code";
import { ALIGNS, cardVars, COLORS, CORNERS, CRESTS, DEFAULT_DESIGN, EDGES, EFFECTS, FILLS, FILTERS, isLegible, lapsedOn, LAYOUTS, legibility, LETTERINGS, LIMITS, LINES, madeLegible, NAMES, notYours, startingDesign, STATS, STRENGTHS, withoutBorrowed, type ColorKey, type Design } from "@/lib/cards/design";
import { FRAMES } from "@/lib/cards/frames";
import { paletteFrom, shuffled, shuffledPost } from "@/lib/cards/mix";
import { PALETTES, STARTERS } from "@/lib/cards/palettes";
import { fontsNotYours } from "@/lib/cards/post-look";
import { calledBy, type CardLive, type CardLookView, type CardUse } from "@/lib/cards/view";
import { api, useRequest } from "@/lib/client";
import { inOrder } from "@/lib/draft-sync";
import { fontItem } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import { Field, FormError } from "../../field";
import { useRanks } from "../../ranks-context";
import { BuyButton } from "../../shop/buy-button";
import { Button } from "../../ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../../ui/dialog";
import { Input } from "../../ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui/tabs";
import { Textarea } from "../../ui/textarea";
import { Card, Vitals, type CardVariant } from "../card";
import { HexField, PieceGrid, Pills, Section, Tile, Toggle } from "./parts";
import { CropRow, Focus, PictureShelf, ratioOf, SHAPE_NAMES, sourceOf } from "./pictures";
import { PostSample, PostStudio } from "./post-studio";
import { TabRow } from "./tab-row";

/** A look being worked on. `saved` is how the server has it, or null while it has never been saved. */
type Draft = { key: string; id: string | null; name: string; use: CardUse; design: Design; saved: string | null };
const USES = { MAIN: "Everywhere", FIGHT: "In fights", NONE: "Only when I pick it" } as const;
const VIEWS: Record<CardVariant, string> = { full: "First post", mini: "Later posts", strip: "Phones", fight: "Fights" };
/** The two things a look is made of. */
const SIDES = { card: "The card", posts: "Their posts" } as const;
const TABS = ["Start", "Colours", "Picture", "Frame", "Effects", "Lettering", "Details", "This look"] as const;
const stamp = (d: Pick<Draft, "name" | "use" | "design">) => inOrder([d.name, d.use, d.design]);
const toDraft = (l: CardLookView): Draft => ({ key: l.id, id: l.id, name: l.name, use: l.use, design: l.design, saved: stamp(l) });

/** Makes a character's card. Nothing changes for anybody else until a look is saved. */
export function CardStudio({ data, coins, most, start = "card" }: { data: StudioData; coins: number; most: { looks: number; pictures: number }; start?: keyof typeof SIDES }) {
  const router = useRouter();
  const ranks = useRanks();
  const { run, pending, error, fields } = useRequest();
  const { view } = data;
  const [drafts, setDrafts] = useState<Draft[]>(() => (data.looks.length > 0 ? data.looks.map(toDraft) : [{ key: "first", id: null, name: "Main look", use: "MAIN", design: startingDesign(view.team?.color), saved: null }]));
  const [key, setKey] = useState(() => (drafts.find((d) => d.use === "MAIN") ?? drafts[0]).key);
  const [past, setPast] = useState<{ key: string; design: Design }[]>([]);
  const [pictures, setPictures] = useState(data.pictures);
  const [bought, setBought] = useState<string[]>([]);
  const [size, setSize] = useState<CardVariant>("full");
  const [demo, setDemo] = useState(false);
  const [side, setSide] = useState(start);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Start");
  const demoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef<{ what?: string; at: number }>({ at: 0 });

  const draft = drafts.find((d) => d.key === key) ?? drafts[0];
  const { design } = draft;
  const owned = useMemo(() => new Set([...data.owned, ...bought]), [data.owned, bought]);
  const prices = useMemo(() => Object.fromEntries(data.stock.filter((s) => s.available).map((s) => [s.sku, s.cost])), [data.stock]);
  const missing = notYours(design, owned, view.rank.order);
  const before = data.looks.find((l) => l.id === draft.id)?.design ?? DEFAULT_DESIGN;
  const ended = new Set(lapsedOn(design, before, owned).map((p) => p.sku));
  const fonts = fontsNotYours(design.post, owned);
  const unsaved = drafts.some((d) => stamp(d) !== d.saved && !(d.saved === null && drafts.length === 1 && past.length === 0));

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
  useEffect(() => () => clearTimeout(demoTimer.current), []);

  const edit = (change: Partial<Draft>) => setDrafts((all) => all.map((d) => (d.key === draft.key ? { ...d, ...change } : d)));
  const redesign = (next: Design, what?: string) => {
    // Dragging and typing would fill the list with tiny steps, so quick changes to one thing count as one.
    const now = Date.now();
    const same = what !== undefined && last.current.what === what && now - last.current.at < 900;
    last.current = { what, at: now };
    if (!same) setPast((p) => [...p.slice(-39), { key: draft.key, design }]);
    edit({ design: next });
  };
  const set = (change: Partial<Design>) => redesign({ ...design, ...change }, Object.keys(change).join());
  const undo = () => {
    const step = past.findLast((p) => p.key === draft.key);
    if (!step) return;
    last.current = { at: 0 };
    setPast(past.toSpliced(past.lastIndexOf(step), 1));
    edit({ design: step.design });
  };
  const pick = (part: Part, piece: string) => {
    set({ [part]: piece } as Partial<Design>);
    if (part !== "hover") return;
    clearTimeout(demoTimer.current);
    setDemo(true);
    demoTimer.current = setTimeout(() => setDemo(false), 6000);
  };

  const takeOff = (part: Part) => pick(part, keysOf(part)[0]);

  /** What can be saved: everything, with the pieces that are only being tried on put back to how they were. */
  const wearable = (): Design => {
    const kept = withoutBorrowed(design, before, owned, view.rank.order);
    // A picture can be in two places, and deleted from one of them.
    const there = <T extends { picture: string | null }>(shot: T): T => (shot.picture && !pictures.some((p) => p.id === shot.picture && p.status !== "DENIED") ? { ...shot, picture: null } : shot);
    return { ...kept, portrait: there(kept.portrait), banner: there(kept.banner), post: { ...kept.post, picture: there(kept.post.picture) } };
  };
  const save = () =>
    run(async () => {
      const kept = wearable();
      const left = [...missing.map(itemName), ...fonts.map(fontItem)];
      const path = `/api/characters/${view.id}/looks${draft.id ? `/${draft.id}` : ""}`;
      const saved = await api<CardLookView>(path, { method: draft.id ? "PUT" : "POST", json: { name: draft.name, use: draft.use, design: kept } });
      // Pieces that are still being tried on stay on in here, so nothing jumps away under somebody's hands.
      setDrafts((all) => all.map((d) => (d.key === draft.key ? { ...d, id: saved.id, name: saved.name, use: saved.use, saved: stamp(saved) } : saved.use && d.use === saved.use ? { ...d, use: null, saved: d.saved && stamp({ ...d, use: null }) } : d)));
      toast.success(`${saved.name} is saved`, {
        description: left.length > 0 ? `Without the ${left.join(" and the ")}, which you do not have.` : saved.use === "MAIN" ? "It shows on every post right away." : saved.use === "FIGHT" ? "It shows whenever they are in a fight." : "Pick it for a thread when you write a reply.",
        action: { label: "See it", onClick: () => router.push(`/characters/${view.id}`) },
      });
      router.refresh();
    });
  const add = (from: Design, name: string) => {
    const fresh = { key: crypto.randomUUID(), id: null, name: `${name} ${drafts.length + 1}`.slice(0, LIMITS.name), use: null, design: from, saved: null };
    setDrafts([...drafts, fresh]);
    setKey(fresh.key);
    setTab("Start");
  };
  const drop = () =>
    run(async () => {
      if (draft.id) await api(`/api/characters/${view.id}/looks/${draft.id}`, { method: "DELETE" });
      const rest = drafts.filter((d) => d.key !== draft.key);
      const next = rest.length > 0 ? rest : [{ key: crypto.randomUUID(), id: null, name: "Main look", use: "MAIN" as const, design: startingDesign(view.team?.color), saved: null }];
      setDrafts(next);
      setKey(next[0].key);
      toast.success(`${draft.name} is gone`);
      router.refresh();
    });

  const shown = { ...view, design, pictures: pictures.filter((p) => p.status !== "DENIED") };
  const source = sourceOf(view, pictures, design.portrait);
  const banner = pictures.find((p) => p.id === design.banner.picture) ?? null;
  const card = (variant: CardVariant, className?: string) => (
    <Card view={shown} variant={variant} demo={demo} live={variant === "fight" ? SPARRING : null} className={className}>
      {variant === "fight" && <Vitals live={SPARRING} />}
    </Card>
  );

  const tools = <Tools onUndo={undo} canUndo={past.some((p) => p.key === draft.key)} onShuffle={() => redesign(side === "posts" ? { ...design, post: shuffledPost(design.post, owned, view.rank.order) } : shuffled(design, owned, view.rank.order))} />;
  const termsOf = (p: Piece) => (p.booster ? (ended.has(p.sku) ? PERK_ENDED : `Lent to a Booster ${tierName(p.booster)} for as long as they boost our Discord server.`) : p.trophy ? "A trophy. Staff give these out." : p.rank !== undefined ? `Comes by itself at ${ranks.find((r) => r.order === p.rank)?.rankName ?? `rank ${p.rank}`}.` : undefined);

  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-label="Preview" className="sticky top-14 z-20 self-start border-b bg-background max-lg:-mx-4 max-lg:px-4 max-lg:py-3 lg:top-24 lg:order-2 lg:border-0" data-testid="card-preview">
        {side === "posts" && (
          <>
            <div className="max-lg:hidden" data-testid="post-preview">
              <PostSample view={shown} design={design} />
            </div>
            <div className="space-y-2.5 lg:hidden">
              <PostSample view={shown} design={design} short />
              <div className="flex flex-wrap gap-2">
                <Dialog>
                  <DialogTrigger asChild>
                    <Button type="button" variant="outline" size="sm">
                      Whole post
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[92dvh] overflow-y-auto">
                    <DialogTitle className="text-2xl">A post by {calledBy(view)}</DialogTitle>
                    <PostSample view={shown} design={design} />
                  </DialogContent>
                </Dialog>
                {tools}
              </div>
            </div>
          </>
        )}
        <div className={cn("mb-4 max-lg:hidden", side === "posts" && "hidden")}>
          <Pills label="See it in" options={VIEWS} value={size} onChange={setSize} hidden tight />
        </div>
        <div className={cn("max-lg:hidden", side === "posts" && "hidden")}>
          <div className={cn("mx-auto", { full: "w-72", mini: "w-40", strip: "w-full", fight: "w-full" }[size])}>{card(size)}</div>
        </div>
        <div className={cn("flex items-start gap-4 lg:hidden", side === "posts" && "hidden")}>
          <div className="w-29 shrink-0">{card("mini")}</div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">{draft.name}</p>
            <Dialog>
              <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  See every size
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[92dvh] overflow-y-auto">
                <DialogTitle className="text-2xl">Every size</DialogTitle>
                {(Object.keys(VIEWS) as CardVariant[]).map((v) => (
                  <div key={v}>
                    <p className="mb-1.5 font-bold">{VIEWS[v]}</p>
                    <div className={cn({ full: "w-64", mini: "w-36", strip: "w-full", fight: "w-full" }[v])}>{card(v)}</div>
                  </div>
                ))}
              </DialogContent>
            </Dialog>
            {tools}
          </div>
        </div>
        <div className="mt-4 max-lg:hidden">{tools}</div>
        {missing.length + fonts.length > 0 && (
          <ul className="mt-3 space-y-2" data-testid="trying-on">
            {missing.map((p) => (
              <TryingOn key={p.sku} name={itemName(p)} terms={termsOf(p)} item={p.trophy ? undefined : data.stock.find((s) => s.sku === p.sku && s.available)} coins={coins} onBought={() => setBought((b) => [...b, p.sku])} over={ended.has(p.sku) ? p.part : undefined} onTakeOff={takeOff} />
            ))}
            {fonts.map((f) => (
              <TryingOn key={f.sku} name={fontItem(f)} item={data.stock.find((s) => s.sku === f.sku && s.available)} coins={coins} onBought={() => setBought((b) => [...b, f.sku])} />
            ))}
          </ul>
        )}
      </section>

      <form
        className="min-w-0"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="mb-4 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={`${calledBy(view)}’s looks`}>
          {drafts.map((d) => (
            <button key={d.key} type="button" role="radio" aria-checked={d.key === draft.key} onClick={() => setKey(d.key)} className="flex min-h-10 max-w-52 items-center gap-1.5 rounded-md border-2 border-input bg-card px-3 font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent">
              {d.use === "MAIN" ? <Star className="size-4 shrink-0" aria-label="Main look:" /> : d.use === "FIGHT" ? <Swords className="size-4 shrink-0" aria-label="For fights:" /> : null}
              <span className="truncate">{d.name}</span>
              {stamp(d) !== d.saved && <span className="size-2 shrink-0 rounded-full bg-gold" role="img" aria-label="not saved" />}
            </button>
          ))}
          {drafts.length < most.looks && (
            <Button type="button" variant="ghost" onClick={() => add(design, "Look")}>
              <Plus /> Another look
            </Button>
          )}
        </div>

        <div className="mb-3">
          <Pills label="What to design" options={SIDES} value={side} onChange={setSide} hidden />
        </div>

        {side === "posts" && (
          <PostStudio view={shown} design={design} owned={owned} prices={prices} pictures={pictures} most={most.pictures} onPictures={setPictures} set={(change) => redesign({ ...design, post: { ...design.post, ...change } }, `post ${Object.keys(change).join()}`)} />
        )}
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className={cn(side === "posts" && "hidden")}>
          <TabRow>
            <TabsList variant="line" className="justify-start">
              {TABS.map((t) => (
                <TabsTrigger key={t} value={t} className="flex-none">
                  {t}
                </TabsTrigger>
              ))}
            </TabsList>
          </TabRow>

          <TabsContent value="Start" className="space-y-8 pt-4">
            <Section title="Start from something" about="Pick one and change whatever you like. All of these are free.">
              <div role="radiogroup" aria-label="Starting looks" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {STARTERS.map((s) => (
                  <Tile key={s.name} checked={Object.entries(s.design).every(([k, v]) => design[k as keyof Design] === v)} onSelect={() => redesign({ ...design, aura: "none", texture: "none", ...s.design })} label={s.name}>
                    <Card view={shown} design={{ ...design, aura: "none", texture: "none", hover: "none", ...s.design, title: "" }} variant="mini" px={130} />
                  </Tile>
                ))}
              </div>
            </Section>
            <Section title="Layout">
              <Pills label="Layout" options={LAYOUTS} value={design.layout} onChange={(layout) => set({ layout })} hidden />
            </Section>
          </TabsContent>

          <TabsContent value="Colours" className="space-y-8 pt-4">
            <Section title="Colour sets" about="Six colours that go together. Change any of them below." action={source && <MatchPicture src={source.src} onMatch={(colors) => set(colors)} />}>
              <div role="radiogroup" aria-label="Colour sets" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {PALETTES.map(({ name, ...colors }) => (
                  <button
                    key={name}
                    type="button"
                    role="radio"
                    aria-checked={(Object.keys(colors) as ColorKey[]).every((c) => design[c] === colors[c])}
                    onClick={() => set(colors)}
                    className="flex min-h-12 items-center gap-2 rounded-md border-2 border-input px-2.5 py-1.5 text-start leading-tight font-bold outline-none hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold"
                    style={{ background: `linear-gradient(100deg, ${colors.paper}, ${colors.paper2})`, color: colors.ink }}
                  >
                    <span className="flex shrink-0 -space-x-1.5" aria-hidden>
                      {[colors.accent, colors.accent2, colors.glow].map((c, i) => (
                        <span key={i} className="size-4.5 rounded-full ring-1 ring-black/40" style={{ background: c }} />
                      ))}
                    </span>
                    {name}
                  </button>
                ))}
              </div>
            </Section>
            <Section title="Your own" about="Type or paste any colour code, or press the box to pick one.">
              {!isLegible(design) && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-gold bg-gold/12 px-4 py-3" role="status" data-testid="contrast">
                  <p className="min-w-0 flex-1 basis-56">
                    <strong>The text is hard to read.</strong> It stands out {legibility(design).toFixed(1)} to 1 from the background, and 4.5 is comfortable. You can still save it.
                  </p>
                  <Button type="button" onClick={() => redesign(madeLegible(design))}>
                    <Wand2 /> Fix it
                  </Button>
                </div>
              )}
              <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {(Object.entries(COLORS) as [ColorKey, (typeof COLORS)[ColorKey]][]).map(([c, about]) => (
                  <HexField key={`${draft.key}-${c}`} id={`color-${c}`} label={about.name} hint={about.does} value={design[c]} onChange={(hex) => set({ [c]: hex })} />
                ))}
              </div>
            </Section>
            <Section title="Background">
              <div className="space-y-5">
                <Pills label="How the two background colours meet" options={FILLS} value={design.fill} onChange={(fill) => set({ fill })} />
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="Picture" className="space-y-8 pt-4">
            <Section title="Portrait" about="It can be a different picture from the one on their sheet, and every look can have its own.">
              <PictureShelf characterId={view.id} pictures={pictures} most={most.pictures} chosen={design.portrait.picture} none={{ label: view.portraitUrl ? "Portrait from their sheet" : "No picture", src: view.portraitUrl }} onChoose={(picture) => set({ portrait: { ...DEFAULT_DESIGN.portrait, picture } })} onChange={setPictures} />
            </Section>
            {source && (
              <Section title="What shows" about="Press or drag to the part that matters most. It stays in view in every frame.">
                <div className="space-y-5">
                  <Focus source={source} ratio={ratioOf(design)} shot={design.portrait} onChange={(portrait) => set({ portrait })} />
                  <CropRow view={shown} design={design} />
                </div>
              </Section>
            )}
            <Section title="Shape and treatment">
              <div className="space-y-5">
                {FRAMES[design.frame].tall ? <p className="text-muted-foreground">The {pieceOf("frame", design.frame)?.name} frame has a shape of its own. Square, Rounded and most others let you choose.</p> : <Pills label="Shape" options={SHAPE_NAMES} value={design.shape} onChange={(shape) => set({ shape })} />}
                <Pills label="Treatment" options={FILTERS} value={design.filter} onChange={(filter) => set({ filter })} />
              </div>
            </Section>
            <Section title="Banner" about="A second picture across the top of the card. The Banner layout puts it to best use.">
              <div className="space-y-5">
                <PictureShelf characterId={view.id} pictures={pictures} most={most.pictures} chosen={design.banner.picture} none={{ label: "No banner", src: null }} onChoose={(picture) => set({ banner: { ...DEFAULT_DESIGN.banner, y: 0.5, picture } })} onChange={setPictures} />
                {banner && <Focus source={banner} ratio={2.6} shot={design.banner} onChange={(b) => set({ banner: b })} />}
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="Frame" className="space-y-8 pt-4">
            <Section title="Frame" about={`Try on anything. Higher ranks bring some of these by themselves, and boosting our Discord server lends a few. You have ${coins} coins${data.tier > 0 ? ", and as a booster you pay half" : ""}.`}>
              <PieceGrid part="frame" view={shown} design={design} owned={owned} prices={prices} topTier={data.topTier} onPick={(piece) => pick("frame", piece)} />
            </Section>
            <Section title="Line">
              <Pills label="Line" options={LINES} value={design.line} onChange={(line) => set({ line })} hidden />
            </Section>
            <Section title="Card edge">
              <div className="space-y-5">
                <Pills label="Edge" options={EDGES} value={design.edge} onChange={(edge) => set({ edge })} />
                <Pills label="Corners" options={CORNERS} value={design.corners} onChange={(corners) => set({ corners })} />
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="Effects" className="space-y-8 pt-4">
            <Section title="Aura" about="Moves around the portrait all the time.">
              <div className="space-y-4">
                <PieceGrid part="aura" view={shown} design={design} owned={owned} prices={prices} topTier={data.topTier} onPick={(piece) => pick("aura", piece)} />
                {design.aura !== "none" && <Pills label="How strong" options={STRENGTHS} value={design.auraStrength} onChange={(auraStrength) => set({ auraStrength })} />}
              </div>
            </Section>
            <Section title="When somebody touches it" about="Plays when a pointer or a finger is on the card. Pick one and the preview shows it for a few seconds.">
              <PieceGrid part="hover" view={shown} design={design} owned={owned} prices={prices} topTier={data.topTier} onPick={(piece) => pick("hover", piece)} />
            </Section>
            <Section title="Texture" about="Sits in the background, in the main colour.">
              <div className="space-y-4">
                <PieceGrid part="texture" view={shown} design={design} owned={owned} prices={prices} topTier={data.topTier} onPick={(piece) => pick("texture", piece)} />
                {design.texture !== "none" && <Pills label="How strong" options={STRENGTHS} value={design.textureStrength} onChange={(textureStrength) => set({ textureStrength })} />}
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="Lettering" className="space-y-8 pt-4">
            <Section title="Lettering">
              <NameTiles label="Lettering" options={LETTERINGS} value={design.lettering} design={design} name={calledBy(view)} of="lettering" onPick={(lettering) => set({ lettering })} />
            </Section>
            <Section title="Name effect">
              <NameTiles label="Name effect" options={EFFECTS} value={design.effect} design={design} name={calledBy(view)} of="effect" onPick={(effect) => set({ effect })} />
            </Section>
            <Section title="Nameplate" about="What the name sits on.">
              <PieceGrid part="plate" view={shown} design={design} owned={owned} prices={prices} topTier={data.topTier} onPick={(piece) => pick("plate", piece)} />
            </Section>
            <div className="space-y-5">
              <Toggle id="caps" label="All capitals" checked={design.caps} onChange={(caps) => set({ caps })} />
              <Pills label="Line everything up" options={ALIGNS} value={design.align} onChange={(align) => set({ align })} />
            </div>
          </TabsContent>

          <TabsContent value="Details" className="space-y-8 pt-4">
            <Section title="Words">
              <div className="space-y-5">
                {view.alias && <Pills label="Which name" options={NAMES} value={design.names} onChange={(names) => set({ names })} />}
                <Field id="title" label="Title" hint={`${design.title.length} of ${LIMITS.title}. The last son of Krypton, keeper of the ring, that sort of thing.`} error={fields["design.title"]}>
                  <Input id="title" value={design.title} maxLength={LIMITS.title} onChange={(e) => set({ title: e.target.value })} aria-describedby="title-note" />
                </Field>
                <Field id="status" label="What they are up to" hint={`${design.status.length} of ${LIMITS.status}. Change it as often as your story does.`} error={fields["design.status"]}>
                  <Input id="status" value={design.status} maxLength={LIMITS.status} onChange={(e) => set({ status: e.target.value })} aria-describedby="status-note" />
                </Field>
                <Field id="quote" label="Quote" hint={`${design.quote.length} of ${LIMITS.quote}. No quotation marks needed.`} error={fields["design.quote"]}>
                  <Textarea id="quote" value={design.quote} rows={3} maxLength={LIMITS.quote} onChange={(e) => set({ quote: e.target.value })} aria-describedby="quote-note" />
                </Field>
                <Field id="song" label="Theme song" hint="A YouTube link, or a direct link to an audio file. People play it from the big version of the card." error={fields["design.song"]}>
                  <Input id="song" type="url" inputMode="url" value={design.song} onChange={(e) => set({ song: e.target.value })} aria-describedby="song-note" />
                </Field>
              </div>
            </Section>
            <Section title="What it shows">
              <div className="space-y-5">
                <Pills label="Attributes" options={STATS} value={design.stats} onChange={(stats) => set({ stats })} />
                <div>
                  <Pills label="The emblem they wear" options={CRESTS} value={design.crest} onChange={(crest) => set({ crest })} />
                  {!view.loadout.emblem && (
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      {calledBy(view)} is not wearing one. Emblems are in the{" "}
                      <Link href="/shop#wardrobe" className="inline-link">
                        shop
                      </Link>
                      .
                    </p>
                  )}
                </div>
                <div className="divide-y">
                  <Toggle id="show-rank" label="Rank and points" checked={design.showRank} onChange={(showRank) => set({ showRank })} />
                  <Toggle id="show-team" label="Team" checked={design.showTeam} onChange={(showTeam) => set({ showTeam })} />
                  {data.tier > 0 && <Toggle id="show-boost" label="Booster mark" hint="The gold sign that says you boost our Discord server." checked={design.showBoost} onChange={(showBoost) => set({ showBoost })} />}
                </div>
              </div>
            </Section>
          </TabsContent>

          <TabsContent value="This look" className="space-y-8 pt-4">
            <Section title="This look" about={`A character can have up to ${most.looks}. Use one for a disguise, a damaged suit or another era.`}>
              <div className="space-y-5">
                <Field id="look-name" label="Name" hint="Only you see this." error={fields.name}>
                  <Input id="look-name" value={draft.name} maxLength={LIMITS.name} onChange={(e) => edit({ name: e.target.value })} aria-describedby="look-name-note" />
                </Field>
                <div>
                  <Pills label="Where it shows" options={USES} value={draft.use ?? "NONE"} onChange={(use) => edit({ use: use === "NONE" ? null : use })} />
                  <p className="mt-1.5 text-sm text-muted-foreground">{draft.use === "FIGHT" ? "While they are in a fight, this takes over from the main look." : draft.use === "MAIN" ? "This is the one people see on posts and on the character’s page." : "You can switch to it for one thread at a time, from the reply box."}</p>
                </div>
                <Button type="button" variant="outline" className="text-destructive" disabled={pending || (drafts.length === 1 && !draft.id)} onClick={() => void drop()}>
                  Delete this look
                </Button>
              </div>
            </Section>
            <ShareCode design={design} onUse={(next) => redesign(next)} />
          </TabsContent>
        </Tabs>

        <div className="sticky bottom-0 z-10 mt-8 space-y-2.5 border-t bg-background py-3">
          <FormError>{error}</FormError>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" variant="gold" size="lg" disabled={pending || draft.name.trim() === ""}>
              {pending ? "Saving" : `Save ${drafts.length > 1 ? draft.name : "this card"}`}
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href={`/characters/${view.id}`}>Back to {calledBy(view)}</Link>
            </Button>
            {missing.length + fonts.length > ended.size && <p className="text-sm text-muted-foreground max-sm:hidden">Pieces you are only trying on are left out.</p>}
          </div>
        </div>
      </form>
    </div>
  );
}

const SPARRING: CardLive = { hp: 212, maxHp: 340, energy: 96, maxEnergy: 180, defending: false, statuses: [{ key: "burning", turns: 2 }] };

function Tools({ onUndo, canUndo, onShuffle }: { onUndo: () => void; canUndo: boolean; onShuffle: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={!canUndo} onClick={onUndo}>
        <Undo2 /> Undo
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={onShuffle}>
        <Dices /> Surprise me
      </Button>
    </div>
  );
}

function TryingOn({ name, terms, item, coins, onBought, over, onTakeOff }: { name: string; /** How else to get it, if it is not for sale. */ terms?: string; item?: { id: string; cost: number }; coins: number; onBought: () => void; /** A loan that has ended. It has to come off before they can save. */ over?: Part; onTakeOff?: (part: Part) => void }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2">
      <p className="min-w-0 leading-tight">
        <strong>{name}</strong>
        <span className="block text-sm text-muted-foreground">{terms ?? (item ? "You are trying this on." : "Not for sale right now.")}</span>
      </p>
      {item && <BuyButton item={{ id: item.id, name, cost: item.cost }} coins={coins} onBought={onBought} />}
      {over && (
        <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => onTakeOff?.(over)}>
          Take it off
        </Button>
      )}
    </li>
  );
}

/** Their own name in each lettering or effect, as large as the tile allows. */
function NameTiles<T extends string>({ label, options, value, design, name, of, onPick }: { label: string; options: Record<T, string>; value: T; design: Design; name: string; of: "lettering" | "effect"; onPick: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {(Object.entries(options) as [T, string][]).map(([key, text]) => {
        const [lettering, effect] = of === "lettering" ? [key, "plain"] : [design.lettering, key];
        return (
          <Tile key={key} checked={key === value} onSelect={() => onPick(key)} label={text}>
            <span className="hc-sample" data-part="plate" style={cardVars(design)}>
              <span className="hc-name block max-w-full px-1 text-center" data-lettering={lettering} data-caps={design.caps || undefined} style={{ fontSize: `${Math.min(1.8, 13 / Math.max(...name.split(" ").map((w) => w.length), 5))}em` }}>
                <span className={cn(effect !== "plain" && `name-${effect}`)}>{name}</span>
              </span>
            </span>
          </Tile>
        );
      })}
    </div>
  );
}

/** Looks at a small copy of their picture and takes the colours from it. */
function MatchPicture({ src, onMatch }: { src: string; onMatch: (colors: Record<ColorKey, string>) => void }) {
  const { run, pending } = useRequest();
  const match = () =>
    run(async () => {
      const image = new window.Image();
      image.src = `/_next/image?url=${encodeURIComponent(src)}&w=128&q=75`;
      await image.decode();
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [48, 64];
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(image, 0, 0, 48, 64);
      onMatch(paletteFrom(context.getImageData(0, 0, 48, 64).data));
    });
  return (
    <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void match()}>
      <Wand2 /> Match the picture
    </Button>
  );
}

function ShareCode({ design, onUse }: { design: Design; onUse: (design: Design) => void }) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const wrong = text.trim() !== "" && fromCode(text, design) === null;
  const code = toCode(design);
  return (
    <Section title="Share the style" about="A code with the colours, pieces and lettering of this look, and of the posts that go with it. Pictures and words stay with you.">
      <div className="space-y-4">
        <Row>
          <Input readOnly aria-label="Code for this look" value={code} onFocus={(e) => e.target.select()} className="num" />
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              navigator.clipboard.writeText(code).then(
                () => (setCopied(true), setTimeout(() => setCopied(false), 1500)),
                () => toast.error("Your browser blocked copying. Select the code and copy it yourself."),
              )
            }
          >
            {copied ? <Check /> : null} {copied ? "Copied" : "Copy"}
          </Button>
        </Row>
        <Row>
          <Input aria-label="Paste a code" placeholder="Paste somebody’s code" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={wrong} className="num" />
          <Button
            type="button"
            variant="outline"
            disabled={wrong || text.trim() === ""}
            onClick={() => {
              const next = fromCode(text, design);
              if (!next) return;
              onUse(next);
              setText("");
              toast.success("Look applied", { description: "Anything in it that you do not own is only being tried on." });
            }}
          >
            Use it
          </Button>
        </Row>
        {wrong && <p className="text-sm font-semibold text-destructive">That is not a look code. They start with “hyper:”.</p>}
      </div>
    </Section>
  );
}
const Row = ({ children }: { children: ReactNode }) => <div className="flex gap-2">{children}</div>;
