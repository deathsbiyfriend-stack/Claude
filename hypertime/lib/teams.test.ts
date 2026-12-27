import { describe, expect, it } from "vitest";
import { characterSchema } from "./schemas";
import { MOST_TEAMS, moveTeam, teamLine } from "./teams";

describe("a character's teams", () => {
  it("start with the main one, and later ones line up behind it", () => {
    expect(moveTeam([], "a", "join")).toEqual(["a"]);
    expect(moveTeam(["a"], "b", "join")).toEqual(["a", "b"]);
    expect(moveTeam(["a", "b"], "a", "join")).toEqual(["a", "b"]);
  });

  it("can change which is the main one without losing any", () => {
    expect(moveTeam(["a", "b", "c"], "c", "main")).toEqual(["c", "a", "b"]);
    expect(moveTeam(["a"], "b", "main")).toEqual(["b", "a"]);
    expect(moveTeam([], "a", "main")).toEqual(["a"]);
  });

  it("move up when the main one is left", () => {
    expect(moveTeam(["a", "b", "c"], "a", "leave")).toEqual(["b", "c"]);
    expect(moveTeam(["a"], "b", "leave")).toEqual(["a"]);
    expect(moveTeam(["a"], "a", "leave")).toEqual([]);
  });

  it("read as a line", () => {
    expect(teamLine([])).toBe("");
    expect(teamLine(["Justice League"])).toBe("Justice League");
    expect(teamLine(["Justice League", "Gotham Knights", "Teen Titans"])).toBe("Justice League, also Gotham Knights and Teen Titans");
  });

  it("are counted once each on a sheet, and at most five", () => {
    const { factionIds } = characterSchema.shape;
    const ids = Array.from({ length: MOST_TEAMS + 1 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
    expect(factionIds.parse([ids[1], ids[0], ids[1]])).toEqual([ids[1], ids[0]]);
    expect(factionIds.safeParse(ids).success).toBe(false);
    expect(factionIds.parse(undefined)).toBeUndefined();
  });
});
