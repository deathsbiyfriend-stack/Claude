# Hypertime

A DC roleplay forum. Players write characters, moderators review the sheets, and fights are settled by stats anyone can check.

Next.js 16, PostgreSQL with Prisma 7, Auth.js, Socket.io, Tailwind 4, Framer Motion and GSAP.

## Run it

You need Node 22 or later and PostgreSQL 14 or later (`docker compose up -d` starts one that matches `.env.example`).

```bash
npm install
cp .env.example .env        # then set AUTH_SECRET: openssl rand -base64 33
npm run db:deploy           # create the tables
npm run db:seed             # ranks, shop, factions, Codex
npm run db:demo             # optional: players, characters, threads and a fight in progress
npm run dev                 # http://localhost:3000
```

### Demo accounts

`npm run db:demo` creates these, all with the password `hypertime-demo`. Never run it on a public site: the password is written here.

| Email | Role | Good for |
| --- | --- | --- |
| keystone.kid@example.com | Player | The Flash, whose turn it is in a fight, and Cyborg, who was sent back with a comment |
| lanternlight@example.com | Player | Green Lantern, the other side of that fight |
| the.narrows@example.com | Player | Batman, with a rank token to spend |
| clocktower@example.com | Moderator | The review queue |
| oracle.desk@example.com | Admin | Everything, plus `/admin` |

To see it live, sign in as The Flash in one browser and Green Lantern in another, and open "First one to Keystone buys lunch".

### Your own admin account

Register on the site, then run `npm run make-admin -- you@example.com`. After that, change roles at `/admin`.

## How it fits together

