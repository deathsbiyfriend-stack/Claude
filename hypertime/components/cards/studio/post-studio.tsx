"use client";
import { Check, CopyCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { DEFAULT_DESIGN, STRENGTHS, type Design } from "@/lib/cards/design";
import { CORNERS, FILLS } from "@/lib/cards/fields";
import { PALETTES } from "@/lib/cards/palettes";
import { DEFAULT_POST, MODES, PLACES, POST_COLORS, POST_SIDES, POST_SIZES, RING_WIDTHS, RINGS, SPACINGS, VEILS, type PostColorKey, type PostLook } from "@/lib/cards/post-look";
import { POST_STARTERS } from "@/lib/cards/post-starters";
import { paintOf, readable, startsLeft } from "@/lib/cards/post-style";
import { calledBy, type CardPicture, type CardView } from "@/lib/cards/view";
import { FONTS, type FontKey } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import { Coin } from "../../coins";
import { FontName } from "../../forum/writing-menus";
import { Story } from "../../story";
import { Button } from "../../ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui/tabs";
import { Card } from "../card";
import { PostBox } from "../post-box";
import { HexField, PieceGrid, Pills, Section, Tile, Toggle } from "./parts";
import { Focus, PictureShelf } from "./pictures";
import { TabRow } from "./tab-row";

const TABS = ["Look", "Colours", "Background", "Ring", "Words"] as const;
const same = (post: PostLook, some: Partial<PostLook>) => Object.entries(some).every(([key, value]) => typeof value === "object" || post[key as keyof PostLook] === value);
/** The card's own colours and ring, to go on from by hand. */
const fromCard = (d: Design): PostLook => ({ ...d.post, ...paintOf({ ...d, post: { ...DEFAULT_POST, mode: "card" } }), picture: d.post.picture, place: d.post.place, veil: d.post.veil, mode: "own" });

/** Everything about the box around what a character says. `set` takes only what changes. */
export function PostStudio({ view, design, owned, prices, pictures, most, onPictures, set }: { view: CardView; design: Design; owned: ReadonlySet<string>; prices: Record<string, number>; pictures: CardPicture[]; most: number; onPictures: (pictures: CardPicture[]) => void; set: (change: Partial<PostLook>) => void }) {
  const { post } = design;
  const [tab, setTab] = useState<(typeof TABS)[number]>("Look");
  const own = post.mode === "own";
  const tabs = own ? TABS : (["Look", "Words"] as const);
  const open = (tabs as readonly string[]).includes(tab) ? tab : "Look";
  const paint = paintOf(design);
  const picture = pictures.find((p) => p.id === post.picture.picture) ?? null;
  const inMode = (mode: PostLook["mode"]): Design => ({ ...design, post: mode === "own" && !own && same(post, colorsOnly(DEFAULT_POST)) ? fromCard(design) : { ...post, mode } });
  const small = (change: Partial<PostLook>, words: ReactNode = <SmallWords />) => (
    <PostBox view={view} design={{ ...design, post: { ...post, ...change } }} className="pointer-events-none px-3.5 py-3">
      {words}
    </PostBox>
  );

  return (
    <Tabs value={open} onValueChange={(v) => setTab(v as typeof tab)}>
      <TabRow>
        <TabsList variant="line" className="justify-start">
          {tabs.map((t) => (
            <TabsTrigger key={t} value={t} className="flex-none">
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
      </TabRow>

      <TabsContent value="Look" className="space-y-8 pt-4">
        <Section title="The box around their posts" about={`Goes round everything ${calledBy(view)} says, and the box you write it in.`}>
          <div role="radiogroup" aria-label="The box around their posts" className="grid grid-cols-1 gap-2 xs:grid-cols-3">
            {(Object.entries(MODES) as [PostLook["mode"], string][]).map(([mode, name]) => (
              <Tile key={mode} checked={post.mode === mode} onSelect={() => set(inMode(mode).post)} label={name}>
                <PostBox view={view} design={inMode(mode)} className="pointer-events-none px-3.5 py-3">
                  <SmallWords />
                </PostBox>
              </Tile>
            ))}
          </div>
          {post.mode === "card" && <p className="mt-2 text-muted-foreground">Colours, texture, corners and edge come from the card, and change whenever the card does. A card without an edge gives a box without a ring.</p>}
        </Section>
        <Section title="Start from something" about="Pick one and change whatever you like. All of these are free.">
          <div role="radiogroup" aria-label="Starting looks for posts" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {POST_STARTERS.map((s) => (
              <Tile key={s.name} checked={own && same(post, s.post)} onSelect={() => set({ ...s.post, mode: "own", picture: post.picture })} label={s.name}>
                {small({ mode: "own", ...s.post })}
              </Tile>
            ))}
          </div>
        </Section>
      </TabsContent>

      <TabsContent value="Colours" className="space-y-8 pt-4">
        <Section
          title="Colour sets"
          about="Six colours that go together. Change any of them below."
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => set(fromCard(design))}>
              <CopyCheck /> Copy the card
            </Button>
          }
        >
          <div role="radiogroup" aria-label="Colour sets" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {PALETTES.map(({ name, ...colors }) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={same(post, colors)}
                onClick={() => set(colors)}
                className="flex min-h-12 items-center gap-2 rounded-md border-2 border-input px-2.5 py-1.5 text-start leading-tight font-bold outline-none hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold"
                style={{ background: `linear-gradient(100deg, ${colors.paper}, ${colors.paper2})`, color: colors.ink }}
              >
                <span className="size-4.5 shrink-0 rounded-full ring-1 ring-black/40" style={{ background: colors.accent }} aria-hidden />
                {name}
              </button>
            ))}
          </div>
        </Section>
        <Section title="Your own" about="Type or paste any colour code, or press the box to pick one.">
          {paint && readable(paint).moved && (
            <p className="mb-4 rounded-md border border-gold bg-gold/12 px-4 py-3" role="status" data-testid="moved">
              <strong>These are hard to read together,</strong> so posts use the closest colours that people can read. The preview shows what they will see.
            </p>
          )}
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {(Object.entries(POST_COLORS) as [PostColorKey, (typeof POST_COLORS)[PostColorKey]][]).map(([c, about]) => (
              <HexField key={c} id={`post-${c}`} label={about.name} hint={about.does} value={post[c]} onChange={(hex) => set({ [c]: hex })} />
            ))}
          </div>
        </Section>
      </TabsContent>

      <TabsContent value="Background" className="space-y-8 pt-4">
        <Section title="Colour">
          <Pills label="How the two background colours meet" options={FILLS} value={post.fill} onChange={(fill) => set({ fill })} />
        </Section>
        <Section title="Texture" about="Fainter than on a card, so that it never gets in the way of the words.">
          <div className="space-y-4">
            <PieceGrid part="texture" view={view} design={{ ...design, ...colorsOnly(post), texture: post.texture }} owned={owned} prices={prices} onPick={(texture) => set({ texture: texture as PostLook["texture"] })} />
            {post.texture !== "none" && <Pills label="How strong" options={STRENGTHS} value={post.textureStrength} onChange={(textureStrength) => set({ textureStrength })} />}
          </div>
        </Section>
        <Section title="Picture" about="Shows faintly through the background. The same pictures as on the card, and a moderator looks at new ones first.">
          <div className="space-y-5">
            <PictureShelf characterId={view.id} pictures={pictures} most={most} chosen={post.picture.picture} none={{ label: "No picture", src: null }} onChoose={(id) => set({ picture: { ...DEFAULT_DESIGN.banner, y: 0.4, picture: id } })} onChange={onPictures} />
            {picture && (
              <>
                <Focus source={picture} ratio={post.place === "top" ? 2.4 : 1.3} shot={post.picture} onChange={(shot) => set({ picture: shot })} />
                <Pills label="Where" options={PLACES} value={post.place} onChange={(place) => set({ place })} />
                <Pills label="How much colour lies over it" options={VEILS} value={post.veil} onChange={(veil) => set({ veil })} />
              </>
            )}
          </div>
        </Section>
      </TabsContent>

      <TabsContent value="Ring" className="space-y-8 pt-4">
        <Section title="Ring" about="In the main colour. Two colours also uses the second one, and Glowing has a colour of its own.">
          <div role="radiogroup" aria-label="Ring" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(Object.entries(RINGS) as [PostLook["ring"], string][]).map(([ring, name]) => (
              <Tile key={ring} checked={post.ring === ring} onSelect={() => set({ ring })} label={name}>
                {small({ ring })}
              </Tile>
            ))}
          </div>
        </Section>
        <div className="space-y-5">
          {post.ring !== "none" && <Pills label="How thick" options={RING_WIDTHS} value={post.ringWidth} onChange={(ringWidth) => set({ ringWidth })} />}
          <Pills label="Corners" options={CORNERS} value={post.corners} onChange={(corners) => set({ corners })} />
        </div>
      </TabsContent>

      <TabsContent value="Words" className="space-y-8 pt-4">
        <Section title="Font" about="For everything they say. You can still use another one for a few words, while you write.">
          <FontGrid label="Font" value={post.font} owned={owned} prices={prices} onPick={(font) => set({ font })} />
        </Section>
        <div className="space-y-5">
          <Pills label="Size" options={POST_SIZES} value={post.size} onChange={(size) => set({ size })} />
          <Pills label="Space between lines" options={SPACINGS} value={post.spacing} onChange={(spacing) => set({ spacing })} />
          <Pills label="Line the words up" options={POST_SIDES} value={post.side} onChange={(side) => set({ side })} />
          <Toggle id="drop-cap" label="Big first letter" hint={startsLeft(post) ? "Like the start of a chapter." : "Only for words that start on the left."} checked={post.dropCap} onChange={(dropCap) => set({ dropCap })} />
        </div>
        <Section title="Headings" about="Lines that you make a heading with the H button.">
          <div className="space-y-5">
            <FontGrid label="Font for headings" value={post.headFont} owned={owned} prices={prices} onPick={(headFont) => set({ headFont })} />
            <Toggle id="head-color" label="Headings in the main colour" checked={post.headColor} onChange={(headColor) => set({ headColor })} />
          </div>
        </Section>
      </TabsContent>
    </Tabs>
  );
}

