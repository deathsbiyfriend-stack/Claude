import { describe, expect, it } from "vitest";
import { banMessage, whyNotBan } from "./ban-rules";

const person = (id: string, role: "USER" | "MODERATOR" | "ADMIN") => ({ id, role });
const player = person("p", "USER"), mod = person("m", "MODERATOR"), admin = person("a", "ADMIN");

describe("who can ban whom", () => {
  it("lets moderators and admins ban players", () => {
    expect(whyNotBan(mod, player)).toBeNull();
    expect(whyNotBan(admin, player)).toBeNull();
  });
  it("lets only admins ban moderators", () => {
    expect(whyNotBan(admin, mod)).toBeNull();
    expect(whyNotBan(person("m2", "MODERATOR"), mod)).toMatch(/Only an admin/);
  });
  it("never lets anyone ban an admin, themselves, or anyone at all as a player", () => {
    expect(whyNotBan(person("a2", "ADMIN"), admin)).toMatch(/Admins cannot/);
    expect(whyNotBan(mod, mod)).toMatch(/yourself/);
    expect(whyNotBan(player, person("p2", "USER"))).toMatch(/Only moderators/);
  });
});

describe("what a banned player reads", () => {
  it("gives the end and the reason", () => {
    expect(banMessage({ until: new Date("2027-01-03T09:05:00Z"), reason: "Spam." })).toBe("This account is banned until January 3, 2027 at 9:05 AM UTC. Reason: Spam.");
  });
  it("says when there is no end", () => {
    expect(banMessage({ until: null, reason: "Spam." })).toBe("This account is banned permanently. Reason: Spam.");
  });
});
