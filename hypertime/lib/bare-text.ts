/** A post as plain words on one line: no Markdown, no colour marks, no pictures, and no link addresses. */
export const bareText = (content: string) =>
  content
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[\/?(?:u|color)(?:=[^\]]*)?\]/gi, "")
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/[*_~`|\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
