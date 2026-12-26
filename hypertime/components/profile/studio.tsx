"use client";
import { Check, Pipette } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import { PALETTE } from "@/lib/ink";
import { BACKDROPS, DEFAULT_STYLE, FRAMES, LETTERINGS, NAME_STYLES, TAGLINE_MAX, type ProfileStyle } from "@/lib/profile-style";
import type { SceneName } from "@/lib/scenes";
import { cn } from "@/lib/utils";
import { Coin } from "../coins";
import { Field, FormError } from "../field";
import { BuyButton } from "../shop/buy-button";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ProfileCover } from "./cover";
import { accentProps, Backdrop, FramedAvatar, ProfileHeading, ProfileName } from "./look";
import { Scene } from "./scene";

type SceneItem = { id: string; name: string; description: string; cost: number; scene: SceneName; owned: boolean };
type Props = {
  user: { username: string; avatarUrl: string | null };
  coins: number;
  saved: ProfileStyle;
  playing: string | null;
  banner: { art: string; position?: string } | null;
  scenes: SceneItem[];
};

/** Choose a look and see it straight away. Nothing changes for anyone else until it is saved. */
export function ProfileStudio({ user, coins, saved, playing, banner, scenes }: Props) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [look, setLook] = useState(saved);
  const [sceneId, setSceneId] = useState(playing);
  const [bought, setBought] = useState<string[]>([]);
  const set = <K extends keyof ProfileStyle>(key: K, value: ProfileStyle[K]) => setLook({ ...look, [key]: value });

  const scene = scenes.find((s) => s.id === sceneId) ?? null;
  const owns = (s: SceneItem) => s.owned || bought.includes(s.id);
  const trying = scene !== null && !owns(scene);
  const custom = look.accent !== null && !PALETTE.some((c) => c.hex === look.accent);

  const save = () =>
    run(async () => {
      // A scene that is only being tried on stays out of it. Whatever was playing before keeps playing.
      await api("/api/users/style", { method: "PUT", json: { ...look, scene: trying ? playing : sceneId } });
      toast.success("Your profile is updated", {
        description: trying ? `${scene.name} was left out, because it is not yours yet.` : undefined,
        action: { label: "See it", onClick: () => router.push(`/u/${user.username}`) },
      });
      router.refresh();
    });

  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section aria-label="Preview" className="sticky top-16 z-20 self-start max-lg:-mx-4 lg:top-24 lg:order-2">
        <div className="@container relative isolate overflow-hidden border-b bg-background shadow-lg lg:rounded-md lg:border lg:shadow-none" {...accentProps(look.accent)} data-testid="preview">
          <Backdrop pattern={look.backdrop} className="-z-10" />
          <div className="max-lg:[&>div]:h-24">
            <ProfileCover banner={banner} scene={scene?.scene} accent={look.accent} />
          </div>
          <div className="px-4 pb-4 lg:hidden">
            <ProfileHeading user={user} look={look} as="p" compact />
          </div>
          <div className="px-5 pb-6 max-lg:hidden">
            <ProfileHeading user={user} look={look} as="p" />
          </div>
        </div>
        {trying && (
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b bg-card px-5 py-3 lg:mt-3 lg:rounded-md lg:border">
            <p>
              You are trying on <strong>{scene.name}</strong>.
            </p>
            <BuyButton item={scene} coins={coins} onBought={() => setBought([...bought, scene.id])} />
          </div>
        )}
      </section>

      <form
        className="min-w-0 space-y-10"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field id="tagline" label="A line under your name" hint={`${look.tagline.length} of ${TAGLINE_MAX}. A quote, a catchphrase, a warning.`} error={fields.tagline}>
          <Input id="tagline" value={look.tagline} maxLength={TAGLINE_MAX} onChange={(e) => set("tagline", e.target.value)} aria-describedby="tagline-note" />
        </Field>

        <fieldset>
          <legend className="mb-1 text-lg font-bold">Your colour</legend>
          <p className="mb-3 text-muted-foreground">It runs through your whole profile, and some scenes use it too.</p>
          <div className="flex flex-wrap gap-2">
            <Swatch label="No colour" selected={look.accent === null} onSelect={() => set("accent", null)} />
            {PALETTE.map((c) => (
              <Swatch key={c.hex} label={c.name} color={c.hex} selected={look.accent === c.hex} onSelect={() => set("accent", c.hex)} />
            ))}
            <label className={cn("relative grid size-11 cursor-pointer place-items-center overflow-hidden rounded-md border-2 border-input has-focus-visible:ring-3 has-focus-visible:ring-ring/60", custom && "border-foreground")} style={custom ? { background: look.accent! } : undefined} title="Pick any colour">
              <Pipette className={cn("size-5", custom && "text-white drop-shadow-[0_0_2px_black]")} aria-hidden />
              <input type="color" aria-label="Pick any colour" value={look.accent ?? "#f2b91d"} onChange={(e) => set("accent", e.target.value.toLowerCase())} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
          </div>
        </fieldset>

        <div {...accentProps(look.accent)} className="space-y-10">
          <Options legend="Name effect" name="name-style" options={NAME_STYLES} value={look.name} onChange={(v) => set("name", v)}>
            {(value) => <Sample name={user.username} look={{ name: value, lettering: "masthead" }} />}
          </Options>

          <Options legend="Lettering" name="lettering" options={LETTERINGS} value={look.lettering} onChange={(v) => set("lettering", v)}>
            {(value) => <Sample name={user.username} look={{ name: "plain", lettering: value }} />}
          </Options>

          <Options legend="Picture frame" name="frame" options={FRAMES} value={look.frame} onChange={(v) => set("frame", v)}>
            {(value) => <FramedAvatar user={user} frame={value} size={60} />}
          </Options>

          <Options legend="Pattern" name="backdrop" options={BACKDROPS} value={look.backdrop} onChange={(v) => set("backdrop", v)}>
            {(value) => (
              <span className="relative block h-14 overflow-hidden rounded-sm bg-well">
                <Backdrop pattern={value} className="[--mark:color-mix(in_oklab,var(--gold-ink)_50%,transparent)]" />
              </span>
            )}
          </Options>
        </div>

        <fieldset>
          <legend className="mb-1 text-lg font-bold">Animated scene</legend>
          <p className="mb-3 text-muted-foreground">
            Plays across the top of your profile, over your banner if you have one up. Press any of them to try it on. You have <span className="num font-bold text-foreground">{coins}</span> coins.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Card name="scene" checked={sceneId === null} onChange={() => setSceneId(null)} label="None">
              <span className="block h-16 rounded-sm bg-well" />
            </Card>
            {scenes.map((s) => (
              <Card
                key={s.id}
                name="scene"
                checked={sceneId === s.id}
                onChange={() => setSceneId(s.id)}
                label={s.name}
                note={
                  owns(s) ? (
                    <Check className="size-4 text-good" aria-label="Yours" />
                  ) : (
                    <span className="flex items-center gap-1 text-sm">
                      <Coin className="size-4" />
                      <span className="num">{s.cost}</span>
                    </span>
                  )
                }
              >
                <span className="relative block h-16 overflow-hidden rounded-sm">
                  <Scene scene={s.scene} accent={look.accent} />
                </span>
              </Card>
            ))}
          </div>
        </fieldset>

        <div className="sticky bottom-0 z-10 -mx-1 space-y-2.5 border-t bg-background px-1 py-3">
          <FormError>{error}</FormError>
          {trying && <p className="text-sm text-muted-foreground max-lg:hidden">{scene.name} is only a preview until you buy it. Saving keeps everything else.</p>}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" variant="gold" size="lg" disabled={pending}>
              {pending ? "Saving" : "Save my profile"}
            </Button>
            <Button asChild variant="outline" size="lg" className="max-sm:hidden">
              <Link href={`/u/${user.username}`}>See my profile</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              onClick={() => {
                setLook({ ...DEFAULT_STYLE, tagline: look.tagline });
                setSceneId(null);
              }}
            >
              Back to plain
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** Their own name on a card, set as large as the card allows. */
function Sample({ name, look }: { name: string; look: Pick<ProfileStyle, "name" | "lettering"> }) {
  const perLetter = { masthead: 0.46, wide: 0.64, story: 0.46 }[look.lettering];
  return (
    <span className="flex h-11 items-center leading-none whitespace-nowrap" style={{ fontSize: Math.min(30, 140 / (name.length * perLetter)) }}>
      <ProfileName look={look}>{name}</ProfileName>
    </span>
  );
}

