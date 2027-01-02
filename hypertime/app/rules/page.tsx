import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { RankBadge } from "@/components/rank-badge";
import { ScaleBars } from "@/components/scale/badge";
import { ATLAS } from "@/lib/atlas/rules";
import { ATTRIBUTE_LIST } from "@/lib/attributes";
import { db } from "@/lib/db";
import { getRanks, MILESTONE_REPLIES, REWARDS } from "@/lib/economy";
import { priceAtRank } from "@/lib/pricing";
import { REFUNDS } from "@/lib/refunds";
import { coinsForPost, WRITING_PAY } from "@/lib/writing-coins";
import { DAMAGE, DAMAGE_KEYS, DRAWBACKS, EXTRA_KEYS, extraOf, WEAKNESS_KINDS, type WeaknessKind } from "@/lib/powers";
import { GRACE_DAYS, tierInfo, WELCOME_COINS } from "@/lib/boosters/perks";
import { readSwitches } from "@/lib/boosters/state";
import { COMICS, RATINGS } from "@/lib/comics/kinds";
import { DRAFT_DAYS } from "@/lib/draft-sync";
import { FONTS, PAID_FONTS } from "@/lib/fonts";
import { BOSS, TIERS } from "@/lib/nemesis/file";
import { PAY } from "@/lib/nemesis/pay";
import { listOf } from "@/lib/nemesis/words";
import { NPC } from "@/lib/npcs/limits";
import { GROUP, LIMITS } from "@/lib/phone/words";
import { RULES } from "@/lib/rules";
import { DEFY, LEVERAGE, might, PLAYERS_TOP, SCALE, SCALES, SPOTLIGHT, toScale } from "@/lib/scale/rules";
import { SKIRMISH, winPay } from "@/lib/skirmish/rules";
import { REACH, REACH_KEYS, SUPPORT, SUPPORT_KINDS, TWIST_KEYS, TWISTS } from "@/lib/support";
import { unlocksAt } from "@/lib/unlocks";
import { attributeCeiling } from "@/lib/stats";
import { MOST_TEAMS } from "@/lib/teams";
import { NUDGE, REOPEN_HOURS } from "@/lib/threads/turns";

export const metadata: Metadata = { title: "How play works" };

const Section = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <section id={id} className="scroll-mt-24">
    <h2 className="mb-3 text-4xl">{title}</h2>
    <div className="max-w-[66ch] space-y-4 text-lg leading-relaxed">{children}</div>
  </section>
);

const pct = (share: number) => `${Math.round(share * 100)}%`;
const Rule = ({ term, children }: { term: string; children: ReactNode }) => (
  <div>
    <dt className="font-bold">{term}</dt>
    <dd className="text-muted-foreground">{children}</dd>
  </div>
);

const CONTENTS = [
  ["characters", "Characters"],
  ["npcs", "NPCs"],
  ["cards", "Character cards"],
  ["attributes", "Attributes"],
  ["ranks", "Ranks"],
  ["scale", "Scale"],
  ["abilities", "Abilities"],
  ["powers", "Damage types and weaknesses"],
  ["support", "Support moves"],
  ["fights", "Fights"],
  ["skirmishes", "Skirmishes"],
  ["boss-fights", "Boss fights"],
  ["posting", "Posting"],
  ["timeline", "The Time Stream"],
  ["atlas", "The Atlas"],
  ["comics", "Comics"],
  ["phone", "The phone"],
  ["coins", "Coins"],
  ["boosting", "Boosting"],
];

