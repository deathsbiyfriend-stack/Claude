"use client";
import type { ClipboardEvent } from "react";
import { toast } from "sonner";
import { fit, fromCopy } from "@/lib/paste";

/** For a box whose words are shown with their formatting. What somebody copied from Google Docs or Word keeps its looks. */
export function pasteStyled(e: ClipboardEvent<HTMLTextAreaElement>) {
  const box = e.currentTarget;
  const plain = e.clipboardData.getData("text/plain");
  const html = e.clipboardData.getData("text/html");
  if (!plain.trim() && !html) return;
  let copied;
  try {
    // Reading a page this way runs nothing in it and loads nothing from it.
    copied = fromCopy(html ? new DOMParser().parseFromString(html, "text/html").body : null, plain);
  } catch (error) {
    // Plain words are better than no words.
    console.error("Could not read what was pasted", error);
    return;
  }
  if (copied.pictures > 0) toast.info(copied.pictures === 1 ? "The picture did not come along" : "The pictures did not come along", { description: "Words can be pasted from a document, but pictures have to be added by themselves." });
  const text = fit(copied.text, box.value.slice(0, box.selectionStart), box.value.slice(box.selectionEnd));
  if (!text || text === plain) return;
  e.preventDefault();
  // Goes in the way typing does, so the phone's or browser's own undo can take it back out.
  if (document.execCommand("insertText", false, text)) return;
  box.setRangeText(text, box.selectionStart, box.selectionEnd, "end");
  box.dispatchEvent(new Event("input", { bubbles: true }));
}
