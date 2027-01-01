/**
 * How Skeets talks. He is loyal, precise and a little dry. The fact always comes first, and the joke
 * never gets in its way.
 */
const pick = <T,>(lines: readonly T[]) => lines[Math.floor(Math.random() * lines.length)];

export const voice = {
  statuses: ["Monitoring the timestream…", "Databanks at 98% capacity. What do you need?", "Counting canon slots", "Watching for anomalies", "Reading ahead. No spoilers.", "Polishing my casing", "Cross-checking the Codex", "Standing by. As usual."],

  unlinked: "My sensors indicate you have not synchronized your temporal signature with the forum. Run `/link` and we can begin.",
  stale: "Your forum password changed since we were introduced, so I have locked your connection as a precaution. Run `/link` to restore it.",
  banned: "That forum account is banned. My loyalty has limits, and they are written in the rules.",
  notMod: "That control panel is for moderators. I admire the confidence.",
  elsewhere: "I only answer to one timeline, and this is not it.",
  slow: "Even I need a moment between requests. Try again in a few seconds.",
  used: "I heard you the first time. That one is already done.",

  flux: () => pick(["My databanks are experiencing a temporal flux. Please try again.", "Something slipped out of sequence on my end. Please try again.", "Warning: temporal interference detected. Please try again shortly."]),
  linked: (name: string) => `Temporal signature confirmed. You are **${name}**, and I am at your service.`,
  approved: () => pick(["Approved. The timestream is intact.", "Approved. History will remember your efficiency.", "Approved, and logged."]),
  denied: () => pick(["Sent back with your comment. Firm, but fair.", "Sent back with your comment. I have logged the reason."]),
  arrived: (who: string) => pick([`${who} has entered the timestream.`, `${who} has arrived, exactly when history said they would.`, `New arrival: ${who}. My databanks have been expecting you.`]),
  news: () => pick(["Incoming transmission.", "Priority bulletin from the forum.", "This just reached my databanks."]),
  history: () => pick(["Recorded in the timestream.", "History has been amended.", "A new entry in the chronicle."]),
  fixedPoint: () => pick(["A point in time just locked into place.", "The timestream has settled on something.", "My records now agree on one more thing."]),
  claimed: () => pick(["The databanks have been updated.", "A new signature in the timestream.", "History has a new entry."]),
  freed: () => pick(["A role in history has opened.", "The timestream has a vacancy.", "Someone will have to fill these boots."]),
  thread: () => pick(["A new story has begun.", "My sensors detect plot.", "New activity in the timestream."]),
  bump: (name: string) => pick([`**${name}** would like this story to continue. So would I.`, `**${name}** asked me to give this one a gentle prod.`]),
  boss: () => pick(["Somebody has to do something about this. I checked, and it is one of you.", "Threat level: rising. Volunteers, please.", "I have calculated the odds. I will not be sharing them.", "This is the part where heroes are needed."]),
  bossFight: () => pick(["It has begun. History is taking notes, and so am I.", "The line is drawn. I am keeping score."]),
  skirmish: () => pick(["Two sides, and there is still room on them. I would pick one before one picks you.", "A disagreement is being scheduled. Apply within.", "Teams are forming. I have been asked not to have a favorite."]),
  skirmishFight: () => pick(["Both sides have stopped talking. I am keeping score.", "It has begun. Please do not hit your own team."]),
  comic: () => pick(["New comic day. My favourite of all the days.", "Fresh ink detected on the comic rack.", "The presses have stopped. This is what came out."]),
  issue: () => pick(["The next issue is out. I have not looked at the last page. Much.", "To be continued is over. This is the continued.", "Another issue has reached the rack."]),
  month: () => pick(["The votes are counted. I checked them twice.", "The people have spoken, and they have good taste."]),
  fight: () => pick(["Combat detected. Please stand behind the yellow line.", "Hostilities have commenced. I am keeping score."]),
  soon: () => pick(["My databanks suggest you prepare.", "I have seen how this goes. You will want to be there.", "Punctuality is a virtue in every century."]),
  roll: (total: number, best: number | null) => (best && total === best ? "Statistically improbable. Well done." : best && total === 1 ? "I will not log that one, as a kindness." : null),
  dm: {
    MODERATION: () => pick(["A decision has come in from the moderators.", "Your file has been updated."]),
    COMBAT: () => pick(["Your attention is required.", "Threat assessment:"]),
    THREAD: () => pick(["A note about one of your threads.", "Your thread requires attention."]),
    REPLY: () => pick(["Someone is talking about you.", "You have a reply."]),
    COINS: () => pick(["Good news for your balance.", "Funds received."]),
    BOOSTER: () => pick(["About your boost.", "Your support has been logged.", "A note about your booster perks."]),
    WANTED: () => pick(["A wish of yours is on record.", "About that character you were hoping for."]),
    COMIC: () => pick(["News from the comic rack.", "Something for your Long Box.", "The editors have a note for you."]),
    PHONE: () => pick(["Your phone is buzzing.", "One new message.", "Somebody is trying to reach you."]),
    QUEUE: () => pick(["The queue is waiting.", "Moderator attention requested."]),
  } as Record<string, () => string>,
};
