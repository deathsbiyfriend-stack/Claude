/** One spelling for every way of writing a name: "The Flash" and "flash", or "Spider Man" and "spider-man". */
export const nameKey = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/^\s*the\s+(?=\S)/, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .slice(0, 60);
