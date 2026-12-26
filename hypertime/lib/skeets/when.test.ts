import { describe, expect, it } from "vitest";
import { BadDate, readWhen } from "./when";

const now = new Date("2026-12-26T18:00:00Z"); // a Saturday, 1pm in New York
const at = (day: string, time: string, zone = "America/New_York") => readWhen(day, time, zone, now).toISOString();

describe("readWhen", () => {
  it("reads days the way people type them", () => {
    for (const day of ["2027-01-08", "1/8/2027", "1/8", "Jan 8", "8 January", "january 8th, 2027"]) expect(at(day, "8pm"), day).toBe("2027-01-09T01:00:00.000Z");
    expect(at("tomorrow", "9:30 am")).toBe("2026-12-27T14:30:00.000Z");
    expect(at("Friday", "20:00")).toBe("2027-01-02T01:00:00.000Z");
    expect(at("saturday", "8pm")).toBe("2027-01-03T01:00:00.000Z"); // the next one, not today
    expect(at("tonight", "8 p.m.")).toBe("2026-12-27T01:00:00.000Z");
  });

  it("follows clock changes and other time zones", () => {
    expect(at("2027-07-04", "12pm")).toBe("2027-07-04T16:00:00.000Z");
    expect(at("2027-03-14", "8am")).toBe("2027-03-14T12:00:00.000Z"); // the morning the clocks go forward
    expect(at("2027-01-08", "20:00", "Asia/Kolkata")).toBe("2027-01-08T14:30:00.000Z");
    expect(at("2027-01-08", "12am", "UTC")).toBe("2027-01-08T00:00:00.000Z");
  });

  it("refuses what it cannot be sure of", () => {
    for (const [day, time] of [["someday", "8pm"], ["2027-02-30", "8pm"], ["13/40", "8pm"], ["tomorrow", "8"], ["tomorrow", "25:00"], ["tomorrow", "13pm"], ["today", "9am"], ["2020-01-01", "8pm"]]) expect(() => at(day, time), `${day} ${time}`).toThrow(BadDate);
    expect(() => at("tomorrow", "8pm", "Gotham/City")).toThrow(BadDate);
  });
});
