"use client";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ReaderIssue } from "@/lib/comics/read";
import { issueName } from "@/lib/comics/kinds";
import { ComicCover } from "./cover";
import { Finder } from "./finder";
import { Sequence } from "./sequence";

export type Listed = Pick<ReaderIssue, "id" | "runTitle" | "number" | "title" | "cover" | "note">;
export const IssueLine = ({ issue: i }: { issue: Listed }) => (
  <>
    <ComicCover cover={i.cover} title={i.runTitle} number={i.number} sizes="40px" className="w-10 shrink-0" />
    <span className="min-w-0 flex-1">
      <span className="block font-bold [overflow-wrap:anywhere]">{issueName(i.runTitle, i.number)}</span>
      {i.title && <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">{i.title}</span>}
    </span>
  </>
);

/** Finds issues and puts them in a row: for a reading order, with notes, and for a book, without. */
export function IssueListEditor({ issues, onChange, notes, mine, most }: { issues: Listed[]; onChange: (issues: Listed[]) => void; notes?: boolean; /** Only issues of comics they work on. */ mine?: boolean; most: number }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div>
        {issues.length === 0 ? (
          <p className="rounded-md border-2 border-dashed border-input p-6 text-muted-foreground">No issues yet. Find the first one and press it.</p>
        ) : (
          <Sequence items={issues} onChange={onChange} name={(i) => issueName(i.runTitle, i.number)}>
            {(i, at) => (
              <div>
                <div className="flex items-center gap-3">
                  <span className="w-6 shrink-0 text-right font-bold text-muted-foreground">{at + 1}</span>
                  <IssueLine issue={i} />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Take ${issueName(i.runTitle, i.number)} out`} onClick={() => onChange(issues.filter((x) => x.id !== i.id))}>
                    <X />
                  </Button>
                </div>
                {notes && <Input value={i.note ?? ""} maxLength={200} onChange={(e) => onChange(issues.map((x) => (x.id === i.id ? { ...x, note: e.target.value } : x)))} aria-label={`A note about ${issueName(i.runTitle, i.number)}`} placeholder="Why here? (optional)" className="mt-2 ml-9 h-9 w-[calc(100%-2.25rem)]" />}
              </div>
            )}
          </Sequence>
        )}
      </div>
      <div className="lg:sticky lg:top-24">
        <h2 className="mb-2 text-xl">Add issues</h2>
        {issues.length >= most ? <p className="text-muted-foreground">It is full.</p> : <Finder<Listed> id="find-issue" from={`/api/comics/issues?${mine ? "mine=1&" : ""}q=`} read={(r: never) => (r as { issues: Listed[] }).issues} row={(i) => <IssueLine issue={i} />} onPick={(i) => onChange([...issues, { ...i, note: null }])} skip={issues.map((i) => i.id)} label="Find an issue" placeholder={mine ? "Find an issue of yours" : "Title, or title #3"} empty={mine ? "None of your comics is out yet. Issues can go in a book once their comic is on the rack." : "There is nothing on the rack yet."} />}
      </div>
    </div>
  );
}
