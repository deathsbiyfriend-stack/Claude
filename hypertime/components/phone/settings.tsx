"use client";
import { Check, ImagePlus, Lock, LogOut, RotateCcw } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Coin } from "@/components/coins";
import Link from "@/components/link";
import { api, ClientError } from "@/lib/client";
import { HANDLE_RULE, normalizeHandle } from "@/lib/phone/handles";
import { mayWear, SKINS, type Skin } from "@/lib/phone/skins";
import type { Mine } from "@/lib/phone/view";
import { LIMITS } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Bar, Body, Face, Grow, Left, Pill, Sheet, useUpload } from "./bits";
import { Count } from "./icons";
import { useExit } from "./shell";
import { useData, usePhone, type Shelf } from "./use-phone";
import { SkinPicture } from "./skin-picture";

const SWATCHES = ["#e5383b", "#ff7a1a", "#ffc629", "#38c172", "#19c3c3", "#3f8cff", "#8a5cff", "#ff5fa8"];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-[0.9em] border-b px-[1em] py-[1.3em]" aria-label={title}>
      <h2 className="ph-head text-[1.25em] leading-tight">{title}</h2>
      {children}
    </section>
  );
}
function Toggle({ label, note, on, onChange }: { label: string; note?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="flex items-center gap-[1em] text-left" onClick={() => onChange(!on)}>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {note && <span className="block text-[0.9em] text-muted-foreground">{note}</span>}
      </span>
      <span className="ph-toggle" data-on={on || undefined} aria-hidden />
    </button>
  );
}

