import { expect, test } from "vitest";
import { nameKey } from "./names";

test("different spellings of one name match", () => {
  expect(nameKey("The Flash")).toBe(nameKey(" flash "));
  expect(nameKey("Spider-Man")).toBe(nameKey("spider man"));
  expect(nameKey("Ra's al Ghul")).toBe(nameKey("Ra’s Al Ghūl"));
  expect(nameKey("Ｒａｖｅｎ")).toBe("raven");
});

test("different names do not", () => {
  expect(nameKey("Theo")).toBe("theo");
  expect(nameKey("The")).toBe("the");
  expect(nameKey("Robin")).not.toBe(nameKey("Red Robin"));
});

test("a name with nothing in it has no key", () => {
  expect(nameKey("!!!")).toBe("");
});
