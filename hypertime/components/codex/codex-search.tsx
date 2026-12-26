"use client";
import { Search } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, errorMessage, useRequest } from "@/lib/client";
import { categoryLabel } from "@/lib/codex-labels";
import type { CodexDraft, WikiResult } from "@/lib/codex";
import { isMod } from "@/lib/roles";
import { FormError } from "../field";
import { Story } from "../story";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";
import { useViewer } from "../viewer-context";
import { EntryGrid, type EntryCard } from "./entry-grid";

type Found<T> = { state: "idle" } | { state: "loading"; previous: T[] } | { state: "done"; items: T[] } | { state: "error"; message: string };

function useSearch<T>(query: string, url: string | null, pick: (data: never) => T[], delay: number): Found<T> {
  const [found, setFound] = useState<Found<T>>({ state: "idle" });
  useEffect(() => {
    if (!url) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clears results when the box is emptied
      setFound({ state: "idle" });
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setFound((f) => ({ state: "loading", previous: f.state === "done" ? f.items : f.state === "loading" ? f.previous : [] }));
      try {
        setFound({ state: "done", items: pick((await api(url, { signal: abort.signal })) as never) });
      } catch (e) {
        if (!abort.signal.aborted) setFound({ state: "error", message: errorMessage(e) });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `url` already contains the query, and `pick` never changes
  }, [url, delay]);
  return query ? found : { state: "idle" };
}

/** One box, two shelves: entries already in the Codex, then pages on the wiki that could join them. */
export function CodexSearch({ children }: { children: ReactNode }) {
  const viewer = useViewer();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<WikiResult | null>(null);
  const query = text.trim();
  const ours = useSearch<EntryCard>(query, query ? `/api/codex?q=${encodeURIComponent(query)}` : null, (d: { entries: EntryCard[] }) => d.entries, 200);
  const wiki = useSearch<WikiResult>(query, viewer && query.length >= 2 ? `/api/codex/wiki?q=${encodeURIComponent(query)}` : null, (d: { results: WikiResult[] }) => d.results, 450);
  const entries = ours.state === "done" ? ours.items : ours.state === "loading" ? ours.previous : [];
  const pages = wiki.state === "done" ? wiki.items : wiki.state === "loading" ? wiki.previous : [];

  return (
    <>
      <div className="relative max-w-2xl">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Speed Force, Arkham, Kryptonite" aria-label="Search the Codex" className="h-14 pl-12 !text-xl" />
      </div>

      {!query ? (
        <div className="mt-10">{children}</div>
      ) : (
        <div className="mt-9 space-y-12" aria-live="polite">
          <section>
            <h2 className="mb-4 text-3xl">In the Codex</h2>
            {ours.state === "error" ? (
              <FormError>{ours.message}</FormError>
            ) : entries.length > 0 ? (
              <EntryGrid entries={entries} showCategory />
            ) : (
              <p className="text-lg text-muted-foreground">{ours.state === "done" ? `Nothing about “${query}” yet.` : "Searching"}</p>
            )}
          </section>
          {viewer && query.length >= 2 && (
            <section>
              <h2 className="mb-1 text-3xl">On the DC Database wiki</h2>
              <p className="mb-4 text-muted-foreground">{isMod(viewer) ? "Preview a page, then import it as a draft." : "Preview any page. Moderators decide what joins the Codex."}</p>
              {wiki.state === "error" ? (
                <FormError>{wiki.message}</FormError>
              ) : pages.length > 0 ? (
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {pages.map((p) => (
                    <li key={p.title}>
                      <button type="button" onClick={() => setPreview(p)} className="flex h-full w-full items-center gap-3.5 overflow-hidden rounded-md border border-input text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60">
                        <span className="relative h-20 w-16 shrink-0 bg-well">{p.thumbnail && <Image src={p.thumbnail} alt="" fill sizes="64px" className="object-cover object-top" />}</span>
                        <span className="min-w-0 py-2 pr-3">
                          <span className="block leading-tight font-bold [overflow-wrap:anywhere]">{p.title}</span>
                          <span className="text-sm text-muted-foreground">
                            {categoryLabel(p.category)}
                            {p.imported && ", already in the Codex"}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-lg text-muted-foreground">{wiki.state === "done" ? "The wiki has no page like that." : "Searching"}</p>
              )}
            </section>
          )}
        </div>
      )}
      <WikiPreview page={preview} onClose={() => setPreview(null)} />
    </>
  );
}

function WikiPreview({ page, onClose }: { page: WikiResult | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(page)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">{page && <PreviewBody key={page.title} page={page} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function PreviewBody({ page, onClose }: { page: WikiResult; onClose: () => void }) {
  const viewer = useViewer();
  const router = useRouter();
  const [draft, setDraft] = useState<CodexDraft | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { run, pending, error } = useRequest();
  useEffect(() => {
    const abort = new AbortController();
    api<{ draft: CodexDraft }>(`/api/codex/wiki?title=${encodeURIComponent(page.title)}`, { signal: abort.signal })
      .then((d) => setDraft(d.draft))
      .catch((e) => !abort.signal.aborted && setFailed(errorMessage(e)));
    return () => abort.abort();
  }, [page.title]);

  return (
    <>
      <DialogTitle className="pr-10 text-3xl">{page.title}</DialogTitle>
      <DialogDescription>
        From the{" "}
        <a className="inline-link" href={page.url} target="_blank" rel="noopener noreferrer">
          DC Database wiki
        </a>
        , CC BY-SA
      </DialogDescription>
      {failed && <FormError>{failed}</FormError>}
      {!failed && !draft && <p className="py-10 text-muted-foreground">Fetching the page</p>}
      {draft && (
        <>
          <div className="max-h-[55dvh] overflow-y-auto pr-2" tabIndex={0} role="region" aria-label={`Preview of ${page.title}`}>
            {draft.imageUrl && <Image src={draft.imageUrl} alt="" width={400} height={500} className="float-right mb-3 ml-5 h-auto w-32 rounded-sm sm:w-44" />}
            <Story compact>{draft.content.slice(0, 6000)}</Story>
          </div>
          {isMod(viewer) && (
            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <Button
                variant="gold"
                disabled={pending || page.imported}
                onClick={() =>
                  run(async () => {
                    const { id } = await api<{ id: string }>("/api/codex/import", { json: { title: page.title } });
                    toast.success("Imported as a draft", { description: "Edit it, add a note, then approve it for everyone." });
                    onClose();
                    router.push(`/codex/${id}`);
                    router.refresh();
                  })
                }
              >
                {pending ? "Importing" : page.imported ? "Already in the Codex" : "Import as draft"}
              </Button>
              {error && <p className="font-semibold text-destructive">{error}</p>}
            </div>
          )}
        </>
      )}
    </>
  );
}
