/** The forum's own marks: see lib/ink.ts. */
export const OUR_MARKS = /\[\/?(?:(?:color|size|font)(?:=[^\]\n]*)?|u|left|center|centre|right|justify)\]/gi;

/** A post as plain words on one line: no Markdown, no marks of ours, no pictures, and no link addresses. */
export const bareText = (content: string) =>
  content
    .replace(OUR_MARKS, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/[*_~`|\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