function Swatch({ label, color, selected, onSelect }: { label: string; color?: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={selected}
      onClick={onSelect}
      className={cn("grid size-11 place-items-center rounded-md border-2 border-transparent text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/60", !color && "border-input text-foreground", selected && "border-foreground")}
      style={color ? { background: color } : undefined}
    >
      {selected ? <Check className={cn("size-5", color && "drop-shadow-[0_0_2px_black]")} strokeWidth={3} aria-hidden /> : !color && <span className="h-7 w-0.5 rotate-45 bg-current opacity-60" aria-hidden />}
    </button>
  );
}

function Options<T extends string>({ legend, name, options, value, onChange, children }: { legend: string; name: string; options: Record<T, string>; value: T; onChange: (value: T) => void; children: (value: T) => ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-bold">{legend}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.entries(options) as [T, string][]).map(([key, label]) => (
          <Card key={key} name={name} checked={value === key} onChange={() => onChange(key)} label={label}>
            {children(key)}
          </Card>
        ))}
      </div>
    </fieldset>
  );
}

function Card({ name, checked, onChange, label, note, children }: { name: string; checked: boolean; onChange: () => void; label: string; note?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex min-w-0 cursor-pointer flex-col justify-between gap-2 rounded-md border-2 border-input bg-card p-2.5 hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      {children}
      <span className="flex items-center justify-between gap-2 leading-tight font-bold">
        {label}
        {note}
      </span>
    </label>
  );
}