const colorsOnly = ({ paper, paper2, ink, accent, accent2, glow }: PostLook) => ({ paper, paper2, ink, accent, accent2, glow });

/** A few lines at the size of a tile. They are only there to be looked at. */
function SmallWords() {
  return (
    <span className="block leading-snug" aria-hidden>
      <span className="block text-lg leading-tight text-(--gold-ink)" style={{ fontFamily: "var(--head-font, inherit)", fontWeight: "var(--head-weight, 700)" as never }}>
        Tonight
      </span>
      <span className="block text-sm" style={{ fontFamily: "var(--story-font, var(--font-prose))" }}>
        The rain had not stopped.
      </span>
    </span>
  );
}

function FontGrid({ label, value, owned, prices, onPick }: { label: string; value: FontKey; owned: ReadonlySet<string>; prices: Record<string, number>; onPick: (font: FontKey) => void }) {
  const [all, setAll] = useState(false);
  const free = FONTS.filter((f) => f.price === undefined || owned.has(f.sku) || f.key === value);
  const rest = FONTS.filter((f) => !free.includes(f) && f.sku in prices);
  return (
    <div>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[...free, ...(all ? rest : [])].map((f) => (
          <button
            key={f.key}
            type="button"
            role="radio"
            aria-checked={f.key === value}
            aria-label={f.price === undefined || owned.has(f.sku) ? f.name : `${f.name}, ${prices[f.sku] ?? f.price} coins`}
            onClick={() => onPick(f.key)}
            className="flex min-h-13 min-w-0 items-center justify-between gap-2 rounded-md border-2 border-input bg-card px-3 py-1.5 text-start text-lg outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent"
          >
            <FontName font={f.key} className="min-w-0 [overflow-wrap:anywhere]" />
            {f.price !== undefined &&
              (owned.has(f.sku) ? (
                <Check className="size-4 shrink-0 text-good" aria-hidden />
              ) : (
                <span className="flex shrink-0 items-center gap-1 text-sm" aria-hidden>
                  <Coin className="size-4" />
                  <span className="num">{prices[f.sku] ?? f.price}</span>
                </span>
              ))}
          </button>
        ))}
      </div>
      {!all && rest.length > 0 && (
        <Button type="button" variant="outline" className="mt-3" onClick={() => setAll(true)}>
          Try on the {rest.length} fonts from the shop
        </Button>
      )}
    </div>
  );
}

/** A post as other people will see it. `short` is what fits over the settings on a phone. */
export function PostSample({ view, design, short }: { view: CardView; design: Design; short?: boolean }) {
  const name = calledBy(view);
  const story = `### Nine days of rain\n\n${name} did not mind it. Nobody looks up in the rain.`;
  return (
    <PostBox view={view} design={design} className={cn(short ? "px-4 py-3.5" : "p-4")}>
      {!short && (
        <div className="pointer-events-none mb-3" inert>
          <Card view={view} design={design} variant="strip" />
        </div>
      )}
      <div inert>
        {!short && <p className="mb-2 text-sm text-muted-foreground">Just now</p>}
        <Story compact={short}>{short ? story : `${story} *Two streets over, a window broke.*\n\n> “You are late.”\n\nIt was going to be one of **those** nights, and [everybody knew it](/rules).`}</Story>
      </div>
    </PostBox>
  );
}
