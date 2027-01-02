import { ButtonStyle, ChannelType } from "discord.js";
import { ATLAS } from "../atlas/rules";
import { getRanks, MILESTONE_REPLIES, REWARDS } from "../economy";
import { coinsForPost, WRITING_PAY } from "../writing-coins";
import { GRACE_DAYS, tierInfo, WELCOME_COINS } from "../boosters/perks";
import { readSwitches, topTier } from "../boosters/state";
import { COMICS } from "../comics/kinds";
import { DAMAGE } from "../powers";
import { TIERS } from "../nemesis/file";
import { PAY } from "../nemesis/pay";
import { NPC } from "../npcs/limits";
import { REFUNDS } from "../refunds";
import { RULES } from "../rules";
import { SKIRMISH } from "../skirmish/rules";
import { siteUrl } from "../site-url";
import { MOST_TEAMS } from "../teams";
import { button, COLOR, embed, link, row, type Card } from "./cards";
import { forumRole, getSettings, guild, roomNamed } from "./home";
import { artFor } from "./menus";
import { clip, plain } from "./text";

/** The server's rules, which staff can reword with /setup rules, and a guide to how everything works. */

/** Where people post a writing sample. On our own server it is this channel, whatever it is called. Anywhere else it goes by name. */
const TRYOUTS = "1588044586604036138";
const tryouts = () => (guild()!.channels.cache.has(TRYOUTS) ? `<#${TRYOUTS}>` : room("tryouts", "tryout", "rp-samples", "writing-samples", "auditions"));

export const rulesText = () => `1. **18+ only.** You must be 18 or older to be in this server or on the website. No exceptions.
2. **Be decent.** No slurs, harassment or hate. Keep the villainy in the story.
3. **Roleplay on the website, not here.** Only what happens there counts for claims, coins and fights.
4. **Play your own characters.** Don't decide what someone else's character does, feels or survives.
5. **Try out for your first two canons.** Post a writing sample in ${tryouts()} before you submit. It can be denied for weak writing, being out of character or using AI. Once two are accepted, you can skip this.
6. **Same character, more than one person?** Everyone gets 48 hours to post a tryout from the prompt, and the best one gets the part.
7. **Talk before the big moments.** Agree on deaths, disasters and huge reveals before you write them.
8. **No explicit content anywhere.** 18+ is about who can join, not what you can post.
9. **Hide spoilers** for anything less than two weeks old. Put two bars on each side, ||like this||.
10. **Mods have the last word.** If you disagree, message one of them privately.`;

export const rulesCard = (): Card => ({
  embeds: [embed(`The rules of ${plain(guild()!.name)}`, COLOR.blue).setDescription(clip(getSettings().rules || rulesText(), 4000)).setImage(artFor("rules"))],
  components: [row(button("guide:tell:new", "How this place works").setEmoji("🧭"), link("/rules", "How the game works"))],
});

/** A channel by name as something to press, or just its name in bold if the server has none. */
const room = (...names: string[]) => {
  const found = roomNamed(names, ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum);
  return found ? `<#${found.id}>` : `**${names[0]}**`;
};
const page = (href: string, words: string) => `[${words}](${siteUrl()}${href})`;

type Topic = { label: string; emoji: string; words: () => string | Promise<string>; links?: [href: string, label: string][] };