export function Settings() {
  const { me, accounts, call, attempt, saw, pickUp, putDown } = usePhone();
  const exit = useExit();
  /** Shows the change at once, and takes it back when the server says no. */
  const save = (patch: object, now?: Partial<Mine>) => {
    const before = me;
    if (now) saw({ ...me, ...now });
    return attempt(() => call<{ account: Mine }>("settings", { method: "PATCH", json: patch })).then((r) => (saw(r ? r.account : before), r !== undefined));
  };
  const set = (patch: Partial<Mine["settings"]>) => void save({ settings: patch }, { settings: { ...me.settings, ...patch } });
  return (
    <>
      <Bar title="Settings" big />
      <Body>
        <Section title="Account">
          <Account key={me.id} />
        </Section>
        <Appearance save={save} />
        <Section title="Who sees it">
          <Toggle label="Friends only" note="Only people you follow, who follow you too, can see your posts and statuses." on={me.isPrivate} onChange={(on) => void save({ isPrivate: on }, { isPrivate: on })} />
        </Section>
        <Section title="Notifications">
          <Toggle label="In-phone notifications" note="Likes, comments, follows and mentions." on={me.settings.notifications} onChange={(on) => set({ notifications: on })} />
          <Toggle label="DM notification sounds" note="A short sound for a new message, while the phone is open." on={me.settings.sounds} onChange={(on) => set({ sounds: on })} />
          <Toggle label="Tell me on the forum" note="The bell on the forum rings for the first new message in a chat, and Skeets passes it on if you linked Discord." on={me.settings.forum} onChange={(on) => set({ forum: on })} />
        </Section>
        {accounts.length > 1 && (
          <Section title="Your phones">
            <ul className="-mx-[1em]">
              {accounts.map((a) => (
                <li key={a.id}>
                  <button type="button" className="ph-row w-full text-left" onClick={() => a.id !== me.id && pickUp(a.id)} aria-current={a.id === me.id || undefined}>
                    <Face face={a} size={38} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <b className="block truncate">{a.name}</b>
                      <span className="block truncate text-[0.88em] text-muted-foreground">@{a.handle}</span>
                    </span>
                    {a.id === me.id ? <Check className="size-[1.3em] text-(--p-link)" aria-label="In your hand" /> : a.unread.pulse + a.unread.messages > 0 && <Count n={a.unread.pulse + a.unread.messages} />}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <div className="grid gap-[0.6em] px-[1em] py-[1.4em]">
          <Pill onClick={putDown}>
            <LogOut className="size-[1.1em]" /> Log out of this character
          </Pill>
          <Pill onClick={exit}>Exit phone</Pill>
        </div>
      </Body>
    </>
  );
}

function Account() {
  const { me, call, saw, tell } = usePhone();
  const [name, setName] = useState(me.name);
  const [handle, setHandle] = useState(me.handle);
  const [bio, setBio] = useState(me.bio);
  const [free, setFree] = useState<{ handle: string; available: boolean; why?: string } | null>(null);
  const [error, setError] = useState<{ handle?: string; other?: string }>({});
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const wanted = normalizeHandle(handle);
  const moved = wanted !== me.handle;
  const changed = name.trim() !== me.name || bio.trim() !== me.bio || moved;
  useEffect(() => {
    if (!wanted || !moved) return;
    const timer = setTimeout(() => void call<{ available: boolean; why?: string }>("handle/check", { method: "POST", json: { handle: wanted } }).then((r) => setFree({ handle: wanted, ...r }), () => undefined), 350);
    return () => clearTimeout(timer);
  }, [wanted, moved, call]);
  const known = free && free.handle === wanted ? free : null;
  const save = async () => {
    setSure(false);
    setBusy(true);
    setError({});
    try {
      saw((await call<{ account: Mine }>("settings", { method: "PATCH", json: { displayName: name, bio, ...(moved && { handle }) } })).account);
      tell({ title: "Saved", text: "Everybody sees it from now on." });
    } catch (e) {
      const fields = e instanceof ClientError ? e.fields : undefined;
      setError(fields?.handle ? { handle: fields.handle } : { other: e instanceof Error ? e.message : "That did not work." });
    }
    setBusy(false);
  };
  return (
    <>
      <form
        className="grid gap-[0.95em]"
        onSubmit={(e) => {
          e.preventDefault();
          if (moved) setSure(true);
          else void save();
        }}
      >
        <div className="flex items-center gap-[0.9em]">
          <Face face={me} size={64} />
          {me.characterId ? (
            <Link href={`/characters/${me.characterId}/card`} className="text-[0.94em] font-semibold text-(--p-link) underline underline-offset-4">
              Change on your character card
            </Link>
          ) : (
            <p className="text-[0.94em] text-muted-foreground">A news desk. Only admins hold this phone.</p>
          )}
        </div>
        <label className="grid gap-[0.3em] font-semibold">
          <span className="flex justify-between">
            Display name <Left used={name.length} most={LIMITS.name} />
          </span>
          <input className="ph-field font-normal" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.name} required />
        </label>
        <label className="grid gap-[0.3em] font-semibold">
          Handle
          <span className="ph-field flex items-center p-0 font-normal" data-off={me.handleChanged || undefined}>
            <span className="pl-[0.8em] text-muted-foreground" aria-hidden>
              @
            </span>
            <input className="w-full bg-transparent py-[0.6em] pr-[0.8em] pl-[0.1em] outline-none" value={handle} onChange={(e) => (setHandle(e.target.value.replace(/^@/, "")), setError({}))} maxLength={30} disabled={me.handleChanged} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby="ph-handle" />
          </span>
          <span id="ph-handle" className={cn("text-[0.88em] font-normal text-muted-foreground", (error.handle || (moved && (!wanted || known?.available === false))) && "text-destructive", moved && known?.available && "text-good")} role="status">
            {me.handleChanged ? "Handle can only be changed once, and you have done that." : (error.handle ?? (!moved ? "You can change it once." : !wanted ? HANDLE_RULE : known ? (known.available ? `@${wanted} is free. You can only change it once.` : known.why) : "Looking"))}
          </span>
        </label>
        <label className="grid gap-[0.3em] font-semibold">
          <span className="flex justify-between">
            Bio <Left used={bio.length} most={LIMITS.bio} />
          </span>
          <Grow className="font-normal" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={LIMITS.bio} max={5} />
        </label>
        {error.other && (
          <p role="alert" className="font-semibold text-destructive">
            {error.other}
          </p>
        )}
        <Pill type="submit" solid disabled={busy || !changed || !name.trim() || (moved && (!wanted || known?.available === false))}>
          {busy ? "Saving" : "Save"}
        </Pill>
      </form>
      <Sheet open={sure} onClose={() => setSure(false)} title={`Become @${wanted}?`} about={`A handle can only be changed once. After this it stays @${wanted}, and @${me.handle} is free for somebody else.`}>
        <div className="flex gap-[0.6em] px-[1.1em] pt-[0.5em]">
          <Pill className="flex-1" onClick={() => setSure(false)}>
            No
          </Pill>
          <Pill className="flex-1" solid onClick={() => void save()}>
            Change it
          </Pill>
        </div>
      </Sheet>
    </>
  );
}

/** A small phone with one skin on it. The wallpaper is the real one, drawn small. */
function Appearance({ save }: { save: (patch: object, now?: Partial<Mine>) => Promise<boolean> }) {
  const { me, boot, attempt, saw, tell } = usePhone();
  const router = useRouter();
  const { data } = useData<{ accounts: Mine[]; shelf: Shelf }>("accounts");
  const shelf = data?.shelf;
  const [bought, setBought] = useState<string[]>([]);
  const [buying, setBuying] = useState<Skin | null>(null);
  const [busy, setBusy] = useState(false);
  const owned = new Set([...(shelf?.owned ?? []), ...bought]);
  const upload = useUpload("PHONE_WALLPAPER");
  const price = buying && shelf?.prices[buying.sku];
  return (
    <>
      <Section title="Appearance">
        <ul className="ph-skins" aria-label="Skins">
          {SKINS.map((s) => {
            const mine = mayWear(s, owned, boot.tier);
            const cost = shelf?.prices[s.sku]?.cost;
            const on = me.skin === s.key;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  className="ph-skin"
                  data-off={!mine || undefined}
                  aria-pressed={on}
                  aria-label={`${s.name}${on ? ", on your phone now" : mine ? "" : s.booster ? ", lent to boosters of the highest tier" : cost === undefined ? ", not on sale" : `, ${cost} coins`}`}
                  onClick={() => (mine ? !on && void save({ skinKey: s.key }, { skin: s.key }) : s.booster || cost === undefined ? tell({ title: s.name, text: s.booster ? "Lent to boosters of the highest tier for as long as they boost. It is never for sale." : "Not on sale right now." }) : setBuying(s))}
                >
                  <SkinPicture skin={s} dark={boot.dark} />
                  <b>{s.name}</b>
                  <span className="flex items-center justify-center gap-[0.3em] text-[0.88em] text-muted-foreground">
                    {on ? (
                      <>
                        <Check className="size-[1em]" /> On
                      </>
                    ) : mine ? (
                      s.price ? "Yours" : s.booster ? "On loan" : "Free"
                    ) : s.booster ? (
                      <>
                        <Lock className="size-[0.95em]" /> Boosters
                      </>
                    ) : cost === undefined ? (
                      <Lock className="size-[0.95em]" />
                    ) : (
                      <>
                        <Coin className="size-[1em]" /> <span className="num">{cost}</span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div>
          <p className="font-semibold">Accent colour</p>
          <div className="mt-[0.5em] flex flex-wrap items-center gap-[0.5em]">
            {SWATCHES.map((c) => (
              <button key={c} type="button" className="ph-swatch" style={{ background: c }} aria-pressed={me.accent === c} aria-label={`Accent ${c}`} onClick={() => void save({ accentColor: c }, { accent: c })} />
            ))}
            <label className="ph-swatch ph-any" title="Any colour">
              <input type="color" value={me.accent ?? "#3f8cff"} aria-label="Any colour" onChange={(e) => saw({ ...me, accent: e.target.value })} onBlur={(e) => void save({ accentColor: e.target.value })} />
            </label>
            {me.accent && (
              <Pill quiet onClick={() => void save({ accentColor: null }, { accent: null })}>
                <RotateCcw className="size-[1em]" /> The skin&apos;s own
              </Pill>
            )}
          </div>
        </div>
        <div>
          <p className="font-semibold">Wallpaper</p>
          <div className="mt-[0.5em] flex items-center gap-[0.9em]">
            {me.wallpaper && <Image src={me.wallpaper.src} alt="Your wallpaper" width={90} height={160} className="h-[7.5em] w-auto rounded-md" />}
            <div className="grid justify-items-start gap-[0.5em]">
              {upload.pick("Your own wallpaper", (r) => saw(r.account as Mine))}
              <Pill onClick={upload.open} disabled={upload.busy}>
                <ImagePlus className="size-[1.1em]" /> {upload.busy ? "Uploading" : me.wallpaper ? "Another picture" : "Use your own picture"}
              </Pill>
              {me.wallpaper && (
                <Pill quiet onClick={() => void save({ wallpaper: null }, { wallpaper: null })}>
                  Back to the skin&apos;s own
                </Pill>
              )}
              <p className="text-[0.88em] text-muted-foreground">Upright, and at least 640 pixels wide. Only you see it. No explicit pictures here either.</p>
            </div>
          </div>
        </div>
      </Section>
      <Sheet open={buying !== null} onClose={() => setBuying(null)} title={`${buying?.name} phone`} about={buying?.about}>
        {buying && (
          <div className="grid justify-items-center gap-[1em] px-[1.1em]">
            <span className="text-[1.6em]">
              <SkinPicture skin={buying} dark={boot.dark} />
            </span>
            {price && (
              <p className="flex items-center gap-[0.4em]">
                <Coin /> <b className="num">{price.cost}</b> <span className="text-muted-foreground">of the {boot.coins} you have</span>
              </p>
            )}
            <Pill
              solid
              className="w-full"
              disabled={busy || !price || price.cost > boot.coins}
              onClick={() => {
                if (!price) return;
                setBusy(true);
                void attempt(() => api("/api/shop/buy", { json: { itemId: price.id } })).then(async (ok) => {
                  setBusy(false);
                  if (!ok) return;
                  setBought((b) => [...b, buying.sku]);
                  setBuying(null);
                  await save({ skinKey: buying.key }, { skin: buying.key });
                  router.refresh();
                });
              }}
            >
              {price && price.cost > boot.coins ? "Not enough coins yet" : "Buy it and put it on"}
            </Pill>
            <p className="text-center text-[0.88em] text-muted-foreground">All your characters can use it. It can be refunded like anything else from the shop.</p>
          </div>
        )}
      </Sheet>
    </>
  );
}