| Path | What is there |
| --- | --- |
| `server.ts` | The custom server: Next.js, Socket.io at `/api/socket`, and the scheduled jobs |
| `proxy.ts` | Keeps signed-out visitors away from private pages. Next.js 16 renamed `middleware.ts` to this |
| `lib/rules.ts` | Every tunable number in the game |
| `lib/stats.ts`, `lib/combat.ts` | The stat and combat engine, with no database access, so it is easy to test |
| `lib/scale/` | How big somebody is, and what that does to a hit. See [Scale](#scale) |
| `lib/account.ts` | One-time links, passwords and email addresses |
| `lib/session-account.ts` | Decides on every request whether a session still counts: not banned, and no newer password |
| `lib/bans.ts`, `lib/ban-rules.ts` | Bans, and who may ban whom |
| `lib/email.ts` | Sends through Brevo’s web API |
| `lib/moderation.ts` | Every review decision, and sending posts back. Each writes a `ModerationAction` row |
| `lib/economy.ts` | Coins, purchases and rank-ups, inside transactions |
| `lib/pricing.ts` | How the shop is priced, and why |
| `lib/characters.ts` | Sheets, canon slots, OC tokens, and attributes set by an admin |
| `lib/claims.ts` | Dropping a character, taking back an approval, and the notices about both |
| `lib/profile-style.ts`, `lib/accent.ts`, `lib/scenes.ts` | How a profile can look: the choices, colours that stay readable, and the animated scenes |
| `lib/cards/`, `lib/unlocks.ts` | Character cards: the decorations, colours, cropping, style codes and pictures, and what each rank brings. Drawn by `components/cards/` and `app/cards.css` |
| `lib/cards/post-look.ts`, `lib/cards/post-style.ts` | The box around a character's posts: what can be chosen, and the colours that keep it readable. Drawn by `components/cards/post-box.tsx` and `app/posts.css` |
| `lib/fonts.ts` | Every font people can write in, free or for coins |
| `lib/draft-keeper.ts`, `lib/drafts.ts` | Unfinished writing, saved in the browser at once and to the account a second later |
| `lib/ink.ts`, `lib/writing.ts` | Colours, sizes, fonts and sides in posts, and what the buttons above the writing box do |
| `lib/uploads.ts`, `lib/clips.ts` | Shrink and store pictures, and store short videos, up to a total size each |
| `lib/codex.ts`, `lib/wikitext.ts` | DC Database search, import and clean-up |
| `scripts/start.ts` | What a host runs: tables, first-time content, then the server |
| `lib/skeets/` | The Discord bot. `relay.ts` posts what is new, `commands/` answers people, and `home.ts` finds the channels and roles |
| `lib/discord-link.ts` | Connects a Discord account to a forum account |
| `lib/threads/` | Whose turn it is, the tracker, stepping out, asking the others to go on, and closing threads |
| `lib/jobs.ts` | Runs every 15 minutes: locks threads with no replies after 7 days, flags posts waiting over 48 hours |
| `lib/warm.ts`, `lib/health.ts` | Opens one of each page every few minutes so no visitor waits for its code to load, and records any freeze at `/api/health` |
| `components/link.tsx` | Use this for links, never `next/link`. It fetches the one page somebody points at |
| `app/api/` | The REST API. Errors are always `{ "error": "..." }` with a status code |

The forum's name and tagline are in `lib/site.ts`.

## Rules worth knowing

- **Damage** = (attribute + rank attack bonus + ability power + speed edge) − (guard − opening), and never less than 1. There are no dice.
- **Guard is a third of Durability.** Subtracting all of Durability plus the rank HP bonus made nearly every hit between equals land for exactly 1. To go back to that version, set `guardDivisor: 1` and `rankHpInGuard: true` in `lib/rules.ts`.
- **Fights need consent.** One player challenges, the other accepts, and a thread holds one open fight at a time.
- **Only character sheets, new NPCs, threat files, immunities, Codex drafts, events for the Time Stream and comics wait for a moderator.** (The first comic and the first pictures, that is. See [Comics](#comics).) Posts, edits, fight writing and card pictures show at once. Moderators can remove a post or send it back afterwards. A post that was sent back is hidden until its author saves a change, and then it is up again without anybody reading it. `postWaiting()` in `lib/forum.ts` lets through whatever was waiting from before that changed.
- **Editing a sheet sends it back to the queue.** Moderators see what changed, and cannot review their own. Admins can.
- **Two canon characters each, four at most.** The other two slots are bought in the shop. Original characters have no limit. Everyone has room for one for free, and it opens up again if that one is dropped. Each other application spends one OC token (`characters.tokenSpent`). The token comes back if the character is deleted before it was ever approved. The limits are in `lib/rules.ts` and the prices are in the shop tab. They apply to staff as well.
- **A dropped character keeps their posts.** The row stays because other people's threads depend on it. It gives up its slot, its teams and its place on the roster, and `/announcements` says it is free to claim. A moderator rejecting an approved character does the same, except that the player keeps the sheet and can send it in again. The notice uses the name a moderator approved, so nobody can publish an unread edit by dropping it.
- **Profiles are safe to customize.** Players choose from fixed options and one colour, never their own CSS. Text contrast is worked out from the colour and tested. Scenes stop when they are off screen, when someone pauses them, and for anyone who asks for less motion. Lightning is dim and at least seven seconds apart.
- **Admins can set any attributes.** The button is on every character's page. It skips the point cap and the queue, tells the player, and is written to the moderation log. Attributes are not the same as [scale](#scale).

- **Damage types and weaknesses.** Attacks do one of ten kinds of damage and can have one extra, such as burning or piercing. Every new sheet is weak to at least one kind, and may resist one. Sheets from before this fight as they always did until their player edits them. The numbers are in `lib/rules.ts`, the words in `lib/powers.ts`, and the sum in `resolveAttack` in `lib/stats.ts`: weaknesses first, then resistances, then the guard, all printed in the thread. They are kept small on purpose. With no dice, a bigger bonus would decide a fight before it starts.
- **Immunity is not for sale.** A player asks from the character’s page, and two different members of staff have to agree, neither of them the player. It costs one more weakness and a passive ability, at most one in ten characters can have one, and `/registry` lists them all for everyone to see.
- **Fights end.** After thirty rounds, whoever has the larger share of their HP left wins.
- **Ranks unlock things.** A third attack at Mythological, a third passive at Champion, and card decorations along the way. The numbers are in `lib/stats.ts` (`abilityLimits`) and `lib/cards/catalog.ts`.
- **Coins follow the writing.** A post pays 5 coins, plus 5 for every 100 characters in it, up to 10,000 (`lib/writing-coins.ts`). Formatting, pictures and link addresses do not count. `posts.paidLength` remembers how much was paid for, so an edit only pays for what it adds.
- **Reviewing pays too.** Whoever is first to read something new gets 20 coins, whether they approve it or send it back, and 5 each time it comes back changed (`REVIEW_PAY` in `lib/writing-coins.ts`). Their own work pays nothing, and neither does taking down something that was not waiting. For immunity, both members of staff are paid.
- **Coins stay with the post that earned them.** `posts.paidCoins` is what its author holds for it right now. Deleting a post, shortening it or having it sent back takes those coins back, spent or not, and a balance can go below zero (`settlePost` in `lib/economy.ts`, `deletePost` in `lib/forum.ts`). The 100 coins for a new character go back when their player gives them up without a post or a fight.
- **Things can be returned.** Every purchase is a row in `purchases`, listed on the player's own profile. The rules are in `lib/refunds.ts`: everything back within a week, three times in thirty days, and half after that. What was used up stays used: `standing` in `lib/purchases.ts` decides, for the page and for the refund itself. Coins from a boost go back as coins from a boost.
- **Prices are counted in replies.** A 1,500 character reply earns 80 coins, and every price is set from that: `lib/pricing.ts` has the reasoning and `lib/pricing.test.ts` holds it in place. The first rank is 8 replies and each one after is 2 more. Whatever makes a character stronger costs a quarter of its price more for every rank they hold. Admins can change any price in Admin, Shop.
- **Only a rank-up crosses into the next rank.** Training stops at the last point of a rank, because a new character starts one point short of the second one and would otherwise get there for the price of one session. Trained points come along when they rank up (`rankUp` in `lib/stats.ts`).
- **Character cards are only for looks.** They read a character's numbers and never store or change them, so nothing about a fight depends on one. Players design them at `/characters/[id]/card` with their own colour codes, and up to six looks each: a main one, one that comes on by itself in fights, and others to pick per thread. The server checks every colour, piece and picture, and refuses pieces the player does not own.
- **Posts have a look too**, saved with each look of the card. It can match the card or have its own background, picture, ring, colours and fonts. The colours people pick are moved as little as it takes to reach a contrast of 4.5, and a test tries hundreds of combinations. Readers can turn all of it off with "Plain posts" in their settings.
- **Card pictures and words show at once.** Staff can take either off from the big version of the card, with a reason.
- **Trophies are never for sale.** Admins give them from the Players tab.
- **New decorations go in `lib/cards/catalog.ts`.** The seed stocks new databases from it. A database that is already running needs a migration too, like `20261229100200_card_stock`, and a test checks that the two agree. Fonts work the same way: `lib/fonts.ts`, `app/fonts.css` and a migration like `20270102100200_font_stock`.
- **The wanted list.** Everyone can name three characters they hope somebody will play, at `/wanted`. When a moderator approves one, whoever asked is told and the name comes off. Names nobody takes on leave after 60 days.
- **Theme songs** can be a YouTube video or a link to an audio file. A YouTube link is checked when it is saved, because some videos may not play on other sites. YouTube’s rules say its player may never be hidden or covered, so it stays in view while it plays, and nothing is loaded from YouTube until then.

Boards, factions, ranks, shop stock and announcements are edited at `/admin`. Boards and their sections can be moved up and down there: `boards.order` always says what the page shows (`lib/boards.ts`). A board or faction can only be deleted while nothing is in it.

Admins can take a character, or anybody’s NPC, out of the ranking with a button on their page. The NPC list under Admin has the same button. It is meant for the likes of the Endless. They keep their sheet, stand in a section of their own on the roster, and no longer count towards anybody’s place or their faction’s combined total.

A character has one main team and up to four sub-teams, all optional. The order is `place` in `faction_members`, with the main team at 0, and the rules are in `lib/teams.ts`. Changing teams needs no approval. Everybody counts towards the combined total of their main team only.

## The Time Stream

`/timeline` is the history of the world, written by its players. A new database holds five eras and not one event. The rules are in `lib/timeline`:

- **Soft canon.** Nothing from the comics is written down anywhere, in the data, the copy or the code. `lib/timeline/canon.test.ts` reads all of it and fails if that changes.
- **It is only a story.** Events point at characters, teams and threads. They never touch attributes, fights, cards, claims or boosters.
- **Place, not dates.** An event has an era and a number in it (`sortOrder`). `computeSortOrder` in `placement.ts` finds the number between two neighbours, and spreads the whole era out again once there is no room left. Years are labels.
- **Who may do what** is in `rightsOver` (`read.ts`) and `events.ts`, which the website, its API and Skeets all call. Players' events wait for a moderator, and changing an approved one sends it back.
- **Fixed Points** are set by moderators and changed only by admins. Skeets announces each one in the news channel.
- **Eras** are renamed at `/admin/timeline/eras`. The last one, Now, is protected in the API as well.
- **Flashpoints and branches are asleep.** The tables are there, but their buttons are hidden and the API answers 403 until `FEATURE_TIMELINE_BRANCHES=true`.
- **Run events** come from comics. `addRunEvent` puts one on the Time Stream when a comic becomes canon, after the events of the threads in it.
- **Hundreds of events stay quick.** `layout.ts` works out where everything goes from set heights, so the page only draws what is near the screen once there are more than 200.

## The Atlas

`/maps` is ten maps drawn in code: Earth, and nine places you can go into from there. The rules are in `lib/atlas`, the drawings in `lib/atlas/worlds`, and the screens in `components/atlas`:

- **It is a question, not a record.** `character_presences` is the only thing that is true. Who holds a place, what goes on there and what happened in Year 6 are all asked of the threads, fights, events and comics that have a `locationRegionId`. `map_incidents` holds only what a moderator puts up by hand.
- **The plan and the drawing are apart.** `plan.ts` lists the places and canon addresses and fills the database through a migration. `worlds/*.ts` holds the water, streets and labels around them, and the browser paints those on two canvases (`paint.ts`). `worlds.test.ts` checks that every place lies inside its map and on its land.
- **A city is a door.** `opensKey` on a place of Earth leads to its own map. Somebody in The Narrows counts, and shows, in Gotham City as well (`directory.ts`).
- **Nobody is moved on their own.** Starting a scene somewhere else only asks (`move-prompt.tsx`). Posting where somebody already is keeps them from going stale.
- **Who holds what** is counted again a moment after somebody moves (`territory.ts`), and every 15 minutes. A moderator can lock a place.
- **Players' addresses** wait for a moderator until the player has twenty posts on the forum, counted from the last address that was turned down. The queue is the Atlas tab in Moderation, and Skeets.
- **Live updates** are one small socket event for each map (`stir.ts`), and the page then asks for what changed. Without a socket it asks every 30 seconds.
- **The looks** are in `skins.ts`. A look only changes colours, lettering and texture, never where something is.
- The coastlines and the ground of Earth (`public/art/atlas`) come from Natural Earth, which is in the public domain. Everything else is drawn for this site. The pictures are bent to fit `lib/atlas/projection.ts`, so whoever changes its lens has to make them, the coastlines and the places anew. Without the pictures the map is a drawing.
- Everybody on the map gets smaller from far away (`sizeAt` in `components/atlas/layout.ts`), and whoever would stand on somebody else’s feet is counted together with them. Names and addresses only show where there is room.

## The phone

`/phone` is a phone that every approved character carries, with Pulse (a social feed), Messages, Photos and Settings. The rules are in `lib/phone` and the screens in `components/phone`:

- **It is only a story too.** A post can point at a thread or an event. Nothing on a phone touches attributes, fights, cards, claims, boosters or the Time Stream.
- **One phone per character.** `settlePhone` in `accounts.ts` hands one out when a character is approved, closes it when they are dropped or rejected, and opens it again if they come back. Every request says which phone it is from in the `x-phone` header, and `me.ts` checks that the player holds it. News desks are phones without a character, held by every admin.
- **Pulse goes up at once.** Admins can switch on "Moderators read Pulse posts first" in Admin, Phone. Then only moderators and players with twenty posts on the forum skip the queue.
- **Videos are made small before they are sent** (`components/phone/film-maker.ts`, with Mediabunny). The browser cuts a clip down to a minute and about 6 MB. The server (`lib/clips.ts`) copies only the film and its sound into a new file, so the place and time it was filmed are left behind, and sends it in pieces, which an iPhone needs. A video is a row in `pulse_images`: its cover, with the clip or a YouTube address behind it. The clip of a story goes a day after the story does.
- **Stories have a colour and a lettering** (`grounds.ts`). Any colour can be chosen, and both ends of it are moved as little as it takes to keep the words readable. Replying to a story sends a message that remembers which story it was.
- **Comments go one level deep.** A reply to a reply sits under the same comment and says who it is for. Deleting a comment that has replies leaves a gap in its place.
- **Messages are private.** There is no page or address where staff can read them. A report copies the message and the ones around it as they were (`reports.ts`), and that copy is all a moderator sees. Taking a message back keeps the row, and edits keep what was there before.
- **Live updates use the socket the forum already has** (`push.ts`). When it is down the phone asks again every 30 seconds, and shows no signal.
- **Phones in the shop** are items like any other, so prices, purchases and returns work the same. Their looks are in `skins.ts` and `components/phone/phone.css`. A new one needs a migration for databases that are already running, like `20270110100100_phone_os`, and a test checks that the two agree.
- **The news desks write by themselves** (`newsroom.ts`): new stories, finished fights, Fixed Points and new characters, at most six an hour. A headline goes away with the story behind it.

## NPCs

Players can make supporting cast for their stories. An NPC is a row in `characters` with `isNpc`, so sheets, cards, teams, threads, fights and the Time Stream work as they do for anybody. The rules are in `lib/npcs`:

- **Half as strong, and not many.** The total is at most half of the player's strongest approved character, never more than 150, and at least 50 where that fits. Everybody has room for five, and boosters for more. The numbers are in `limits.ts` and `lib/boosters/perks.ts`.
- **What belongs to played characters is off limits**: phones, claims, ranks, training, immunity and the ranking. `guards.ts` says so in one place. A fight with an NPC in it does not count as a win or a loss for a played character.
- **A new one waits for a moderator, and edits do not.** Whoever has twenty approved posts since an NPC of theirs was last turned down does not wait.
- **Deleting is `droppedAt`.** The player can bring them back for 30 days (`cast.ts`). After that an admin can erase them (`office.ts`). Their posts stay, and say "Unknown character".
- **The forum's NPCs** (`isSystemNpc`) are made by staff, have no limits, and can be written and fought as by everybody. `playedById` on a fighter says who makes their moves. Somebody who brings an NPC of their own, or one of the forum's, plays both sides.
- **Nobody's NPCs.** If a player is banned for good, theirs disappear from public lists (`ADRIFT` in `filters.ts`) until an admin hands them to somebody at `/admin?tab=npcs`.

## Scale

Points say how far a character has come, and a scale says what they are. There are six steps, from Civilian to Abstract, each with a low, middle and high end. The rules are in `lib/scale`, and every number is in `rules.ts`:

- **One step can be made up for with training, two cannot.** `crossGap` in `gap.ts` runs at the end of `resolveAttack`, after weaknesses, resistances and the guard, so duels, skirmishes and boss fights all get it. One step up, half of a hit gets through. Two steps up, a plain strike does nothing and an ability does a tenth, at most 1% of their full HP.
- **Ways around it**: anything on the other one's sheet that they are weak to, a turn spent preparing, an attack with the Equalizer extra, and leverage, which the smaller one has more of. Each has its own ceiling (`SCALE.through`), because with no dice a way around that always works would decide the fight.
- **Whoever is bigger** holds back or goes all out, by what it says on their sheet (`characters.restraint`). Somebody who never kills and does anyway is in the moderation log and on the phone.
- **Who sets it.** `canon.ts` knows where more than three hundred DC characters usually stand, and everybody who was here before scales were got theirs from it (`fillScales` in `setting.ts`, once, from `lib/jobs.ts`). Players choose up to Herald on a sheet a moderator reads, and ask later from the character's page. Admins set anybody's there or in Admin, Scales. Cosmic and Abstract are for admins to give, and take somebody out of the ranking.
- **A fight keeps the scales it began with** (`combatants.scale`). One from before scales has none, and everybody in it counts as the same size. Staff can move somebody up or down for one fight, with a reason (`/api/fights/[id]/shift`).
- **The ranking goes by might**, `points × 2^(scale / 10 − 1)`. It is a generated column, so the database and `might()` have to say the same thing, which a test checks.

## Support moves

Besides attacks, a sheet can hold moves that heal, shield or protect (`type: "SUPPORT"`). They share the places for attacks. `lib/support.ts` lists the nine kinds, who each can reach and the one extra it can have, and `lib/mending.ts` works out what one does:

- **Nobody writes a number.** What a move gives comes from an attribute, its cost and its cooldown, like an attack, and then from a share that belongs to its kind. The more people it reaches, the smaller the share. The sheet shows the result while somebody builds it.
- **One order for all healing**, health packs and draining attacks included: cursed stops it, necrotic halves it, blessed adds a quarter, and nobody goes above their full HP. A shield takes damage before HP does.
- **Duels, skirmishes and boss fights use the same functions.** In a duel every support move is for its owner. In a boss fight what a hero healed counts for their share of the coins. A Nemesis only attacks.
- **A move that would do nothing is refused**, before it costs anything.

## Skirmishes

Team against team, with one to four on each side. `/skirmishes` shows who needs people, what is going on and how it went. The rules are in `lib/skirmish`, and every number is in `rules.ts`:

- **The fight is an `Encounter` with `kind: "SKIRMISH"`**, in a new thread or in one that is there already, and a row in `skirmishes` holds the rest. `skirmish_seats` is who was asked, who is in and what they earned. `engine.ts` is the whole game as plain functions, and hits come from the same place as in a duel.
- **Turns.** The sides take turns, one move at a time, and anybody on a side who has not moved this round may take it. The side with the fastest person opens every round. When the clock runs out, everybody that side still had guards, and somebody who misses three in a row is down.
- **People.** Everybody brings one character they play and NPCs of their own, all on one side. The forum's NPCs stay out. Whoever opened it begins it, or it begins by itself once everybody is ready.
- **Endings.** Nobody left standing, out of rounds (the side with more of its HP wins), both sides silent, or called off by staff.
- **Pay** (`rewards.ts`) is once per winning player, for each player who took part. NPCs do not count, a short fight pays less, and beating only people you were paid for in the last seven days pays nothing. Wins and losses are counted apart from duels.

## Boss fights

Every player can have one Nemesis: an enemy they play themselves, against two to five heroes of other players. `/nemesis` shows who needs heroes, who is out there and how it went. The rules are in `lib/nemesis`, and every number is in `file.ts` and `pay.ts`:

- **A Nemesis is a character or an NPC with a threat file** (`threat_files`): a tier, phases, one attack that is announced, legendary moves, weak points, an arena and the ways to stop them. A file never makes anybody stronger. Phases move attributes around, and an attack is one the character already has. It waits for a moderator, and so does every change to it. Whoever has twenty approved posts since an NPC or a file of theirs was last turned down does not wait.
- **The fight is an `Encounter` with `kind: "BOSS"`**, and a row in `boss_fights` holds the rest. `engine.ts` is the whole game as plain functions, so the page, the server and the tests get the same numbers. HP grows with the heroes who join (`forecast.ts` tells the player how it is likely to go).
- **Turns.** The heroes move in any order, and then the Nemesis does. A clock for each side guards for whoever is away. Two missed turns in a row end it without a winner if it was the Nemesis. The player behind the Nemesis can pause it twice, and moderators whenever they need to.
- **Other ways to win.** Every file has at least one besides HP: stop the plan (objectives), hold out until a round, break a weak point, or solve a riddle. The answer to a riddle never leaves the server.
- **Rewards** (`rewards.ts`) are paid once, together with the result, the trophies, the event for the Time Stream and the story on Pulse. The same two players earn coins from the same match-up once in 14 days, so nobody can farm it with a friend.
- **Arenas** are changed at `/admin?tab=arenas`.

## Comics

Any thread can become an issue of a comic, under the name of Skepseis Comics. `/rack` is where they stand. The rules are in `lib/comics`, with every number in `kinds.ts`, and the pages are in `app/comics`, `app/rack` and `components/comics`:

- **The thread stays the story.** An issue (`comic_issues`) points at a thread and copies nothing, so a post that is edited, hidden or deleted changes in the comic as well. A thread is in one comic at a time. `count.ts` keeps the word count and the first appearances up to date, and `around.ts` is what threads, profiles, character pages and the front page show.
- **Lettering** (`lettering.ts`) reads a post the way a letterer would: "speech", *thoughts*, (whispers), –narration–, !!screams!! and [KRAKOOM!]. Everything else is a caption, and no word of the story is left out. ((Notes to each other)) are not part of it.
- **Pages** (`compose.ts`) are laid out from set heights, so that the server, the reader and the Interior Studio all get the same ones. On a phone they open panel by panel. The place somebody stopped at is kept as a number from 0 to 1, which still makes sense after the pages have changed.
- **Covers** are one drawing (`cover-draw.ts`). The browser shows it as an SVG while somebody works on it, and `print.ts` turns the same SVG into a WebP of 1000 by 1500. The letters are outlines made by `scripts/make-letters.py`, so a cover looks the same everywhere. Covers are printed again when the rating, the price, the imprint or the credits change. Raise `EDITION` when the drawing itself changes.
- **Who may see what** is in `access.ts`. Drafts are for their maker and the people credited. Pictures nobody has checked are for their maker and the moderators, and everybody else sees the plain cover.
- **Moderators read the first ones.** A comic that is approved takes its cover picture along. Comics, pictures and ads go out without waiting once their maker has twenty approved posts, counted from the last time one was sent back (`User.comicDeniedAt`).
- **Adults Only** is about heavier themes. Nothing explicit is allowed there either. Whoever has not pressed "I am 18 or older" (`User.adultAt`) sees how many are hidden, and not which.
- **Cover and Letter of the Month** are counted by `lib/jobs.ts` once the month is over. Winners are kept, so a cover that won cannot be deleted.
- **A deleted comic can come back for 30 days.** Then the same job clears it. Its threads are never touched.

## Writing

Posts are Markdown, with buttons for people who would rather not type it. A few things are added to it: `[u]underline[/u]`, `[color=#3355ff]colour[/color]`, `[size=small|big|huge|giant]`, `[font=typewriter]`, and `[left]`, `[center]`, `[right]` or `[justify]` around whole paragraphs. A font from the shop has to be owned by whoever writes with it. Colours keep their hue but are made lighter or darker to stay readable on each theme. Only pictures uploaded here are shown in posts. Links to pictures elsewhere stay links, so another site cannot track or swap them.

Unfinished writing is saved to the account while people type: replies, new threads, edits, fight turns and character sheets. When two devices changed the same thing, both versions are kept and people can swap between them. Drafts are private, and those nobody touched for 90 days are deleted.

### Whose turn it is

`/threads/tracker` lists every thread of a player's characters, and the same words are on threads, character pages, the home page and `/forum turns` on Discord. The rules are in `lib/threads/turns.ts`.

- **It is a character's turn when another player has written in character since they did.** Out-of-character posts do not count, and neither do a player's own characters to each other.
- **The database keeps the list itself.** `thread_participants` has a row for every character with an approved post in a thread. Triggers on `posts` count again whenever one is written, hidden, moved or deleted, so no code has to remember to.
- **Stepping out** (`leftAt`) means nobody waits for that character. Writing again brings them back.
- **Asking the others to go on** works after two days of waiting, and then every three days.
- **Whoever started a thread can lock it**, with an ending and a few last words, and can open it again for 24 hours. Moderators can do both at any time, and an author cannot undo what a moderator locked. `threads.lockedHow` says who did it: `AUTHOR`, `STAFF`, or `QUIET` for a thread nobody answered in a week, which its author may always open again.
- **Nobody closes a thread in the middle of a fight**, except moderators.
- **The next part.** `threads.nextId` points to the thread a story goes on in.

## Ask the Codex

Set `ANTHROPIC_API_KEY` to turn on questions answered from your published Codex entries. Without it the box is hidden and the rest works as normal. It uses Claude Opus 5.6, which requires 30-day data retention on your Anthropic account. If that model declines a question, the request falls back to another Claude model.

## Accounts

- **Bans.** Moderators ban players from their profile, for a set time or for good. Admins can also ban moderators, and see everyone who is banned under Players on the admin page. A ban signs the player out at once, ends their fights without a winner, and shows them the reason when they try to sign in. It is tied to the account, so it does not stop someone making a new one.
- **Forgotten passwords.** An admin can make a one-time reset link from the Players tab and pass it on. If the only admin is the one locked out, run `npm run reset-link -- you@example.com` on the server.
- **Email.** Off until you set it up. Turning it on adds password reset by email, and new players then have to confirm their address before they can post. Existing players are asked to confirm once too. Moderators and admins never are, so a wrong setting cannot lock you out.

To turn email on, make a free [Brevo](https://www.brevo.com) account, verify a sender address there, create an API key, and set `BREVO_API_KEY` and `EMAIL_FROM`. Then press **Send me a test** in the Email tab of the admin page. If Brevo complains about an unrecognised IP address, open Security, then Authorized IPs, and turn off **Block unknown IP addresses**. Cheap hosts do not give you a fixed address to allow.

## Skeets, the Discord bot

Skeets runs inside the website, so there is nothing extra to host. He stays off until `DISCORD_BOT_TOKEN` is set. The Discord tab of the admin page has every step, and later shows which channels and roles he still needs.

- **What he posts.** News, who claimed whom and who is free again, new threads with a live reply count, a scoreboard for each fight, the review queue with Approve and Deny buttons, and a staff log. He compares the database with what he has already posted, so a restart never loses or repeats anything.
- **Who he listens to.** Players connect with `/link`. After that Skeets goes by their forum account: its role, its bans and its confirmed email. Discord roles give nobody any power here, with two exceptions: `/setup` asks for Discord’s Manage Server permission, and `/faction setup` for Administrator or a role called Admin.
- **What he can see.** He does not ask for access to read messages. He works in one server, and ignores any other.
- **Where he posts.** He finds channels by name, whatever font or emoji they use: `news`, `claims`, `forum-feed`, `fight-talk`, `review-queue` and `skeets-log`, and greets people in `arrivals` or, without one, `general`. The review queue and the log must be private, or he will not use them. `/setup channels` can point him somewhere else.
- **Setting a server up.** `/setup everything` posts the welcome, the rules, a guide with a button for each topic, and the role menus, each in its own channel. Using it again updates those messages where they are. `/setup rules` and `/welcome edit` change the words, and `/setup channels` says where he posts. Anyone can read `/rules` and `/guide` in private. The words he comes with are in `lib/skeets/guide.ts`.
- **The immunity registry.** `/immunity list` shows it, and requests join the review queue. In a channel called `immunity-registry`, if there is one, he keeps a message for each.
- **Boss fights.** He calls for heroes in the fight channel, once, and turns that into a scoreboard when it starts. `/nemesis fights`, `look` and `mine` read them, and threat files join the review queue.
- **Skirmishes.** An open one gets a call in the fight channel, which closes when it begins. Then there is a scoreboard, and a line when it is over. `/combat skirmishes` lists them.
- **The Time Stream.** `/timeline now`, `add` and `era`. Events join the review queue, and new Fixed Points go to the news channel.
- **Pulse.** `/pulse profile` and `/pulse recent` read it. New messages on a phone reach people through `/alerts`, once until they have looked.
- **The wanted list.** `/wanted add` puts a character on it. In a channel called `wanted`, if there is one, he keeps a message for each.
- **New members.** He greets each one with a link to register and a button for choosing roles. `/welcome edit` changes the words, and `/welcome post` leaves a message that stays. For this he turns on Server Members Intent for himself. If Discord refuses, he works without greeting anybody, and the admin page says how to turn it on by hand.
- **Who invited whom.** Somebody who joins with a person’s invite link brings that person 15 coins, once for each guest. Discord does not say which link was used, so Skeets counts the uses of each one and looks at what changed (`lib/skeets/invite-count.ts`). When he cannot be sure, he pays nobody. Bots, people coming back and a person’s own link do not count. Coins wait until the inviter has connected with `/link`. `/invite link` gives everybody a link of their own, `/invite top` lists who brought the most people, and the staff log says who came with whom. He needs Manage Channels to count and Create Invite to make links. Links used before this was added cannot be counted.
- **The Player role.** Everyone who connects with `/link` gets it, so staff can ping them all, and it goes away with `/unlink` or a ban. A role called Forum User works too. Skeets makes Player himself if the server has never had either. Team roles still come with an approved character.
- **A role and a channel for every team.** For each faction on the forum Skeets looks for a role and a channel that belong to it, whatever font or emoji their names have. He uses the ones he finds, lets the team’s role into its channel, and makes only what is missing. He never deletes, renames, recolors or moves anything. Once he knows a role or channel he goes by its id (in `discord_configs`), so staff can rename it. New channels go in a FACTIONS category: everyone reads, the team writes. He checks when he starts and when a faction changes, and tells the staff log what he did. For this he needs Manage Roles and Manage Channels. The rules are in `lib/skeets/team-setup.ts`.
- **Who boosts the server.** Every half hour, and within seconds of a change, Skeets looks at who boosts (`lib/skeets/boosters.ts`). Their role is the one Discord gives everybody who boosts, whatever it is called on your server. Bots may not hand that one out, and nobody has to: Discord gives it and takes it back by itself. Skeets opens one private room to it, thanks everybody on the first of the month and marks six months and a year. If he cannot reach Discord, nothing changes. If some channels are hidden from him he asks before he makes the room. `/boosters setup` makes everything now, or points him at a channel you already have.
- **Private channels he cannot read.** Discord hides their names from bots. If any might be a team’s, Skeets makes the roles, names those channels in the staff log and waits for an answer before he makes more.
- **Team commands.** `/faction pick`, `current` and `clear` are for everyone, and `/faction sync` matches the teams of somebody’s approved characters, sub-teams included. Admins have `/faction setup`, with `dry-run` to only look, `reorder` to sort the channels, and `team` with a role or channel to say which is which.
- **Roles people choose.** `/roles` covers teams, name colors, pings, connections and RP requests, time zones, gender and pronouns, age, messages and writing style, and `/roles post:True` leaves the menus in a channel with their pictures. The list is in `lib/skeets/menus.ts`. Behind each choice is a role your server has already: he finds it by its name, through emoji, fancy letters and the usual other ways to write it (`lib/skeets/names.ts`), and remembers it, so staff can rename it. Admin, Discord lists every choice with its role, lets you choose another or leave a choice out, and offers to turn two roles for the same thing into one. He makes no roles for the menus himself unless you turn that on there. Colors stay above the teams. People can hold as many teams as they like. Teams that come from an approved character stay as well, main team and sub-teams alike. When an update changes the words on a menu, the ones already posted are reworded where they are. There is deliberately no role for under 18, because it would tell strangers who the children are.

To try him on your own computer, make a second application on Discord’s developer page and put its token in `.env`.

## Boosters

A player who connects Discord and boosts the server gets perks on the forum. `/boost` lists them, and `/patrons` lists the people. The rules live in `lib/boosters`, without a word about Discord in them:

- `perks.ts` has the tiers, prices and numbers. The pages, Skeets and the tests all read them from there.
- `count.ts` works out how many boosts each person has. **Discord never says.** It says who boosts, since when, and the total for the server. Skeets counts the messages Discord posts for each boost and checks them against the total. When somebody takes back one of several, or a message is missing, the numbers no longer fit and the Boosters tab of the admin page asks for a hand. For counting, Discord needs a system messages channel with boost messages turned on, and Skeets needs to be able to read it.
- `standing.ts` decides who starts, moves, gets their last week or stops. The week begins only when Skeets has looked and seen no boost, never because he could not look.
- `settle.ts` carries it out. It can run any number of times: the welcome is paid once per player and per Discord account, and the monthly coins once per month and account.

**Borrowed, not given.** The gold card pieces are never put in anybody’s inventory. `piecesLent(tier)` in `lib/cards/catalog.ts` says what a tier may wear, and `asLent` in `lib/cards/design.ts` leaves out what they no longer may each time a card is drawn. The design itself is kept, so it comes back with the boost.

**Nobody can buy strength with money.** Coins from a boost are counted separately (`users.boostCoins`) and pay first for looks and places. Rank-ups, training, resistances and healing need coins from writing. An admin can change that in the Boosters tab, where the two higher tiers are opened as well. Somebody who has both kinds sees them apart wherever their balance is: gold for earned, pink for coins from boosting (`splitOf` in `lib/boosters/purse.ts`). Nobody else sees that.

## Deploying

Railway builds the forum with its own builder, Railpack, using `railpack.json`. For any other host, build `Dockerfile.selfhost`. It has that name because Railway always prefers a file called `Dockerfile`, and then does not see that the forum is a running server and tries to publish it as static files. Either way, when the forum starts it updates the tables, fills an empty forum with the ranks, shop, factions and Codex, and runs the site. It is tuned to fit a server with 512 MB of memory.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your PostgreSQL address |
| `AUTH_SECRET` | A long random string: `openssl rand -base64 33` |
| `AUTH_URL` | The public address, such as `https://example.com`, with no slash at the end. Not needed on a railway.app address |
| `AUTH_TRUST_HOST` | `true` |
| `BREVO_API_KEY`, `EMAIL_FROM` | Optional. See Accounts above |
| `DISCORD_BOT_TOKEN` | Optional. Turns on Skeets, the Discord bot. See above |
| `PICTURE_LIMIT_MB` | Optional. The most space uploaded pictures may take up, 250 if unset. Raise it on a plan with a bigger disk |
| `VIDEO_LIMIT_MB` | Optional. The same for videos on the phone, 150 if unset |
| `ADMIN_EMAIL` | Your email. The account that registers with it becomes an admin, so register before you share the link |

- **Use a host that runs a long-lived container**, such as Railway, Fly or a VPS. Serverless hosts such as Vercel cannot run the custom server that live updates need.
- **Errors point at built code.** To save about 80 MB of memory, the forum does not keep its source text loaded, so a line number in the log belongs to the built file. Set `SOURCE_MAPS=1` while you look for a mistake, and take it away again after.
- **Run one instance.** Live updates and rate limits are held in memory. To run several, add the Socket.io Redis adapter and a shared rate limiter first.
- **Back up the database.** Uploaded pictures and videos are stored in it too, unless you set `UPLOAD_DIR` to a folder on a persistent volume.
- To run it without Docker: `npm ci`, `npm run build`, `npm run db:deploy`, `npm run db:seed`, then `npm start`.

## Checks

```bash
npm test             # stat engine, combat, wiki text, sheet comparison
npm run typecheck
npm run lint
npm run check:timeline   # opens the Time Stream in a browser with 500 events; see scripts/check-timeline.mjs
npm run check:atlas      # opens the Atlas in a browser with 500 people on it; see scripts/check-atlas.mjs
```

After changing `prisma/schema.prisma`, run `npm run db:migrate`. It also regenerates the client, which Prisma 7 no longer does by itself.

## Rights

This is a fan project and is not affiliated with DC. The characters, logo and artwork in `public/art` belong to DC and their artists and are not licensed for reuse. Get permission, or replace them, before opening the site to the public or earning money from it.

Imported Codex text comes from the [DC Database](https://dc.fandom.com) under [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/), and each entry links to its source. Images on that wiki are not covered by that licence.

The pictures of Skeets in `public/art` were drawn for this project. The character belongs to DC.

The extra lettering on character cards, the fonts in posts and the titles on comic covers come from [Fontsource](https://fontsource.org) under open licences, which are in each package.

The four tracks in `public/audio` were generated by `scripts/make-audio.py`.
