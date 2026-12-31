import { describe, expect, it, vi } from "vitest";
import { FACTIONS } from "../factions";
import { CHOICES } from "./menus";
import { core, fit } from "./names";

vi.mock("../db", () => ({ db: {} }));

/** A server that has been running for a while: its own spellings, and four roles that are there twice. */
const SERVER = ["Admin", "Co-Owner", "˙⋆✮ Moderator ✮⋆.°", "˙⋆✮ Bots ✮⋆.°", "Speed Force Red", "Mercenary Orange", "Amazon Gold", "Lantern Green", "Atlantean Teal", "Fortress Ice", "Kryptonian Blue", "Star Sapphire Violet", "Gotham Slate", "Harley Pink", "Trench coat tan", "Trenchcoat Tan", "Wonder Woman", "🌊 Ocean Blue Fan 🌊", "Status", "˙⋆✮ Player ✮⋆.°", "˙⋆✮ Linked ✮⋆.°", "˙⋆✮ Booster ✮⋆.°", "𝐒𝐊𝐄𝐄𝐓𝐒", "Some Bot", "Affiliations", "Justice League", "Justice League International", "Justice League Task Force", "Justice League Dark", "Green Lantern Corps", "Cadmus", "Checkmate", "Birds of Prey", "League of Assassins", "Legion of Super-Heroes", "Legion of Doom", "Doom Patrol", "Titans", "H.I.V.E.", "Young Justice", "Suicide Squad", "WildStorm", "Gotham Knights", "Pings", "Event Pings", "Free Character Pings", "Fight Pings", "Gaming Ping", "Connections Request", "RP Request", "Self Roles", "Man", "Woman", "Genderfluid", "Nonbinary", "He/Him", "She/her", "They/Them", "Any Pronouns", "18 to 24", "25 to 34", "DMs open", "Ask to DM", "DMs closed", "Eastern Time", "Mountain time", "UK & Ireland Time", "Central Europe Time", "Central Time", "Long replies", "Short replies", "Writes daily", "Writes weekly", "Helps Beginners", "Philippines and Singapore time", "UK and Ireland time", "Argentina time", "35 or over", "Pacific time", "Connections", "RP requests", "Partnerships", "New to roleplay", "Eastern Australia time"];
const like = (choice: string) => SERVER.flatMap((name) => (fit(choice, name) ? [{ name, how: fit(choice, name)! }] : [])).sort((a, b) => a.how - b.how).map((x) => x.name);

describe("finding the role the server already has", () => {
  it("knows every one a busy server has, and sees the four that are there twice", () => {
    const twice = Object.fromEntries(CHOICES.map((c) => [c, like(c)]).filter(([, names]) => names.length > 1));
    expect(twice).toEqual({ "Trench coat tan": ["Trenchcoat Tan", "Trench coat tan"], Connections: ["Connections Request", "Connections"], "RP requests": ["RP Request", "RP requests"], "UK and Ireland time": ["UK & Ireland Time", "UK and Ireland time"] });
    const none = CHOICES.filter((c) => like(c).length === 0);
    expect(none).toEqual(["Hawaii time", "Alaska time", "Atlantic time", "Brazil time", "West Africa time", "Eastern Europe time", "South Africa time", "East Africa time", "Gulf time", "Pakistan time", "India time", "Indochina time", "Japan and Korea time", "New Zealand time", "Ask my pronouns"]);
  });

  it("never gives one role to two choices, or a team's role to any", () => {
    for (const name of [...SERVER, ...FACTIONS.map((f) => f.name)]) expect(CHOICES.filter((c) => fit(c, name)).length, name).toBeLessThanOrEqual(1);
    for (const { name } of FACTIONS) expect(CHOICES.some((c) => fit(c, name)), name).toBe(false);
    for (const choice of CHOICES) expect(CHOICES.filter((c) => c !== choice && fit(c, choice)), choice).toEqual([]);
  });

  it("knows the usual ways to write them", () => {
    for (const [choice, names] of Object.entries({
      "Event pings": ["Event Ping", "🌋┃event-ping", "𝐄𝐯𝐞𝐧𝐭 𝐏𝐢𝐧𝐠𝐬", "Event Notifications"],
      "18 to 24": ["18-24", "18–24", "18 - 24"],
      "35 or over": ["35+", "35 and over", "35 & up"],
      "Eastern time": ["EST", "Eastern Standard Time", "Eastern Timezone", "EST / EDT"],
      "UK and Ireland time": ["GMT", "UK/Ireland Time", "UK Time"],
      Woman: ["Female", "Women"],
      Nonbinary: ["Non-Binary", "Non binary", "Enby"],
      "She/her": ["She / Her", "she/her/hers"],
      "DMs open": ["DM Open", "Open DMs", "DMs: Open"],
      "Speed Force red": ["Red", "🔴 Red"],
      "RP requests": ["RP Request", "Roleplay Requests"],
    }))
      for (const name of names) expect(fit(choice, name), `${choice}: ${name}`).toBeTruthy();
  });

  it("leaves names alone that could mean something else", () => {
    for (const name of ["Events", "Event Team", "Gold", "Ice", "Red Hood", "Wonder Woman", "Superman", "Art", "Central City", "Eat", "Connection Mods", "RP Mod", "18+", "Time", "Ping", "Pings", "Status", "🔥", ""]) expect(CHOICES.filter((c) => fit(c, name)), name).toEqual([]);
  });

  it("puts people's own spelling before the one Skeets writes", () => {
    expect([fit("Connections", "CONNECTIONS"), fit("Connections", "Connections Request"), fit("Connections", "Connections")]).toEqual([1, 2, 3]);
    expect(core("🔥")).toBe("");
  });
});
