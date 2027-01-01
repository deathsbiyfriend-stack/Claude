import { Check } from "lucide-react";
import type { Metadata } from "next";
import { Fragment, type ReactNode } from "react";
import { BoosterMark } from "@/components/boosters/mark";
import { Card } from "@/components/cards/card";
import { Coin, CoinSplit } from "@/components/coins";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { DRESSED, GRACE_DAYS, monthsBetween, NEVER, PERKS, tierInfo, tierName } from "@/lib/boosters/perks";
import { myBoost } from "@/lib/boosters/overview";
import { splitOf, type Split } from "@/lib/boosters/purse";
import { readSwitches, topTier } from "@/lib/boosters/state";
import { cardsFor } from "@/lib/cards/cards";
import { STAND_IN } from "@/lib/cards/view";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Boost our server", description: "What you get for boosting our Discord server, and what nobody can ever get for it." };

const day = (d: Date) => d.toLocaleDateString("en", { day: "numeric", month: "long", timeZone: "UTC" });
const month = (period: string) => new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });
const ONLY = { 1: "1 boost", 2: "2 boosts", 3: "3 boosts or more" } as const;

export default async function BoostPage() {
  const viewer = await getViewer();
  const [mine, split, switches, first] = await Promise.all([viewer ? myBoost(viewer) : null, viewer && splitOf(viewer), readSwitches(), viewer ? db.character.findFirst({ where: { userId: viewer.id, approved: true, isNpc: false, stats: { isNot: null } }, orderBy: { stats: { total: "desc" } }, select: { id: true } }) : null]);
  const tiers = ([1, 2, 3] as const).filter((t) => t <= topTier(switches));
  const view = (first && (await cardsFor([first.id], viewer))[first.id]) || STAND_IN;

  return (
    <div className="page pb-16">
      <PageHeader
        title="Boost our server"
        actions={
          <Button asChild variant="outline">
            <Link href="/patrons">See who boosts</Link>
          </Button>
        }
      >
        A boost is something you buy from Discord, and it makes our server there better for everybody. This is how we say thank you. None of it makes a character stronger.
      </PageHeader>

      {mine && mine.tier > 0 ? <Standing mine={mine} split={split} studio={first ? `/characters/${first.id}/card` : null} /> : <Steps signedIn={viewer !== null} linked={mine?.linked ?? false} />}

      <section aria-labelledby="tiers" className="mt-14">
        <h2 id="tiers" className="mb-5 text-3xl">
          {tiers.length > 1 ? "Three ways to look" : "How it looks"}
        </h2>
        <ul className="grid grid-cols-1 gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {tiers.map((t) => (
            <li key={t} className="min-w-0">
              <h3 className="flex items-center gap-2.5 text-2xl">
                <BoosterMark tier={t} /> {tierName(t)}
              </h3>
              <p className="mb-4 text-muted-foreground">{tiers.length > 1 ? ONLY[t] : "Any number of boosts"}</p>
              <Card view={{ ...view, booster: t }} design={{ ...view.design, ...DRESSED[t], layout: "classic", quote: "", status: "", stats: "none", showBoost: true }} demo className="mx-auto w-full max-w-72" />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="perks" className="mt-16">
        <h2 id="perks" className="mb-1 text-3xl">
          What you get
        </h2>
        <p className="mb-5 max-w-2xl text-muted-foreground">
          The coins are yours for good. Everything else is lent to you for as long as you boost, and for {GRACE_DAYS} days after.
        </p>
        {/* On a phone every perk becomes a small block of its own, with the tiers side by side under it. Roles keep it a table for screen readers. */}
        <table role="table" className="w-full max-w-5xl border-collapse text-left max-sm:block" data-testid="perks">
          <thead className="max-sm:hidden">
            <tr className="border-b-2 border-gold align-bottom [&_th]:px-3 [&_th]:py-2.5">
              <th>
                <span className="sr-only">Perk</span>
              </th>
              {tiers.map((t) => (
                <th key={t} className="w-36 text-xl font-extrabold [font-stretch:80%]">
                  {tierName(t)}
                  <span className="block text-sm font-normal text-muted-foreground [font-stretch:100%]">{tiers.length > 1 ? ONLY[t] : "Any boost"}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup" className="max-sm:block">
            {PERKS.map((group) => {
              const rows = group.rows.filter((r) => r.tiers.some((cell, i) => cell && i < tiers.length));
              return (
                <Fragment key={group.title}>
                  <tr role="row" className="max-sm:block">
                    <th role="rowheader" colSpan={tiers.length + 1} className="pt-7 pb-1 max-sm:block sm:px-3 text-lg font-extrabold text-gold-ink [font-stretch:84%]">
                      {group.title}
                    </th>
                  </tr>
                  {rows.map((r) => (
                    <tr key={r.what} role="row" className="border-b max-sm:grid max-sm:grid-cols-3 max-sm:gap-x-3 max-sm:gap-y-2 max-sm:py-3.5 sm:[&_td]:px-3 sm:[&_td]:py-3 sm:[&_th]:px-3 sm:[&_th]:py-3">
                      <th role="rowheader" className="max-w-md align-top font-bold max-sm:col-span-3">
                        {r.what}
                        {r.about && <span className="block text-sm font-normal text-muted-foreground">{r.about}</span>}
                      </th>
                      {tiers.map((t) => (
                        <td key={t} role="cell" className="align-top font-semibold">
                          {tiers.length > 1 && <span className="block text-sm font-normal text-muted-foreground sm:hidden">{tierName(t)}</span>}
                          <Cell value={r.tiers[t - 1]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {tiers.length === 1 && <p className="mt-5 max-w-2xl text-muted-foreground">Two more tiers, for two boosts and for three, open later. If you already have more than one boost, that counts from the day they open.</p>}
      </section>

      <section aria-labelledby="never" className="mt-16">
        <h2 id="never" className="mb-1 text-3xl">
          What nobody gets for it
        </h2>
        <p className="mb-5 max-w-2xl text-muted-foreground">Not at any tier, and not for any number of boosts.</p>
        <table className="w-full max-w-3xl border-collapse text-left" data-testid="never">
          <thead>
            <tr className="border-b-2 border-crimson text-xl font-extrabold [font-stretch:80%] [&_th]:py-2.5 [&_th]:pr-5">
              <th>Never</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {NEVER.map(([what, why]) => (
              <tr key={what} className="border-b align-top [&_td]:py-3 [&_td]:pr-5">
                <td className="w-1/2 font-bold">{what}</td>
                <td className="text-muted-foreground">{why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="small" className="mt-16 max-w-[68ch] space-y-3.5 text-[1.0625rem] leading-relaxed">
        <h2 id="small" className="text-3xl">
          Good to know
        </h2>
        <p>
          <strong>When you stop boosting</strong>, everything on the forum stays for {GRACE_DAYS} days. The role and the channel on Discord go right away, because Discord takes those back itself. Skeets writes to you on the first day and again two days before it ends. Boost again before then and nothing changes. After that your cards go back to pieces of your own, and your designs are kept in case you come back. Your coins, the things you bought and the characters you made all stay.
        </p>
        <p>
          <strong>Coins that came with a boost</strong> {switches.anyCoins ? "spend like any others." : "buy looks, places for characters and anything else that does not make a character stronger. Rank-ups, training, resistances and healing are paid for with coins from writing, the same as for everybody."}
        </p>
        <p>
          <strong>One forum account for each Discord account.</strong> The perks go to the account that is connected, and they cannot be passed on. The thank-you coins are paid once, even if you stop and start again.
        </p>
        {tiers.length > 1 && (
          <p>
            <strong>If your tier looks wrong</strong>, tell an admin. Discord does not say who has how many boosts, so Skeets counts them himself, and now and then he needs help.
          </p>
        )}
      </section>
    </div>
  );
}

function Cell({ value }: { value: string | boolean }) {
  if (typeof value === "string") return <span className="num">{value}</span>;
  return value ? <Check className="size-6 text-good" strokeWidth={3} aria-label="Yes" /> : <span className="text-muted-foreground">No</span>;
}

type Mine = Awaited<ReturnType<typeof myBoost>>;

function Standing({ mine, split, studio }: { mine: Mine; split: Split | null; studio: string | null }) {
  const now = new Date();
  const own = mine.boosts > 0;
  const months = mine.since ? monthsBetween(mine.since, now) : 0;
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return (
    <section aria-label="Your boost" className="patron-panel" data-testid="my-boost">
      <div className="min-w-0 flex-1 basis-72">
        <p className="flex items-center gap-3 text-3xl font-extrabold [font-stretch:80%]">
          <BoosterMark tier={mine.tier} /> You are a Booster {tierName(mine.tier)}
        </p>
        <p className="mt-2 max-w-xl text-lg">
          {mine.endsAt
            ? `Your boost has ended. Everything on the forum stays until ${day(mine.endsAt)}, and for good if you boost again before then.`
            : own
              ? `Thank you. ${months > 0 ? `That is ${months === 1 ? "one month" : `${months} months`} without a break.` : "You have only just started, and it already helps."}`
              : `Staff lent you this tier${mine.giftUntil ? ` until ${day(mine.giftUntil)}` : ""}. It brings everything on the forum except the coins.`}
        </p>
        {split && (
          <div className="mt-4">
            <p className="mb-1 text-sm text-muted-foreground">Your coins right now</p>
            <CoinSplit split={split} />
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild variant="gold">
            <Link href={studio ?? "/characters/new"}>{studio ? "Put the gold on a card" : "Make a character"}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/shop#cards">Card decorations at half price</Link>
          </Button>
        </div>
      </div>
      {(own || mine.stipends.length > 0) && (
        <div className="min-w-0 basis-64">
          {own && !mine.endsAt && (
            <p className="flex items-center gap-2 font-bold">
              <Coin className="size-6" /> {tierInfo(mine.tier).stipend} more on {day(next)}
            </p>
          )}
          {mine.stipends.length > 0 && (
            <ul className="mt-3 space-y-1">
              {mine.stipends.map((s) => (
                <li key={s.period} className="flex justify-between gap-6">
                  <span className="text-muted-foreground">{month(s.period)}</span>
                  <span className="num font-bold">{s.coins}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function Steps({ signedIn, linked }: { signedIn: boolean; linked: boolean }) {
  const steps: [string, ReactNode, boolean][] = [
    [
      "Connect your accounts",
      linked ? (
        "Done. Skeets knows which player you are."
      ) : (
        <>
          {signedIn ? "" : "Sign in here first. "}Then type <strong>/link</strong> on our Discord server and enter the code Skeets gives you in your{" "}
          <Link href="/settings#discord" className="inline-link">
            settings
          </Link>
          .
        </>
      ),
      linked,
    ],
    ["Boost the server", "In Discord, press the server’s name at the top and choose Server Boost. If you have Discord Nitro you may already have boosts to give away.", false],
    ["That is all", "Skeets notices by himself, usually within a few minutes. Your perks turn on and your coins arrive.", false],
  ];
  return (
    <ol className="grid grid-cols-1 gap-1.5 lg:grid-cols-3">
      {steps.map(([title, about, done], i) => (
        <li key={title} className="rounded-md bg-card p-5">
          <h2 className="flex items-center gap-3 text-2xl">
            {done ? <Check className="size-7 text-good" strokeWidth={3} aria-label="Done:" /> : <span className="num text-gold-ink">{i + 1}</span>} {title}
          </h2>
          <p className="mt-1.5 text-muted-foreground">{about}</p>
        </li>
      ))}
    </ol>
  );
}
