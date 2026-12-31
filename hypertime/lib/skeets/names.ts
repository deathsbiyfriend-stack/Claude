const SMALL = Object.fromEntries([..."ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘꞯʀꜱᴛᴜᴠᴡxʏᴢ"].map((c, i) => [c, String.fromCharCode(97 + i)]));
SMALL["ǫ"] = "q";

/** What a channel or role is called underneath the emoji, dividers and look-alike letters: "📰┃𝗻𝗲𝘄𝘀" is "news". */
export const plainName = (name: string) =>
  [...name.normalize("NFKC")]
    .map((c) => SMALL[c] ?? c)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const SMALL_WORDS = new Set(["and", "or", "the", "to"]);
/** A name without its small words, its endings and its gaps, so "UK & Ireland Time" and "UK and Ireland time" are one, and so are "Trenchcoat Tan" and "Trench coat tan". */
export const core = (name: string) =>
  plainName(name)
    .split("-")
    .filter((w) => !SMALL_WORDS.has(w))
    .map((w) => (w.length > 2 ? w.replace(/ies$/, "y").replace(/s$/, "") : w))
    .join("");

/** What people call these roles on their own servers. A name that could just as well mean something else ("Gold", "Events", "Art") is left out on purpose. */
const ALSO: Record<string, string[]> = {
  Player: ["Forum User"],
  "Event pings": ["Event alerts", "Event notifications", "Events ping"],
  "Free character pings": ["Free characters", "Free character alerts", "Open character pings", "Free canon pings"],
  "Fight pings": ["Fight alerts", "Battle pings", "Combat pings"],
  "Gaming Ping": ["Game ping", "Gamer ping"],
  Partnerships: ["Partnership ping", "Partner ping"],
  Connections: ["Connections request", "Connection ping"],
  "RP requests": ["Roleplay request", "RP ping", "Roleplay ping", "RP request ping"],
  Woman: ["Women", "Female"],
  Man: ["Men", "Male"],
  Nonbinary: ["Enby", "NB"],
  "She/her": ["She/her/hers"],
  "He/him": ["He/him/his"],
  "They/them": ["They/them/theirs"],
  "Any pronouns": ["Any/all", "Any/all pronouns", "All pronouns"],
  "Ask my pronouns": ["Ask pronouns", "Ask for pronouns", "Ask for my pronouns", "Ask me my pronouns"],
  "18 to 24": ["Ages 18-24", "18-24 years"],
  "25 to 34": ["Ages 25-34", "25-34 years"],
  "35 or over": ["35+", "35 and up", "35 or older", "35 plus", "Over 35"],
  "DMs open": ["Open DMs", "DMs are open"],
  "Ask to DM": ["Ask for DMs", "Ask before DM", "Ask before DMing", "DMs ask", "DMs: ask first"],
  "DMs closed": ["Closed DMs", "DMs are closed", "No DMs"],
  "Short replies": ["Short reply writer"],
  "Long replies": ["Long reply writer"],
  "Writes daily": ["Daily writer"],
  "Writes weekly": ["Weekly writer"],
  "New to roleplay": ["New to RP", "New to roleplaying"],
  "Helps beginners": ["Beginner helper", "Beginner friendly"],
  "Speed Force red": ["Red"],
  "Mercenary orange": ["Orange"],
  "Amazon gold": ["Yellow"],
  "Lantern green": ["Green"],
  "Atlantean teal": ["Teal"],
  "Kryptonian blue": ["Blue"],
  "Star Sapphire violet": ["Violet", "Purple"],
  "Harley pink": ["Pink"],
  "Trench coat tan": ["Tan", "Brown"],
  "Gotham slate": ["Slate", "Grey", "Gray"],
  "Fortress ice": ["Light blue"],
  "Hawaii time": ["HST"],
  "Alaska time": ["AKST", "AKDT"],
  "Pacific time": ["PST", "PDT", "PST/PDT", "US Pacific"],
  "Mountain time": ["MST", "MDT", "MST/MDT", "US Mountain"],
  "Central time": ["CST", "CDT", "CST/CDT", "US Central"],
  "Eastern time": ["EST", "EDT", "EST/EDT", "US Eastern"],
  "Atlantic time": ["AST", "ADT", "AST/ADT"],
  "Brazil time": ["BRT"],
  "UK and Ireland time": ["GMT", "BST", "GMT/BST", "UK time", "British time"],
  "Central Europe time": ["CET", "CEST", "CET/CEST", "Central European time"],
  "Eastern Europe time": ["EET", "EEST", "EET/EEST", "Eastern European time"],
  "South Africa time": ["SAST"],
  "Pakistan time": ["PKT"],
  "India time": ["IST", "Indian time"],
  "Philippines and Singapore time": ["Philippine time", "Singapore time", "PHT", "SGT"],
  "Japan and Korea time": ["Japan time", "Korea time", "JST", "KST"],
  "Eastern Australia time": ["AEST", "AEDT", "AEST/AEDT", "Australian Eastern time"],
  "New Zealand time": ["NZST", "NZDT", "NZST/NZDT"],
};

/** Everything a choice may be called, worked out once. "Eastern time" may say "Eastern Standard Time" or "Eastern Timezone" as well. */
const spellings = new Map<string, Set<string>>();
function spellingsOf(choice: string) {
  let known = spellings.get(choice);
  if (!known) {
    const all = [choice, ...(ALSO[choice] ?? [])];
    const zones = all.filter((n) => / time$/.test(n)).flatMap((n) => [n.replace(/time$/, "standard time"), n.replace(/time$/, "timezone")]);
    spellings.set(choice, (known = new Set([...all, ...zones].map(core))));
  }
  return known;
}

/**
 * How well a role's name fits a choice in the menus, the smallest number first, or null for not at all.
 * 1 is the same name in people's own lettering, 2 is one that means the same, and 3 is letter for letter what
 * Skeets writes. That one comes last because he may have made it himself, before he knew the role people had already.
 */
export function fit(choice: string, role: string): 1 | 2 | 3 | null {
  if (role === choice) return 3;
  if (plainName(role) === plainName(choice)) return 1;
  return spellingsOf(choice).has(core(role)) ? 2 : null;
}