export default async function RulesPage() {
  const [ranks, switches, items] = await Promise.all([getRanks(), readSwitches(), db.shopItem.findMany({ where: { type: { in: ["RANK_UP", "ATTRIBUTE_UP"] }, available: true }, select: { type: true, cost: true, value: true } })]);
  const rankUps = items.find((i) => i.type === "RANK_UP");
  const training = items.find((i) => i.type === "ATTRIBUTE_UP");
  const cap = (ranks[0]?.maxTotal ?? 99) as number;
  return (
    <div className="page pb-20">
      <PageHeader title="How play works">Write first, count second. The numbers settle who lands the punch; you still have to make it worth reading.</PageHeader>
      <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 lg:flex-col">
            {CONTENTS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="font-semibold text-muted-foreground hover:text-foreground hover:underline">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-14">
          <p className="text-lg">
            <strong>Hypertime is 18+ only.</strong> You must be 18 or older to have an account here or to be in our Discord server.
          </p>
          <Section id="characters" title="Characters">
            <p>
              <Link className="inline-link" href="/characters/new">
                Create a character
              </Link>{" "}
              with a backstory, a spread of attributes and a few abilities. A moderator reads it, then approves it or tells you what to change. Only approved characters can post in character, join factions and fight.
            </p>
            <p>
              An approved character can have a main{" "}
              <Link className="inline-link" href="/factions">
                team
              </Link>{" "}
              and up to {MOST_TEAMS - 1} sub-teams. Both are optional. You choose them on the character’s page and can change them whenever you like, without asking anybody. If your Discord account is connected, Skeets gives you the role of every team your characters are on.
            </p>
            <p>
              Every character is either canon, meaning they come from DC, or an original of your own. You choose which when you make them. You start with room for {RULES.canonFree} canon characters and {RULES.originalFree} original, for free. You can buy {RULES.canonMax - RULES.canonFree} more canon slots in the shop, for {RULES.canonMax} in all. You can have as many original characters as you like. Each one after the first costs an OC token, which is spent when you send the sheet in. Changes a moderator asks for do not cost another.
            </p>
            <p>
              <strong>Tryouts.</strong> Your first {RULES.canonTryouts} canon characters need one. Before you send the sheet in, post a writing sample in the tryout channel on our Discord server. It can be denied for weak writing, being out of character or using AI. Once {RULES.canonTryouts} of your canon characters are accepted, you can skip this. If more than one person wants the same character, everybody gets 48 hours to post a tryout from the prompt, and the best one gets the part.
            </p>
            <p>You can edit a sheet whenever you like. Any edit except cosmetics goes back to the moderators, who see exactly what changed.</p>
            <p>
              You can drop a character from their page. What they posted stays, their canon slot or free original place opens up again, and the{" "}
              <Link className="inline-link" href="/announcements">
                announcements page
              </Link>{" "}
              says they are free to claim. A moderator can also take back an approval. They have to say why, and you can change the sheet and send it in again.
            </p>
          </Section>

          <Section id="npcs" title="NPCs">
            <p>
              An NPC is supporting cast for your stories: a butler, an informant, a villain&rsquo;s right hand. Once you have an approved character, you can{" "}
              <Link className="inline-link" href="/characters/new?npc=1">
                make up to {NPC.each}
              </Link>
              , each with their own sheet and card. Boosters have room for more. You find yours under{" "}
              <Link className="inline-link" href="/me/npcs">
                Your NPCs
              </Link>
              .
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>What they can do:</strong> post in threads next to your characters, fight, join teams and be part of the Time Stream. Everybody can see that they are an NPC.
              </li>
              <li>
                <strong>How strong they are:</strong> at most half of your strongest approved character, and never more than {NPC.most} points. The least is {NPC.least}, unless your most is lower than that, and then they have exactly your most.
              </li>
              <li>
                <strong>What they cannot do:</strong> have a phone, rank up, train, hold an immunity, or have a place in the ranking. They do not add to the total of a team, either. A fight against an NPC does not count as a win or a loss for your character.
              </li>
              <li>A moderator reads a new one first. After {NPC.trustedPosts} approved posts of yours, new ones go up at once. Editing one never sends it back.</li>
              <li>If you delete one, their posts stay with the name crossed out, and you can bring them back for {NPC.restoreDays} days.</li>
            </ul>
            <p>Staff can also make NPCs for the whole forum, such as a dispatcher or a reporter. Anybody can write and fight as those.</p>
          </Section>

          <Section id="cards" title="Character cards">
            <p>
              Every character has a card that goes next to what they post. Open your character’s page and choose <strong>Design their card</strong> to pick its colours, lettering, picture, frame and effects, by hand or with colour codes such as #ffc629. Most of it is free. The{" "}
              <Link className="inline-link" href="/shop#cards">
                shop
              </Link>{" "}
              sells more, some comes with a <a href="#ranks" className="inline-link">rank</a>, and a few trophies are only given out by staff. A card is only for looks. It changes nothing in a fight.
            </p>
            <p>
              The box around their words is made in the same place, under <strong>Their posts</strong>. Match it to the card, or give it its own background, picture, ring, colours and fonts. Colours that would be hard to read are moved just far enough for everyone to read them. If you would rather see every post the same way, turn on{" "}
              <Link className="inline-link" href="/settings">
                Plain posts
              </Link>{" "}
              in your settings.
            </p>
            <p>
              A character can have up to {tierInfo(0).looks} looks: a main one, one they change into for fights, and others to pick when you write in a thread.
            </p>
            <p>
              The pictures you add show straight away, and so do the words. Both follow the same rules as your posts. A moderator can take down anything that breaks them, and has to tell you why.
            </p>
          </Section>

          <Section id="attributes" title="Attributes">
            <p>
              A new character has {cap} points to spend. Every attribute needs at least {RULES.attributeMin}, and none can start above {attributeCeiling(cap)}.
            </p>
            <dl className="space-y-1.5">
              {ATTRIBUTE_LIST.map((a) => (
                <div key={a.key} className="flex gap-x-5 rounded-md max-sm:flex-wrap border-l-8 bg-card px-4 py-2.5" style={{ borderLeftColor: a.color }}>
                  <dt className="w-28 shrink-0 font-bold">{a.label}</dt>
                  <dd className="text-muted-foreground">{a.does}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="ranks" title="Ranks">
            <p>Your rank follows from your total. It adds HP and attack, and most ranks unlock something new.</p>
            {rankUps && (
              <p>
                You rank up with the coins your writing earns, and each rank costs more than the last. The first one is about {Math.round(rankUps.cost / coinsForPost(1500))} good replies. A rank-up shares out the new points in proportion to what the character already has.
              </p>
            )}
            {training && (
              <p>
                <strong>Training</strong> adds {training.value} to one attribute that you choose. It makes a character stronger within their rank, up to its last point, and only a rank-up takes them into the next one. Nothing trained is lost: it all comes along. Every new character starts at the top of {ranks[0]?.rankName}, so their first rank-up comes before any training.
              </p>
            )}
            <div className="relative overflow-x-auto outline-none focus-visible:ring-3 focus-visible:ring-ring/60" tabIndex={0} role="region" aria-label="Ranks table">
              <table className="w-full min-w-2xl text-base">
                <thead>
                  <tr className="border-b text-left text-sm text-muted-foreground">
                    <th className="py-2 font-semibold">Rank</th>
                    <th className="py-2 pl-4 text-right font-semibold">Points</th>
                    <th className="py-2 pl-4 text-right font-semibold">HP</th>
                    <th className="py-2 pl-4 text-right font-semibold">Attack</th>
                    {rankUps && <th className="py-2 pl-4 text-right font-semibold">Coins</th>}
                    <th className="py-2 pl-6 font-semibold">Unlocks</th>
                  </tr>
                </thead>
                <tbody>
                  {ranks.map((r, i) => (
                    <tr key={r.rankName} className="border-b">
                      <td className="py-2.5">
                        <RankBadge rank={r.rankName} />
                      </td>
                      <td className="num py-2.5 pl-4 text-right whitespace-nowrap">{r.maxTotal === null ? `${r.minTotal} and up` : `${r.minTotal} to ${r.maxTotal}`}</td>
                      <td className="num py-2.5 pl-4 text-right whitespace-nowrap">+{r.hpBonus}</td>
                      <td className="num py-2.5 pl-4 text-right whitespace-nowrap">+{r.attackBonus}</td>
                      {rankUps && <td className="num py-2.5 pl-4 text-right whitespace-nowrap">{i === 0 ? "" : priceAtRank(rankUps.cost, ranks[i - 1].order).toLocaleString("en-US")}</td>}
                      <td className="py-2.5 pl-6 leading-snug">{unlocksAt(r.order).join(". ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="scale" title="Scale">
            <p>
              Points say how far a character has come. Their <strong>scale</strong> says what they are. Robin can train for a lifetime and be the best there ever was, and he still cannot punch Superman through a wall. What he can do is bring Kryptonite.
            </p>
            <ol className="sc-ladder space-y-px overflow-hidden rounded-md text-base">
              {[...SCALES].reverse().map((s, i) => (
                <li key={s.key} className="flex items-center gap-4 bg-card px-4 py-3">
                  <ScaleBars scale={toScale(SCALES.length - 1 - i, "mid")} className="shrink-0 text-3xl" />
                  <span>
                    <strong className="text-lg">{s.label}.</strong> {s.does}
                    <span className="block text-muted-foreground">{s.who}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p>
              Each step also has a low, a middle and a high end, for somebody new to it or among the best at it. Inside one step that is only a small edge, and points matter more.
            </p>
            <p>
              <strong>Who decides.</strong> Well-known characters start where the comics have them, and you can choose up to {SCALES[PLAYERS_TOP].label} for anybody else on their sheet, which a moderator reads. If it should be something else later, ask from their page. {listOf(SCALES.slice(PLAYERS_TOP + 1).map((s) => s.label))} are only given by an admin, and whoever has one is not in the ranking.
            </p>

            <h3 className="pt-2 text-2xl">Against somebody bigger</h3>
            <p>One step can be made up for with training. Two cannot.</p>
            <dl className="space-y-2 rounded-md bg-card p-5 text-base">
              <Rule term="One step">{pct(SCALE.half)} of your damage gets through.</Rule>
              <Rule term="Two steps">A plain strike does nothing. {pct(SCALE.tenth)} of an ability gets through, never more than {pct(SCALE.tenthMost)} of their full HP, and a burn or a stun takes no hold.</Rule>
              <Rule term="Three steps or more">Nothing ordinary reaches them.</Rule>
            </dl>
            <p>So do not trade punches. Find a way around the gap, and your hit counts in full, as if the two of you were the same size:</p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>Use what they cannot stand.</strong> Any weakness on their sheet gets through. One particular thing, such as Kryptonite, takes at least {pct(SCALE.weakFloor)} of their full HP, and brings them a step lower for two turns. Something that shuts them down brings them two steps lower.
              </li>
              <li>
                <strong>Prepare.</strong> Once in a fight, give up your turn to get ready. Your guard is up, and your next attack counts in full with {SCALE.plan === 0.5 ? "half" : pct(SCALE.plan)} of your Intelligence added.
              </li>
              <li>
                <strong>Bring an equalizer.</strong> An attack can have <a href="#powers" className="inline-link">Equalizer</a> as its extra. It always gets through, but it costs more and has to cool down.
              </li>
              <li>
                <strong>Spend your leverage.</strong> The smaller you are, the more of it you have: {listOf(SCALES.slice(0, 4).map((s) => `${s.leverage} at ${s.label}`))}. It does not come back during a fight.
              </li>
            </ul>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 rounded-md bg-card p-5 text-base sm:grid-cols-2">
              {[...Object.values(LEVERAGE), SPOTLIGHT, DEFY].map((l) => (
                <Rule key={l.label} term={`${l.label}, ${l.cost}${l === LEVERAGE.gambit ? " or more" : ""}`}>
                  {l.does}
                </Rule>
              ))}
            </dl>
            <p>
              None of this is a button that wins. Against somebody two steps up, one hit takes at most {pct(SCALE.through.specific)} of their full HP with the one thing they cannot stand, and {pct(SCALE.through.pierce)} to {pct(SCALE.through.brilliance)} with most of the rest.
            </p>

            <h3 className="pt-2 text-2xl">Against somebody smaller</h3>
            <p>
              One step up, your hits land harder. Two steps up you could kill them by accident, so each time you choose. <strong>Hold back</strong>, and no hit takes more than {pct(SCALE.quarter)} of their full HP. <strong>Go all out</strong>, and none takes less. Say on their sheet what your character does by themselves. If somebody who never kills goes all out anyway, the moderators see it in their log, and the news desks write about it.
            </p>
            <p>
              <strong>Everywhere the same.</strong> Scale counts in duels, in skirmishes and in boss fights. A Nemesis who is smaller than one of the heroes is ready for them, and counts as the same size against that one. When a fight would be one-sided you are told before it starts, with what you could bring. If the scene calls for it, a moderator can make somebody bigger or smaller for one fight, and the log says why.
            </p>

            <h3 className="pt-2 text-2xl">The ranking</h3>
            <p>
              The <Link className="inline-link" href="/roster">ranking</Link> goes by <strong>might</strong>: your points, doubled for every step above Street and halved below it. So {might(99, 33)} might is a brand new Superman, and it takes a Street character {might(99, 33)} points to stand beside him. There is also a ranking for each step, where you are measured against people of your own size. Beating somebody at least one step bigger is an <strong>upset</strong>, and stays on your record.
            </p>
          </Section>

          <Section id="abilities" title="Abilities">
            <p>
              Up to {RULES.maxActive} attacks or support moves, {RULES.maxPassive} passive and {RULES.maxTravel} travel. Climbing the <a href="#ranks" className="inline-link">ranks</a> makes room for one more attack or support move, and later one more passive.
            </p>
            <p>
              An <strong>attack</strong> hits with one attribute plus its power. Power is its energy cost plus {RULES.powerPerCooldown} for each turn of cooldown, so the big ones have to be paid for.
            </p>
            <p>
              Each one also has a kind of damage, and can have <a href="#powers" className="inline-link">one extra</a>, such as setting somebody on fire.
            </p>
            <p>
              A <strong>support move</strong> <a href="#support" className="inline-link">heals, shields or steps in</a> instead of hitting. It takes one of the same places, so a healer hits with fewer things than a fighter.
            </p>
            <p>
              A <strong>passive</strong> ability adds {RULES.passiveBonus} to one attribute for the whole fight. A <strong>travel</strong> ability is for your writing and changes no numbers.
            </p>
          </Section>

          <Section id="powers" title="Damage types and weaknesses">
            <p>Every attack does one of ten kinds of damage. A basic strike is always kinetic. Durability protects against all of them except mental and magical damage, which Intelligence protects against.</p>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-2 rounded-md bg-card p-5 text-base sm:grid-cols-2">
              {DAMAGE_KEYS.map((k) => (
                <div key={k}>
                  <dt className="font-bold">{DAMAGE[k].label}</dt>
                  <dd className="text-muted-foreground">
                    {DAMAGE[k].does}
                  </dd>
                </div>
              ))}
            </dl>
            <p>
              Every new character is weak to at least one of them, and can have a second weakness on top. Characters from before this keep fighting as they always have, until their player edits the sheet.
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              {(Object.keys(WEAKNESS_KINDS) as WeaknessKind[]).map((k) => (
                <li key={k}>
                  <strong>{WEAKNESS_KINDS[k].label}.</strong> {WEAKNESS_KINDS[k].does}
                  {k === "drawback" && ` ${Object.values(DRAWBACKS).map((d) => `${d.label}: ${d.does.charAt(0).toLowerCase()}${d.does.slice(1)}`).join(" ")}`}
                </li>
              ))}
            </ul>
            <p>
              Several weaknesses can meet in one hit, and it never does more than {RULES.maxAmplify === 2 ? "twice" : `${RULES.maxAmplify} times`} as much. A character can change weaknesses once after they are approved, and a moderator has to agree.
            </p>
            <p>
              A minor resistance takes {RULES.minorResistance * 100}% off one kind of damage. Every sheet may have one for free. The{" "}
              <Link className="inline-link" href="/shop">
                shop
              </Link>{" "}
              sells a second, or raises your only one to major, for {RULES.majorResistance * 100}%. Nobody can resist what they are weak to.
            </p>
            <p>
              Powers and resistances are either innate or from gear. Being shut down by something, as a Green Lantern is by yellow, turns off the ones from gear and leaves the rest alone.
            </p>
            <h3 className="pt-2 text-2xl">One extra for each attack</h3>
            <p>An attack can do one more thing besides damage. Most cost some energy on top, which adds nothing to the hit itself.</p>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-2 rounded-md bg-card p-5 text-base sm:grid-cols-2">
              {EXTRA_KEYS.map((k) => {
                const e = extraOf(k)!;
                return (
                  <div key={k}>
                    <dt className="font-bold">{e.label}</dt>
                    <dd className="text-muted-foreground">
                      {e.does} {e.only && `${listOf(e.only.map((t, i) => (i === 0 ? DAMAGE[t].label : DAMAGE[t].label.toLowerCase())))} attacks only. `}
                      {e.price(0) > 0 ? `${e.price(0)} more energy` : e.price(100) > 0 ? `${e.price(100)}% more energy` : "No extra energy"}
                      {e.minCooldown && `, and a cooldown of at least ${e.minCooldown}`}.
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p>Nobody can lose two turns in a row. Whoever has just lost one is safe until they have moved.</p>
            <h3 className="pt-2 text-2xl">Immunity</h3>
            <p>
              Being untouched by a kind of damage is rare, and never for sale. Ask from your character’s page. Two moderators have to agree, it costs one more weakness and one of your passive abilities, and at most one in ten characters can have one. Nobody can be immune to kinetic damage. Everyone who has one is on the{" "}
              <Link className="inline-link" href="/registry">
                immunity registry
              </Link>
              .
            </p>
          </Section>

          <Section id="support" title="Support moves">
            <p>
              A support move is an ability that keeps people standing. How strong it is comes from the sheet, as with an attack: one attribute plus its power, and then the share that goes with what it does. Nobody writes a number of their own, and the sheet shows you the result while you build it.
            </p>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 rounded-md bg-card p-5 text-base sm:grid-cols-2">
              {SUPPORT_KINDS.map((k) => (
                <div key={k}>
                  <dt className="font-bold">{SUPPORT[k].label}</dt>
                  <dd className="text-muted-foreground">{SUPPORT[k].does}</dd>
                </div>
              ))}
            </dl>
            <p>
              <strong>Who it is for.</strong> You choose that on the sheet: {new Intl.ListFormat("en-GB", { type: "disjunction" }).format(REACH_KEYS.map((k) => REACH[k].for))}. The more people it reaches, the less each of them gets. In a fight of one against one, every support move is for yourself, and the ones that need somebody else cannot be used.
            </p>
            <p>A support move can also have one extra, for some more energy.</p>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 rounded-md bg-card p-5 text-base sm:grid-cols-2">
              {TWIST_KEYS.map((k) => (
                <div key={k}>
                  <dt className="font-bold">{TWISTS[k].label}</dt>
                  <dd className="text-muted-foreground">
                    {TWISTS[k].does} {TWISTS[k].price} more energy, for {listOf(TWISTS[k].for.map((kind) => SUPPORT[kind].label.toLowerCase()))}.
                  </dd>
                </div>
              ))}
            </dl>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>A shield takes damage before HP does. A new one only replaces an old one when it is stronger, so shields do not pile up.</li>
              <li>
                <strong>Blessed</strong> makes all healing a quarter stronger. <strong>Necrotic</strong> cuts it in half, and <strong>Cursed</strong> stops it. The last two are extras on attacks, and a cleanse takes them away.
              </li>
              <li>Nobody gets more HP than they started with, and a health pack follows the same rules as any other healing.</li>
              <li>A move that would do nothing cannot be used, so you never lose your energy to one.</li>
            </ul>
          </Section>

          <Section id="fights" title="Fights">
            <p>Challenge someone from a thread you both have a character in. Nothing happens until they accept, and either side can yield.</p>
            <p>The faster character goes first. On your turn you write what happens and pick one of these:</p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>Strike</strong> with Strength or Combat, whichever is higher.
              </li>
              <li>
                <strong>Use an attack or a support move</strong> from your sheet, if you have the energy and it is off cooldown.
              </li>
              <li>
                <strong>Defend</strong>, which multiplies your guard by {RULES.defendMultiplier} until your next turn and restores {RULES.defendRestore * 100}% of your energy.
              </li>
              <li>
                <strong>Use an item</strong> from your inventory.
              </li>
              <li>
                <strong>Prepare</strong>, once in a fight, against somebody <a href="#scale" className="inline-link">bigger than you</a>.
              </li>
            </ul>
            <div className="rounded-md bg-card p-5 text-base">
              <p className="num text-xl font-bold">Damage = attack × weaknesses and resistances − guard, and never less than 1</p>
              <p className="mt-1">
                When one of you is bigger than the other, <a href="#scale" className="inline-link">scale</a> comes after that.
              </p>
              <dl className="mt-3 space-y-2">
                <div>
                  <dt className="font-bold">Attack</dt>
                  <dd className="text-muted-foreground">Your attribute, plus your rank’s attack bonus, plus ability power, plus your Speed lead divided by {RULES.speedEdgeDivisor}.</dd>
                </div>
                <div>
                  <dt className="font-bold">Guard</dt>
                  <dd className="text-muted-foreground">
                    Their Durability divided by {RULES.guardDivisor}, or their Intelligence against telepathy and magic
                    {RULES.rankHpInGuard && ", plus their rank’s HP bonus"}, less your Intelligence divided by {RULES.openingDivisor}.
                  </dd>
                </div>
                <div>
                  <dt className="font-bold">HP</dt>
                  <dd className="text-muted-foreground">
                    Durability times {RULES.hpPerDurability}, plus your rank’s HP bonus. Your Energy attribute is your energy pool.
                  </dd>
                </div>
              </dl>
            </div>
            <p>There are no dice. Every turn’s working is printed in the thread for both sides to check. A fight that is still going after {RULES.maxRounds} rounds goes to whoever has more of their HP left.</p>
          </Section>

          <Section id="skirmishes" title="Skirmishes">
            <p>
              A{" "}
              <Link className="inline-link" href="/skirmishes">
                skirmish
              </Link>{" "}
              is team against team, with up to {SKIRMISH.most} on each side. It happens in a thread, new or one you are already writing in, and every move can carry a piece of the story. The numbers are the same as in any other fight.
            </p>
            <p>
              <strong>Getting people together.</strong> Whoever opens it names the sides, and decides whether anybody can join or only the people they ask. You bring one character you play, and NPCs of yours to fill places. Everybody you bring stands on the same side. It begins when the one who opened it says so, or by itself once everybody has said they are ready.
            </p>
            <div className="rounded-md bg-card p-5 text-base">
              <p className="text-xl font-bold">How a round goes</p>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>The side with the fastest person on it opens every round.</li>
                <li>
                  <strong>The sides take turns, one move at a time.</strong> Anybody on your side who has not moved this round can take it, so whoever is online goes first and nobody waits for one person.
                </li>
                <li>The round is over when everybody has moved. What burns, bleeds or heals counts at the start of each person’s own move.</li>
              </ol>
              <p className="mt-3 text-muted-foreground">If there is a clock, each move has a set time. When it runs out, everybody on that side who still had to move guards. Somebody who misses {SKIRMISH.misses} in a row is down.</p>
            </div>
            <p>
              Besides everything from an ordinary fight, anybody can <strong>cover</strong> somebody on their side and take the next hit for them, and hand a health pack to somebody else. With friendly fire on, you can hit your own side too. Whoever is down can be brought back by a revive, once. Whoever gives up is out.
            </p>
            <p>
              <strong>Winning.</strong> A side wins when nobody on the other one is left standing. When the rounds run out first, it goes to whoever has more of their HP left. If both sides go quiet, nobody wins.
            </p>
            <p>
              <strong>What it pays.</strong> Everybody on the winning side gets {SKIRMISH.coins} coins for every player who took part, so {winPay(4, 10)} coins after two against two, and {winPay(8, 10)} after four against four. NPCs fight, but they do not add to it. A fight that is over before round {SKIRMISH.fullFrom} pays less, and beating the same people pays once in {SKIRMISH.days} days. Losing costs nothing. Wins and losses in skirmishes are counted on their own, on the character and on your profile.
            </p>
          </Section>

          <Section id="boss-fights" title="Boss fights">
            <p>
              In a boss fight, two to five characters stand against one enemy, and another player plays that enemy. Everybody can have one <strong>Nemesis</strong>: a character you play, or one of your NPCs. Choose yours on the{" "}
              <Link className="inline-link" href="/nemesis">
                Nemesis page
              </Link>
              .
            </p>
            <p>
              <strong>The threat file.</strong> Before the first fight you write down how they fight and how they can be stopped. A moderator reads it. It never makes anybody stronger: a Nemesis fights with their own sheet, and only their HP grows with the number of heroes. An Elite faces up to {TIERS.ELITE.heroes} heroes, a Boss up to {TIERS.BOSS.heroes}.
            </p>
            <p>
              <strong>Joining.</strong> A boss fight is a thread. Read what you are up against, choose one character, and you are in. NPCs cannot join, and neither can the player of the Nemesis. The fight begins when they say so, with at least {BOSS.heroesMin} heroes. You can also just watch, and be told how it goes.
            </p>
            <div className="rounded-md bg-card p-5 text-base">
              <p className="text-xl font-bold">How a round goes</p>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>
                  <strong>The heroes move</strong>, in whatever order they like. Besides everything from an ordinary fight, you can cover somebody, help somebody up, work on an objective, or answer a riddle. Support moves work here too, and healing counts for more than damage does when the coins are shared.
                </li>
                <li>
                  <strong>The Nemesis may answer</strong> after each of you, with a legendary attack. Those cost points, and there are only a few each round.
                </li>
                <li>
                  <strong>The Nemesis takes a turn.</strong> Their biggest attack hits everybody, but it is announced a turn ahead. Do {BOSS.breaks * 100}% of their HP in damage before then and it never lands. A hit on a weak point counts twice.
                </li>
              </ol>
              <p className="mt-3 text-muted-foreground">Each side has a set time for its turn, often a day. Whoever misses it only guards, so nobody is stuck waiting. If a side misses it twice in a row, the fight ends.</p>
            </div>
            <p>
              <strong>Winning.</strong> Taking the last of their HP always works, and every Nemesis has one or two other ways to be stopped: taking their plan apart, holding out, breaking a weak point, or solving their riddle. The Nemesis wins when nobody is left standing, or after {BOSS.lastRound} rounds. They can also slip away, and then nobody wins.
            </p>
            <p>
              <strong>Phases and arenas.</strong> A Nemesis can change as the fight goes on, and hit harder once it passes their breaking point. The place matters as well, and whatever it does, it does to both sides.
            </p>
            <p>
              <strong>What you take home.</strong> Stopping an Elite is worth about {PAY.ELITE.hero} coins for each hero, and a Boss about {PAY.BOSS.hero}. Half is shared by how often you moved, the other half by what your moves did, and whoever did the most gets extra. A Nemesis who wins earns up to {PAY.BOSS.nemesis}. A fight of fewer than {PAY.fullFrom} rounds pays less, and the same two players are paid for the same match-up once in {PAY.days} days. There are trophies for your profile, each with a card frame, and a finished fight becomes part of the{" "}
              <Link className="inline-link" href="/timeline">
                Time Stream
              </Link>
              . Nobody loses anything on their sheet, and your record of wins and losses stays as it was.
            </p>
          </Section>

          <Section id="posting" title="Posting">
            <p>What you write goes up straight away, in threads and in fights, and so does every edit. Only four things wait for a moderator: a character’s sheet, an immunity, a threat file, and an event for the Time Stream.</p>
            <p>
              The buttons above the writing box add bold, italics, colour, size, fonts and pictures, and put words on the left, in the middle or on the right. You can save the colours you use most, one for each character’s speech for example. Colours are adjusted slightly so they can be read on every background. There are {FONTS.length - PAID_FONTS.length} fonts to start with and more in the{" "}
              <Link className="inline-link" href="/shop#fonts">
                shop
              </Link>
              .
            </p>
            <p>
              What you write is saved to your account as you go, with titles, edits and character sheets, so you can start on your phone and finish on a computer. Look for the word <strong>Saved</strong> under the box. Nobody else can see it, and it is kept for {DRAFT_DAYS} days.
            </p>
            <p>A moderator can still remove a post afterwards, or send it back to you. A post that was sent back is hidden from everyone else, and the comment says what to change. Save your edit and it is up again. Moderators can also show that comment to the whole thread when it matters to everyone.</p>
            <p>
              <Link className="inline-link" href="/threads/tracker">
                Your threads
              </Link>{" "}
              shows every story your characters are in and whose turn it is. It is your turn when somebody else has written in character since you did, and out-of-character posts do not count. If somebody has kept you waiting for {NUDGE.afterDays} days you can ask them to go on, once every {NUDGE.restDays} days. A character who is done with a scene can step out, and then nobody waits for them.
            </p>
            <p>
              <strong>Whoever starts a thread can end it.</strong> The button is next to the thread. Choose <strong>The end</strong> or <strong>To be continued</strong>, and leave a few last words if you like. Everybody in it is told, and nobody can post there any more. You can unlock it again for {REOPEN_HOURS} hours, and after that only a moderator can. A story that is to be continued can go on in a new thread, and the two are linked. Nobody can close a thread in the middle of a fight.
            </p>
            <p>A thread nobody answers within seven days locks by itself, and its author is told. They can unlock it whenever they like.</p>
          </Section>

          <Section id="timeline" title="The Time Stream">
            <p>
              The{" "}
              <Link className="inline-link" href="/timeline">
                Time Stream
              </Link>{" "}
              is the history of this world, and the players write it. It starts with five eras and nothing in them. What happened in DC’s own comics did not happen here until somebody writes that it did, in their own way.
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>Add an event</strong> from the Time Stream, or switch on <strong>Place on timeline</strong> when you start a thread. Choose the era and what it comes after. You can link characters of yours, a team, the thread it happened in and the event that caused it.
              </li>
              <li>A moderator reads each event before everybody sees it. If you change it later, it goes back to them.</li>
              <li>The years of an era are a label. Write “late winter, Year 6” if you like, and nobody will do the sums.</li>
              <li>
                A gold star is a <strong>Fixed Point</strong>: something that always happened. Moderators set them, only rarely, and your own events have to agree with them.
              </li>
              <li>The last era is Now, the present that threads are written in. That one never changes.</li>
            </ul>
            <p>It is all story. An event never changes anybody’s attributes, cards, claims or fights.</p>
          </Section>

          <Section id="atlas" title="The Atlas">
            <p>
              Every phone leaves a light, and the{" "}
              <Link className="inline-link" href="/maps">
                Atlas
              </Link>{" "}
              is where all of them show: Earth, and the cities, islands and worlds you can go into from there. Everybody can see where everybody is.
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>Put your character on the map</strong> from their page, or from the Atlas. Say where they are, where they live, or that they are on the way. Somebody you have not placed is off the grid, and that is fine.
              </li>
              <li>Nobody is moved without you. When you answer in a thread that is set somewhere else, you are asked once whether they are there now. Posting where they already are keeps their light fresh.</li>
              <li>A light that has not moved for {ATLAS.staleDays} days dims, and says when they were last seen.</li>
              <li>
                <strong>Places belong to whoever is there.</strong> A team holds one when it has clearly more people in it than the next team. Too close to call is disputed.
              </li>
              <li>Threads, boss fights, events and comics show where they are set. Say where when you start one, or leave it at the board’s own place.</li>
              <li>
                <strong>Add an address</strong> of your own, such as a hideout or a café. A moderator looks at it first. Once you have {ATLAS.trustedPosts} posts on the forum, yours go up at once.
              </li>
              <li>Pull the years back at the bottom of a map to see what happened there before.</li>
            </ul>
            <p>It is all story. Where somebody is never changes a fight, and nobody has to be in the same place to start one.</p>
          </Section>

          <Section id="comics" title="Comics">
            <p>
              Any thread you wrote in can become an issue of a comic, and the{" "}
              <Link className="inline-link" href="/rack">
                comic rack
              </Link>{" "}
              is where all of them stand. The thread stays as it is. Skepseis Comics only prints it.
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                Press <strong>Turn it into a comic</strong> on a thread, or start with a{" "}
                <Link className="inline-link" href="/comics/runs/new">
                  new comic
                </Link>
                . An issue holds up to {COMICS.words.toLocaleString("en-US")} words, and one of an annual twice that. A thread can be in one comic at a time.
              </li>
              <li>
                <strong>What you write turns into panels.</strong> “Speech” goes into a balloon, *thoughts* into a cloud, and (whispers) into a balloon with a dotted line. !!SCREAMS!! burst, and [KRAKOOM!] is drawn right across the panel. ((Notes to each other)) stay out of the comic. Everything else becomes a caption, so any post works the way it is. The Interior Studio decides how the pages look.
              </li>
              <li>
                A moderator reads a comic before it is out. Once you have {COMICS.trustedPosts} posts, yours go out straight away, and so do your covers and other pictures. A comic that is sent back takes that trust away until you have written {COMICS.trustedPosts} more.
              </li>
              <li>
                <strong>The Comic Code</strong> says who a comic is for: {Object.values(RATINGS).map((r) => r.name).join(", ")}. The rule stays the same for all of them: nothing explicit, on any page. {RATINGS.ADULTS_ONLY.name} is for the darkest themes, and asks readers whether they are 18 before it opens.
              </li>
              <li>
                <strong>Letters.</strong> Readers can write to a comic, and its maker chooses which letters to print and answers them. If a letter is not decent, report it.
              </li>
              <li>
                <strong>No-Prizes.</strong> Did you find a mistake in a story? Report it on the page of the comic, up to {COMICS.noPrizesPerMonth} times a month. If a moderator agrees, you win an envelope with nothing in it, a badge and {COMICS.prize} coins.
              </li>
              <li>
                Everybody has one vote a month for the best cover, and one for the best letter. The winners get {COMICS.prize} coins and a badge, and the cover is on the front page for a month.
              </li>
              <li>A comic you delete can come back for {COMICS.restoreDays} days.</li>
            </ul>
            <p>
              Reading, making and collecting comics is free. The shop has four extra finishes for foil and hologram covers. A comic never changes anybody’s attributes, cards, claims or fights.
            </p>
          </Section>

          <Section id="phone" title="The phone">
            <p>
              Every approved character carries a phone, and the button at the top of the forum opens yours. It is part of the story: the characters post and write to each other there, not their players. If you play more than one, switch between them at the top of the home screen. Each has their own handle, followers and messages.
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>Pulse</strong> is where everybody posts. A post can hold {LIMITS.post} characters, up to {LIMITS.images} pictures, a poll, and a thread or an event from the Time Stream. It goes up straight away. Moderators can take down what should not be there, and the comment says why.
              </li>
              <li>
                <strong>Stories</strong> are gone after 24 hours. Replying to one sends a private message. Posts and stories can be for everybody or only for friends, who are people that follow each other.
              </li>
              <li>
                <strong>Messages</strong> are between two characters, or in a group of up to {GROUP.max}. You can correct what you wrote for as long as you like, and it says so. Taking a message back leaves a note that there was one.
              </li>
              <li>Turning a chat with two into a group lets the new people read what was said before. The phone warns you first.</li>
              <li>Swipe a card on the home screen to either side and it is gone until something new comes in. With a mouse, press the cross on it. The chat stays in Messages, and stays unread if it was.</li>
              <li>The three news desks are run by the staff, and report on new stories, fights and Fixed Points by themselves.</li>
              <li>
                <strong>Your phone, your look.</strong> Choose a handle, a wallpaper and a colour in its settings, or get a different phone from the{" "}
                <Link className="inline-link" href="/shop#phones">
                  shop
                </Link>
                .
              </li>
            </ul>
            <p>
              The rules of the forum hold on the phone as well, in private messages too. If something is wrong, hold or right-click a message and report it, or use the three dots on a post. Moderators cannot open anybody’s messages. They only see the ones in a report, exactly as they were when it was sent in. You can also block a player, and then none of your characters see or hear from theirs.
            </p>
            <p>When a character is dropped, their phone goes dark and their handle is free again. Nothing on a phone changes attributes, cards, claims or fights, and it does not earn coins.</p>
          </Section>

          <Section id="coins" title="Coins">
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <span className="num font-bold">{REWARDS.characterApproved}</span> when a character is first approved
              </li>
              <li>
                <span className="num font-bold">{REWARDS.postApproved}</span> for each post
              </li>
              <li>
                <span className="num font-bold">{WRITING_PAY.coins}</span> more for every {WRITING_PAY.every} characters in it, so longer posts earn more. A reply of 1,500 characters earns {coinsForPost(1500)} in all, and a solo of 4,000 earns {coinsForPost(4000)}. One post is paid for up to {WRITING_PAY.longest.toLocaleString("en-US")} characters. Formatting and pictures do not count, and an edit pays for what it adds
              </li>
              <li>
                <span className="num font-bold">{REWARDS.threadMilestone}</span> to a thread’s author when it reaches {MILESTONE_REPLIES} replies
              </li>
              <li>
                <span className="num font-bold">{REWARDS.invited}</span> for everybody who joins our Discord server with your invite link, once for each person. Type <strong>/invite link</strong> there to get yours, and connect your account with <strong>/link</strong> so that the coins can reach you
              </li>
            </ul>
            <p>
              Spend them in the{" "}
              <Link className="inline-link" href="/shop">
                shop
              </Link>{" "}
              on ranks, training, canon slots, OC tokens, resistances, fight supplies, looks, card decorations, fonts, comic covers, your own banner and animated scenes for your profile.
            </p>
            <p>
              <strong>Returning things.</strong> Your profile lists everything you bought, and most of it can go back. For {REFUNDS.fullDays} days you get all your coins back, up to {REFUNDS.fullTimes} times in {REFUNDS.everyDays} days. After that you get half. What you used up stays used: a health pack from a fight, a token that became a character, or a rank that has been in a fight since.
            </p>
            <p>
              <strong>Coins stay with the writing.</strong> If you delete a post, the coins it earned go back. If you make it shorter, the difference goes back, and if a moderator sends it back, its coins for writing wait until it is up again. If you have spent them already, your balance goes below zero, and what you earn next pays that off first. The same goes for the {REWARDS.characterApproved} coins for a character you give up without a single post.
            </p>
            <p>
              The rest of how your profile looks is free: a colour, name effects, frames and patterns, all on the{" "}
              <Link className="inline-link" href="/settings/profile">
                customize page
              </Link>
              .
            </p>
          </Section>

          <Section id="boosting" title="Boosting">
            <p>
              Whoever boosts our Discord server gets a thank-you here: gold pieces for their characters’ cards, room for more characters, {WELCOME_COINS.toLocaleString("en-US")} coins the first time and {tierInfo(1).stipend} or more every month. It works by itself once your{" "}
              <Link className="inline-link" href="/settings#discord">
                Discord account is connected
              </Link>
              .
            </p>
            <p>
              None of it makes a character stronger, and no rule bends for it. Moderators read a booster’s sheet sooner, not more kindly. {switches.anyCoins ? "" : "Coins that came with a boost buy looks and places for characters, never ranks, training, resistances or healing. "}When a boost ends, its perks stay for {GRACE_DAYS} more days.
            </p>
            <p>
              <Link className="inline-link" href="/boost">
                Everything a boost brings, and what it never will
              </Link>
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
