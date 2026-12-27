"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import type { BoosterDesk } from "@/lib/boosters/overview";
import { asTier, tierName } from "@/lib/boosters/perks";
import { api, errorMessage, useRequest } from "@/lib/client";
import { BoosterMark } from "../boosters/mark";
import { Field, FormError } from "../field";
import { EmptyState } from "../page-header";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";

const day = (d: Date | string) => new Date(d).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);
const boosts = (n: number) => (n === 1 ? "1 boost" : `${n} boosts`);

/** Who boosts the Discord server, how many boosts each of them has, and the two decisions that are an admin's to make. */
export function BoosterPanel({ desk }: { desk: BoosterDesk }) {
  const { look, boosters, gifts, ending } = desk;
  const counted = boosters.reduce((sum, b) => sum + b.boosts, 0);
  return (
    <div className="max-w-4xl space-y-12">
      <section className="space-y-4">
        <p className="text-lg">
          {look.at ? (
            <>
              Skeets last looked <TimeAgo date={look.at} />. The server has {boosts(look.total)}, and he counts {counted} from {people(boosters.length)}.
            </>
          ) : (
            "Skeets has not looked yet. He does that within a few minutes of starting, and every half hour after that."
          )}
        </p>
        {look.at && !look.whole && <p className="rounded-md border border-gold bg-gold/12 px-4 py-3">He could not see everybody in the server, so he only checked players with a connected account. The Discord tab says what he is missing.</p>}
        {look.at && look.loose !== 0 && (
          <p className="rounded-md border border-gold bg-gold/12 px-4 py-3" role="status" data-testid="loose">
            {look.loose > 0 ? (
              <>
                <strong>{look.loose === 1 ? "One boost has" : `${look.loose} boosts have`} no name on {look.loose === 1 ? "it" : "them"}.</strong> Discord only says how many there are, not whose. Look under Server Settings, then Boost Status, or ask your boosters. Then put their number right below.
              </>
            ) : (
              <>
                <strong>Somebody took back {look.loose === -1 ? "a boost" : `${-look.loose} boosts`}.</strong> They still have at least one, and Discord does not say who it was. Lower the right number below once you know.
              </>
            )}
          </p>
        )}
      </section>

      <Switches switches={desk.switches} />

      <section>
        <h2 className="mb-3 text-2xl">Boosters</h2>
        {boosters.length === 0 ? (
          <EmptyState title="Nobody boosts the server yet">They show up here by themselves, whether or not they have connected a forum account.</EmptyState>
        ) : (
          <ul className="space-y-1.5">
            {boosters.map((b) => (
              <BoosterRow key={`${b.id}:${b.boosts}`} booster={b} />
            ))}
          </ul>
        )}
      </section>

      {ending.length > 0 && (
        <section>
          <h2 className="mb-3 text-2xl">In their last week</h2>
          <ul className="space-y-1.5">
            {ending.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-card px-4 py-2.5">
                <BoosterMark tier={u.boosterTier} />
                <Link href={`/u/${u.username}`} className="min-w-0 flex-1 font-bold hover:underline">
                  {u.username}
                </Link>
                <span className="text-muted-foreground">Perks end on {day(u.boosterEndsAt!)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-1 text-2xl">Given by staff</h2>
        <p className="mb-3 text-muted-foreground">You can lend anybody a tier: open Players, press the three dots next to them and choose Lend booster perks. It brings everything on the forum except the coins. The role on Discord only comes with a real boost.</p>
        <ul className="space-y-1.5">
          {gifts.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-card px-4 py-2.5">
              <BoosterMark tier={u.boosterGift} />
              <Link href={`/u/${u.username}`} className="min-w-0 flex-1 font-bold hover:underline">
                {u.username}
              </Link>
              <span className="text-muted-foreground">
                {tierName(u.boosterGift)}, {u.boosterGiftUntil ? `until ${day(u.boosterGiftUntil)}` : "until you take it back"}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Switches({ switches }: { switches: BoosterDesk["switches"] }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const flip = (json: object, message: string) =>
    run(async () => {
      await api("/api/admin/boosters", { method: "PATCH", json });
      toast.success(message);
      router.refresh();
    });
  return (
    <section className="divide-y rounded-md bg-card px-5">
      <label className="flex cursor-pointer items-center justify-between gap-6 py-4">
        <span className="min-w-0">
          <span className="block text-lg font-bold">Patron and Guardian are open</span>
          <span className="block text-muted-foreground">The tiers for two boosts and for three. Until you turn this on, everybody who boosts is an Ally. Skeets counts them all the same, so it works the moment you do.</span>
        </span>
        <Switch checked={switches.higherTiers} disabled={pending} onCheckedChange={(higherTiers) => void flip({ higherTiers }, higherTiers ? "Patron and Guardian are open" : "Everybody who boosts is an Ally now")} />
      </label>
      <label className="flex cursor-pointer items-center justify-between gap-6 py-4">
        <span className="min-w-0">
          <span className="block text-lg font-bold">Booster coins can buy rank-ups and training</span>
          <span className="block text-muted-foreground">Off means that nobody can pay for a stronger character with real money. Coins from a boost still buy looks, places and the rest of the shop.</span>
        </span>
        <Switch checked={switches.anyCoins} disabled={pending} onCheckedChange={(anyCoins) => void flip({ anyCoins }, anyCoins ? "Booster coins buy everything now" : "Booster coins buy looks and places now")} />
      </label>
      <FormError>{error}</FormError>
    </section>
  );
}

function BoosterRow({ booster }: { booster: BoosterDesk["boosters"][number] }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [count, setCount] = useState(String(booster.boosts));
  return (
    <li className="rounded-md bg-card px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <BoosterMark tier={asTier(booster.boosts)} />
        <div className="min-w-0 flex-1 basis-52">
          <p className="leading-tight font-bold [overflow-wrap:anywhere]">{booster.name}</p>
          <p className="text-sm text-muted-foreground">
            {booster.player ? (
              <>
                Plays as{" "}
                <Link href={`/u/${booster.player.username}`} className="inline-link">
                  {booster.player.username}
                </Link>
              </>
            ) : (
              "No forum account connected"
            )}
            {booster.since && `, since ${day(booster.since)}`}
          </p>
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/api/admin/boosters/${booster.id}`, { method: "PATCH", json: { boosts: Number(count) } });
              toast.success(`${booster.name} counts as ${boosts(Number(count))} now`);
              router.refresh();
            });
          }}
        >
          <Input type="number" min={1} max={50} value={count} onChange={(e) => setCount(e.target.value)} aria-label={`Boosts from ${booster.name}`} className="num w-20" />
          <span className="text-muted-foreground">{Number(count) === 1 ? "boost" : "boosts"}</span>
          <Button type="submit" variant="outline" size="sm" disabled={pending || count === "" || Number(count) === booster.boosts}>
            Save
          </Button>
        </form>
      </div>
      {(error || fields.boosts) && <p className="mt-2 text-sm font-semibold text-destructive">{fields.boosts ?? error}</p>}
    </li>
  );
}

/** Lends somebody a tier without a boost: a prize, a thank-you, or while something is being sorted out. */
export function GiftDialog({ player, open, onOpenChange }: { player: { id: string; username: string; gift: number }; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [form, setForm] = useState({ tier: Math.max(1, player.gift), until: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const send = async (tier: number) => {
    setBusy(true);
    try {
      await api(`/api/admin/users/${player.id}/booster`, { method: "PATCH", json: { tier, until: tier > 0 && form.until ? form.until : null, reason: form.reason } });
      toast.success(tier > 0 ? `${player.username} has the ${tierName(tier)} perks now` : `Took the perks back from ${player.username}`);
      onOpenChange(false);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Booster perks for {player.username}</DialogTitle>
        <DialogDescription>Lends them a tier without a boost: the gold pieces, the extra places and half-price card decorations. It never brings coins. They are told right away.</DialogDescription>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void send(form.tier);
          }}
        >
          <div role="radiogroup" aria-label="Tier" className="flex gap-1.5">
            {[1, 2, 3].map((t) => (
              <button key={t} type="button" role="radio" aria-checked={form.tier === t} onClick={() => setForm({ ...form, tier: t })} className="min-h-10 flex-1 rounded-md border-2 border-input bg-card px-2 font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:border-gold aria-checked:bg-accent">
                {tierName(t)}
              </button>
            ))}
          </div>
          <Field id="gift-until" label="Last day" hint="Leave it empty to decide later.">
            <Input id="gift-until" type="date" value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} aria-describedby="gift-until-note" />
          </Field>
          <Field id="gift-reason" label="Why" hint="Only staff see this, in the log.">
            <Input id="gift-reason" value={form.reason} minLength={3} maxLength={300} required onChange={(e) => setForm({ ...form, reason: e.target.value })} aria-describedby="gift-reason-note" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || form.reason.trim().length < 3}>
              Lend {tierName(form.tier)}
            </Button>
            {player.gift > 0 && (
              <Button type="button" variant="outline" disabled={busy || form.reason.trim().length < 3} onClick={() => void send(0)}>
                Take it back
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
