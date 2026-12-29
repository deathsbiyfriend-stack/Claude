"use client";
import type { ThreadChoice } from "@/lib/comics/read";
import { Finder } from "./finder";

export type Thread = Pick<ThreadChoice, "id" | "title" | "board" | "posts">;

export const ThreadLine = ({ thread: t }: { thread: Thread }) => (
  <span className="min-w-0 flex-1">
    <span className="block font-bold [overflow-wrap:anywhere]">{t.title}</span>
    <span className="block text-sm text-muted-foreground">
      {t.board}, {t.posts} {t.posts === 1 ? "post" : "posts"}
    </span>
  </span>
);

export const ThreadFinder = ({ onPick, skip }: { onPick: (t: Thread) => void; skip: string[] }) => (
  <Finder<Thread> id="find-thread" from="/api/comics/threads?q=" read={(r: never) => (r as { threads: Thread[] }).threads} row={(t) => <ThreadLine thread={t} />} onPick={onPick} skip={skip} label="Find a thread" placeholder="Find a thread you wrote in" empty="Every story you wrote in is in a comic already, or you have not written one yet." />
);
