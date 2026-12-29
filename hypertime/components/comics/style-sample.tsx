"use client";
import { useMemo } from "react";
import { fillPages, type Scene } from "@/lib/comics/compose";
import { DEFAULT_DRESS, type Interior } from "@/lib/comics/interior";
import type { Segment } from "@/lib/comics/lettering";
import type { IssueReading } from "@/lib/comics/read";
import { ComicLeaf, type Leaf } from "./page/view";

const s = (type: Segment["type"], content: string): Segment => ({ type, content });
const face = (name: string, picture: string, color: string) => ({ id: null, name, pictures: [`/art/portraits/${picture}.webp`], color });
const [BAT, FLASH, WONDER] = [face("Batman", "batman", "#4a6fb5"), face("The Flash", "flash", "#d3202a"), face("Wonder Woman", "wonder-woman", "#d9a520")];

/** A made-up page, for showing what a style looks like before there is anything to read. */
const SHORT: Scene[] = [
  { id: "a", speaker: BAT, paragraphs: [[s("NARRATION", "Meanwhile, across the bay")], [s("DIALOGUE", "He was here.")]] },
  { id: "b", speaker: FLASH, paragraphs: [[s("THOUGHT", "Not again.")]] },
  { id: "c", speaker: WONDER, paragraphs: [[s("SFX", "KRAK!")]] },
  { id: "d", speaker: BAT, paragraphs: [[s("WHISPER", "Stay down.")]] },
  { id: "e", speaker: FLASH, paragraphs: [[s("SCREAM", "MOVE!")]] },
  { id: "f", speaker: null, paragraphs: [[s("TEXT", "The rain does not stop.")]] },
];
/** Every voice once, for the lettering tab. */
const VOICES: Scene[] = [
  { id: "a", speaker: null, paragraphs: [[s("NARRATION", "Meanwhile, on the roof of the Planet")]] },
  { id: "b", speaker: BAT, paragraphs: [[s("DIALOGUE", "We should go. Now.")]] },
  { id: "c", speaker: FLASH, paragraphs: [[s("THOUGHT", "He never says why.")]] },
  { id: "d", speaker: WONDER, paragraphs: [[s("WHISPER", "Somebody is on the stairs.")]] },
  { id: "e", speaker: null, paragraphs: [[s("SFX", "KRAKOOM!")]] },
  { id: "f", speaker: FLASH, paragraphs: [[s("SCREAM", "GET DOWN!"), s("TEXT", "The window went first. Then the wall.")]] },
];

/** An issue that nobody wrote, in this style. */
export const sampleIssue = (interior: Interior): IssueReading => ({
  id: "sample", runId: "sample", runTitle: "Your comic", runSubtitle: null, type: "ONGOING_SERIES", status: "DRAFT", rating: "TEEN", number: 1, title: null, publisher: "SKEPSEIS COMICS", imprint: null, words: 0, publishedAt: null, owner: "",
  interior, dress: DEFAULT_DRESS, grid: null, shape: null, cover: null, accent: null, splash: null, recap: null, credits: [], scenes: [], place: null, ads: { mid: [], end: [], back: [] }, pinUps: [], previous: null, next: null, teaser: null, letters: [], soapbox: null, threadId: "", bosses: [],
});
export function sampleLeaf(interior: Interior, voices = false): Leaf {
  const page = fillPages(voices ? VOICES : SHORT, voices ? { page: { ...interior.page, grid: "CLASSIC_6", shape: interior.page.shape === "VERTICAL_STRIP" ? "STANDARD" : interior.page.shape } } : interior)[0];
  return { key: `sample:${voices}`, issueId: "sample", at: 0, kind: "panels", page, number: 1 };
}

export function StyleSample({ interior }: { interior: Interior }) {
  const leaf = useMemo(() => sampleLeaf(interior), [interior]);
  return (
    <span className="block overflow-hidden rounded-sm" aria-hidden inert>
      <ComicLeaf leaf={leaf} issue={sampleIssue(interior)} sizes="200px" />
    </span>
  );
}
