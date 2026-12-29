"use client";
import { useEffect, useState } from "react";
import type { LetterFont, Letters, PrintFont } from "@/lib/comics/letters";

const kept = new Map<PrintFont, Promise<LetterFont>>();
const here: Letters = {};
function load(key: PrintFont) {
  if (!kept.has(key)) {
    const file = fetch(`/art/letters/${key}.json`).then((r) => {
      if (!r.ok) throw new Error(`${key} did not arrive`);
      return r.json() as Promise<LetterFont>;
    });
    file.then((font) => (here[key] = font), () => kept.delete(key));
    kept.set(key, file);
  }
  return kept.get(key)!;
}

/** The outlines of these fonts, once they are all here. While others are on their way, the ones from before stay. */
export function useLetters(keys: PrintFont[]): Letters | null {
  const name = [...new Set(keys)].sort().join(" ");
  const [ready, setReady] = useState<Letters | null>(null);
  useEffect(() => {
    let gone = false;
    let tries = 0;
    const go = () =>
      Promise.all(name.split(" ").map((k) => load(k as PrintFont))).then(
        () => !gone && setReady({ ...here }),
        () => !gone && ++tries < 4 && setTimeout(go, 800 * tries),
      );
    void go();
    return () => void (gone = true);
  }, [name]);
  return ready;
}