export const TOPICS = {
  new: {
    label: "New here",
    emoji: "👋",
    words: () => `The story is written on ${page("/", "our website")}. This server is for talking, planning and pings. Both are **18+ only**.

1. Make your account on the website. You can read everything straight away, so press **Skip for now** if you only want to look around.
2. Type \`/link\` in ${room("ask-the-bot")}. Then I know who you are, you get the ${plain(forumRole(guild()!)?.name ?? "Player")} role, and I can tell you when something needs you.
3. Pick your teams and your name color in ${room("pick-your-roles", "roles", "self-roles")}, or type \`/roles\`.
4. Say hi in ${room("introductions")}.
5. Want to play? Press **Making a character** below.`,
    links: [["/register", "Join the forum"]],
  },
  characters: {
    label: "Making a character",
    emoji: "🎭",
    words: async () => `You need an approved character to write in the story and to fight.

1. Type \`/claims\` to see who is taken, or look at ${page("/roster", "the roster")}. Nobody in mind? \`/wanted list\` shows who people are hoping for.
2. Open ${page("/characters/new", "the character form")} and choose somebody from DC, or an original of your own.
3. Write who they are, and share ${(await getRanks())[0]?.maxTotal ?? 99} points between six attributes.
4. Add up to ${RULES.maxActive} attacks, ${RULES.maxPassive} passives and ${RULES.maxTravel} way to travel. Higher ranks make room for more.
5. Choose what hurts them most, and one thing they shrug off.
6. Send it in. A moderator approves it, or tells you what to change.

You have room for ${RULES.canonFree} characters from DC and ${RULES.originalFree} original of your own, for free. The shop sells ${RULES.canonMax - RULES.canonFree} more canon slots, and an OC token for each extra original.

**Tryouts:** your first ${RULES.canonTryouts} from DC need a writing sample in ${tryouts()} before you send the sheet in. If several people want the same character, everybody gets 48 hours to try out, and the best one gets the part.

Each character can have a main team and up to ${MOST_TEAMS - 1} sub-teams. Change them on their page whenever you like, and I hand you the roles.`,
    links: [["/characters/new", "Make a character"], ["/factions", "See the teams"]],
  },
  npcs: {
    label: "NPCs",
    emoji: "🎩",
    words: () => `An NPC is supporting cast for your stories: a butler, an informant, a villain's right hand. Once you have an approved character, you can ${page("/characters/new?npc=1", `make up to ${NPC.each}`)}.

- They have a sheet and a card like anybody. They can post in threads, fight, join teams and be part of the Time Stream.
- They can be half as strong as your strongest character, and never more than ${NPC.most} points.
- They have no phone, no place in the ranking and no immunity, and they cannot rank up or train. Fights against them do not count as wins or losses.
- A moderator reads a new one first. After ${NPC.trustedPosts} approved posts of yours, new ones go up at once, and edits always do.
- Deleted one by mistake? You can bring them back for ${NPC.restoreDays} days.

Staff can make NPCs for the whole forum too. Anybody can write and fight as those.`,
    links: [["/me/npcs", "Your NPCs"], ["/rules#npcs", "How it works"]],
  },
  powers: {
    label: "Powers and weaknesses",
    emoji: "🧬",
    words: () => `Every attack does one kind of damage, and every character is weak to at least one.

**Damage types:** ${Object.values(DAMAGE).map((d) => `${d.emoji} ${d.label}`).join(", ")}.

- **Weak to a type?** It does ${Math.round((RULES.broadWeakness - 1) * 100)}% more. Weak to one particular thing, like Kryptonite? ${Math.round((RULES.specificWeakness - 1) * 100)}% more.
- **Shut down by something?** It gets past anything that comes from gear, like yellow does to a Lantern's ring, and switches the gear off for a turn.
- **Resistance** works the other way. One is free on every sheet, and the shop sells more.
- **Each attack can have one extra**, such as burning, stunning or piercing.
- **Support moves** heal, shield or protect instead of hurting. They take the same places on a sheet as attacks.
- **Telepathy and magic** are kept out by Intelligence. Everything else is kept out by Durability.
- **Immunity** is rare, never for sale, and two moderators have to agree. \`/immunity list\` shows who has one.

Characters from before this keep working. To give yours a type and a weakness, edit the sheet on the website.`,
    links: [["/rules#powers", "All the details"], ["/registry", "Immunity registry"]],
  },
  partner: {
    label: "Finding a partner",
    emoji: "🧵",
    words: () => `Every story needs somebody to answer it.

- Pitch an idea in ${room("plotting")}, or answer somebody else's.
- Join a thread from ${room("open-scenes")}. Those are open to everyone.
- Hoping somebody will play a certain character? \`/wanted add\` puts them on the list, and I message you when they are claimed.
- Look at people's roles. They show time zones and how often somebody writes.
- What you post is up straight away. Only character sheets, threat files, first comics and events for the Time Stream wait for a moderator.
- Your writing is saved as you go, so you can start on your phone and finish on a computer.
- Every character can have their own look around their posts, with colors, a ring, a picture and fonts. Choose **Design their card** on their page.

- **Whose turn is it?** ${page("/threads/tracker", "Your threads")} keeps track of it for every character, and so does \`/forum turns\`.
- You can close a thread that you started, with **The end** or **To be continued** and a few last words.

Once you agree, start the thread on ${page("/boards", "the website")}. If it goes quiet, \`/bump\` puts it back in front of people.`,
    links: [["/boards", "See the boards"]],
  },
  timeline: {
    label: "The Time Stream",
    emoji: "⏳",
    words: () => `${page("/timeline", "The Time Stream")} is the history of this world, and you are the ones writing it. It starts empty: nothing from the comics happened here until somebody writes that it did.

- \`/timeline add\` puts an event into history. Say when, and what it comes after. On the website you can also add your characters, a thread and what caused it.
- A moderator reads it first, then everybody sees it.
- A ⭐ is a **Fixed Point**. It always happened, so everything else has to agree with it. Staff set those.
- \`/timeline now\` tells you where history stands, and \`/timeline era\` shows one part of it.

It is all story. An event never changes anybody's stats, claims or fights.`,
    links: [["/timeline", "Open the Time Stream"], ["/rules#timeline", "How it works"]],
  },
  atlas: {
    label: "The Atlas",
    emoji: "🗺️",
    words: () => `Every phone leaves a light. ${page("/maps", "The Atlas")} shows all of them: Earth, and the cities and worlds you can go into from there.

- \`/atlas move\` says where your character is. You can also do it on their page, or on the map itself.
- \`/atlas where\` finds somebody, and \`/atlas place\` tells you who is in a place and what goes on there.
- \`/atlas now\` lists what is happening on the map.
- Nobody is moved without you. Answer in a thread that is set somewhere else, and the website asks whether your character is there now.
- A team holds a place when it clearly has the most people there.
- Know a good hideout? Add its address to the map. A moderator looks at it first, until you have ${ATLAS.trustedPosts} posts.

It is all story. Where somebody is never changes a fight.`,
    links: [["/maps", "Open the Atlas"], ["/rules#atlas", "How it works"]],
  },
  comics: {
    label: "Comics",
    emoji: "📚",
    words: () => `Any thread you wrote in can become a comic. ${page("/rack", "The comic rack")} is where they all stand.

- **Make one:** open a thread and press **Turn it into a comic**, or start from ${page("/comics/runs/new", "a new comic")}. Each thread is one issue.
- **The Cover Studio** draws the cover: logos, art, colors, paper, and extra covers in foil.
- **The Interior Studio** decides how the pages look: grids, balloons, captions, a splash page, a letters page and ads.
- A moderator reads your first comics. After ${COMICS.trustedPosts} posts you can put them out yourself. New pictures work the same way.
- **Reading:** follow a comic, and I message you when the next issue is out. Write to its letters page, and the maker can answer in print.
- **Found a mistake in a story?** Report it. If you are right, you win a **No-Prize**: an envelope with nothing in it, a badge, and ${COMICS.prize} coins.
- Vote once a month for the best cover and the best letter.

Here, \`/comics new\` shows what just came in, and \`/comics mine\` is your own Long Box. A comic never changes anybody's stats, claims or fights.`,
    links: [["/rack", "Open the comic rack"], ["/rules#comics", "How it works"]],
  },
  phone: {
    label: "The phone",
    emoji: "📱",
    words: () => `Every approved character carries a phone. ${page("/phone", "Pick yours up")} with the phone button at the top of the website.

- **Pulse** is where characters post, like, follow each other and run polls. A status is gone after 24 hours.
- **Messages** are private, between characters, one to one or in a group of up to 15. You can fix or take back what you sent.
- **Too much on the home screen?** Swipe a card away. It comes back when something new happens.
- **You play several characters?** Switch at the top of the phone. Each has their own handle, followers and messages.
- **Make it yours** in its settings: the handle, a wallpaper, a color, and phones from the shop.
- \`/pulse recent\` shows the latest posts here, and \`/pulse profile\` looks somebody up.

What happens on a phone is part of the story, and the rules hold there too. Moderators only read a private message when somebody in the chat reports it.`,
    links: [["/phone", "Open your phone"], ["/rules#phone", "How it works"]],
  },
  fights: {
    label: "Fights and coins",
    emoji: "⚔️",
    words: () => `Fights happen inside a thread, between two characters who are both in it.

- Challenge somebody with \`/combat start\`, or from the thread's page. Nothing happens until they accept.
- Take your turn with \`/combat show\`. There are no dice: every button says exactly what it will do.
- You win when the other side runs out of HP, or yields.

**Size matters.** Everybody has a scale, from Civilian up to Abstract. Two steps up, a plain punch does nothing at all, so bring what they are weak to, prepare, or spend your leverage. ${page("/rules#scale", "How scales work")}.

**Team against team?** That is a skirmish, with up to ${SKIRMISH.most} on each side. Anybody on your side can take the next move, so nobody waits for one person, and support moves keep the others standing. ${page("/skirmishes", "Pick a side")} or open one yourself. \`/combat skirmishes\` shows who still needs people. Everybody who wins gets ${SKIRMISH.coins} coins for each player who took part.

**Coins** come from playing: ${REWARDS.characterApproved} for an approved character, ${REWARDS.postApproved} for each post plus ${WRITING_PAY.coins} for every ${WRITING_PAY.every} characters in it, and ${REWARDS.threadMilestone} when a thread you started reaches ${MILESTONE_REPLIES} replies. Everybody who joins this server with your \`/invite link\` brings you ${REWARDS.invited} more. A reply of 1,500 characters earns ${coinsForPost(1500)}.

Spend them in \`/shop\`: rank your character up, train them, or make them look good. Each rank costs more than the last. Changed your mind? Your profile on the website lists what you bought, and for ${REFUNDS.fullDays} days you get everything back.

Coins stay with the writing. Delete a post, and what it earned goes back too.`,
    links: [["/rules#fights", "How the numbers work"], ["/skirmishes", "Skirmishes"], ["/shop", "Open the shop"]],
  },
  bosses: {
    label: "Boss fights",
    emoji: "👹",
    words: () => `Several heroes against one enemy, and another player plays that enemy. An Elite takes on up to ${TIERS.ELITE.heroes} heroes, and a Boss up to ${TIERS.BOSS.heroes}. ${page("/nemesis", "The Nemesis page")} shows who needs heroes right now, and so does \`/nemesis fights\`.

**Joining:** open the fight, read what you are up against, and choose one character. Then the heroes move in any order they like, and after that it is the enemy's turn.

- There is more than one way to win. Bringing them down always works, but you can also hold out, take their plan apart, break a weak point or solve their riddle.
- Their biggest attack is announced a turn ahead. Hit hard enough before then, and it never lands.
- You can cover each other, and help somebody back up.
- Just want to read along? Press **Watch this fight**.

**Being the enemy:** choose one of your characters or NPCs as your Nemesis, and write their threat file: how they fight, and how they can be stopped. It never makes them stronger. Once a moderator has read it, open a fight whenever you like.

Each hero earns about ${PAY.BOSS.hero} coins for stopping a Boss, and there are trophies for both sides.`,
    links: [["/nemesis", "Open the Nemesis page"], ["/rules#boss-fights", "How it works"]],
  },
  boosting: {
    label: "Boosting",
    emoji: "💎",
    words: async () => {
      const top = topTier(await readSwitches());
      return `Boosting this server pays for the nice things in it, and the forum says thank you. None of it makes a character stronger.

1. Type \`/link\` first, so I know which player you are.
2. Press the server's name at the top, then **Server Boost**.
3. I notice within a few minutes and turn everything on.

**You get:**
- Gold pieces for your characters' cards, and a gold § next to their rank.
- ${WELCOME_COINS.toLocaleString("en-US")} coins with your first boost, and ${tierInfo(1).stipend} on the first of every month.
- Room for one more character and ${tierInfo(1).npcs} more NPCs, and one more look for each of them.
- Card decorations at half price.
- Your character sheets are read first. The rules stay the same.
- The Booster role, with its color, and a private channel here.
${top > 1 ? `\nTwo boosts and three boosts bring more of everything. ${page("/boost", "The whole list")} has the details.` : ""}
If you stop, everything on the forum stays for ${GRACE_DAYS} more days. \`/boosters me\` shows where you stand.`;
    },
    links: [["/boost", "Everything you get"], ["/patrons", "Who boosts"]],
  },
  skeets: {
    label: "Using Skeets",
    emoji: "🤖",
    words: () => `Type \`/\` in ${room("ask-the-bot")} and choose a command. Only you see my answers, unless you share them.

- \`/link\` connects your forum account. Do this one first.
- \`/sheet\` shows a character, and \`/ranking\` is the leaderboard, for everybody or for one scale.
- \`/forum post\` and \`/forum reply\` write on the website from here.
- \`/forum turns\` lists the threads that wait for you.
- \`/coins\`, \`/shop\` and \`/inventory\` are your things.
- \`/roll 2d6+3\` rolls dice, and \`/roll strength\` uses your character.
- \`/codex search\` and \`/ask\` are for lore, and \`/timeline\` for our own history.
- \`/alerts\` chooses what I message you about.

\`/help\` has the rest.`,
  },
} satisfies Record<string, Topic>;
export type TopicKey = keyof typeof TOPICS;
export const TOPIC_KEYS = Object.keys(TOPICS) as TopicKey[];
export const isTopic = (key: string | undefined): key is TopicKey => Boolean(key && Object.hasOwn(TOPICS, key));

/** In a channel each button answers whoever pressed it. In a private answer it turns the page. */
const topicButtons = (how: "tell" | "show", open?: TopicKey) => {
  const buttons = TOPIC_KEYS.map((key) => button(`guide:${how}:${key}`, TOPICS[key].label, key === open ? ButtonStyle.Primary : ButtonStyle.Secondary, key === open).setEmoji(TOPICS[key].emoji));
  // Discord puts at most five in a row.
  return Array.from({ length: Math.ceil(buttons.length / 5) }, (_, i) => row(...buttons.slice(i * 5, i * 5 + 5)));
};

export const guideCard = (): Card => ({
  embeds: [embed("How this place works").setDescription("Press what you want to know. Only you will see the answer.").setImage(artFor("guide"))],
  components: topicButtons("tell"),
});

export async function topicCard(key: TopicKey): Promise<Card> {
  const topic: Topic = TOPICS[key];
  return {
    content: "",
    embeds: [embed(topic.label).setDescription(clip(await topic.words(), 4000))],
    components: [...(topic.links ? [row(...topic.links.map(([href, label]) => link(href, label)))] : []), ...topicButtons("show", key)],
  };
}
