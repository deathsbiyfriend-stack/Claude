import { describe, expect, it, vi } from "vitest";
import { rangeOf } from "./clips";

vi.mock("./db", () => ({ db: {} }));

describe("a part of a clip", () => {
  it.each([
    ["bytes=0-", [0, 999]],
    ["bytes=0-1", [0, 1]],
    ["bytes=900-5000", [900, 999]],
    ["bytes=-100", [900, 999]],
    ["bytes=-5000", [0, 999]],
    ["bytes=1000-", null],
    ["bytes=5-2", null],
    ["bytes=-0", null],
    ["bytes=-", null],
    ["bytes=0-1,4-5", null],
  ])("%s", (asked, wanted) => expect(rangeOf(asked, 1000)).toEqual(wanted));
});
