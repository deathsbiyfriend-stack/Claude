"use client";
import { useCallback, useEffect, useState } from "react";

/** Text that survives a reload or a wrong click. Kept in this browser only, and cleared once it is sent. */
export function useDraft(key: string, initial = "") {
  const [text, setText] = useState(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`draft:${key}`);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage only exists after the first render
      if (saved) setText(saved);
    } catch {} // private browsing can refuse storage; the box still works
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    try {
      if (text && text !== initial) localStorage.setItem(`draft:${key}`, text);
      else localStorage.removeItem(`draft:${key}`);
    } catch {}
  }, [key, text, ready, initial]);
  const clear = useCallback(() => setText(""), []);
  return [text, setText, clear] as const;
}
