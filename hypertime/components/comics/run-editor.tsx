"use client";
import { ChevronDown, ExternalLink, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Pills } from "@/components/cards/studio/parts";
import { Field, FormError, selectClass } from "@/components/field";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, useRequest } from "@/lib/client";
import { FINISHES, mayPrint, plainFinish, type FinishKey } from "@/lib/comics/finishes";
import { COMICS, isLive, readTime, RUN_STATUS, VARIANTS, type RunStatus, type VariantType } from "@/lib/comics/kinds";
import type { MyCover, RunEdit } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { Ask } from "./ask";
import { ComicCover } from "./cover";
import { CoverPicker } from "./cover-picker";
import { CreditsEditor } from "./credits-editor";
import { RunDetails, toRun, type Details } from "./run-details";
import { Sequence } from "./sequence";
import { ThreadFinder } from "./thread-finder";

/** Everything about a comic that is not a page of it. */
export function RunEditor({ run, covers, factions, imprints, finishes, picked }: { run: RunEdit; covers: MyCover[]; factions: { slug: string; name: string }[]; imprints: { id: string; name: string }[]; /** Finishes from the shop that are theirs. */ finishes: string[]; /** A cover that was just designed for a variant. */ picked: string | null }) {
  return (
    <div className="space-y-16">
      <nav aria-label="On this page" className="flex flex-wrap gap-2">
        {[["#issues", "Issues"], ["#covers", "Covers"], ["#details", "Details"], ["#credits", "Credits"], ...(isLive(run.status) ? [["#status", "Status"]] : []), ["#notes", "Your notes"]].map(([href, label]) => (
          <a key={href} href={href} className="rounded-md bg-card px-3.5 py-2 font-semibold hover:bg-accent">
            {label}
          </a>
        ))}
      </nav>
      <Part id="issues" title="Issues" about="Every issue is one thread. New posts in it end up in the comic by themselves.">
        <Issues run={run} covers={covers} />
      </Part>
      <Part id="covers" title="Covers">
        <Covers run={run} covers={covers} />
      </Part>
      <Part id="variants" title="Variant covers" about="More covers for the same comic. Readers flip through them, and vote for the best one.">
        <VariantList run={run} covers={covers} finishes={finishes} picked={picked} />
      </Part>
      <Part id="details" title="Details">
        <DetailsForm run={run} factions={factions} imprints={imprints} />
      </Part>
      <Part id="credits" title="Credits" about="Everybody who helped. They find the comic in their own Long Box.">
        <CreditsEditor runId={run.id} credits={run.credits} />
      </Part>
      {isLive(run.status) && (
        <Part id="status" title="Status">
          <Status run={run} />
        </Part>
      )}
      <Part id="notes" title="Your notes" about="The series bible. Only you and the people credited can read it.">
        <Bible run={run} />
      </Part>
    </div>
  );
}

const Part = ({ id, title, about, children }: { id: string; title: string; about?: string; children: ReactNode }) => (
  <section id={id} className="scroll-mt-20">
    <h2 className="text-3xl">{title}</h2>
    {about && <p className="mt-1 max-w-2xl text-muted-foreground">{about}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

function Issues({ run: r, covers }: { run: RunEdit; covers: MyCover[] }) {
  const router = useRouter();
  const { run, error } = useRequest();
  const [issues, setIssues] = useState(r.issues);
  const [was, setWas] = useState(r.issues);
  const [open, setOpen] = useState<string | null>(null);
  if (was !== r.issues) {
    setWas(r.issues);
    setIssues(r.issues);
  }
  const full = r.type === "ONE_SHOT" && issues.length > 0;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-3">
        {issues.length === 0 ? (
          <p className="rounded-md border-2 border-dashed border-input p-6 text-muted-foreground">No issues yet. Pick a thread, and it becomes #1.</p>
        ) : (
          <Sequence
            items={issues}
            onChange={setIssues}
            onDrop={(next) =>
              void run(async () => {
                await api(`/api/comics/runs/${r.id}/issues`, { method: "PATCH", json: { ids: next.map((i) => i.id) } });
                router.refresh();
              })
            }
            name={(i) => `issue ${i.issueNumber}`}
          >
            {(i) => (
              <div data-testid="issue">
                <div className="flex items-center gap-3">
                  <ComicCover cover={i.cover ?? r.cover} title={r.title} number={i.issueNumber} sizes="48px" className="w-12 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">
                      #{i.issueNumber} {i.title}
                    </p>
                    <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                      {i.thread.title}. {readTime(i.words)}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)}>
                    Change <ChevronDown aria-hidden className={cn("transition-transform", open === i.id && "rotate-180")} />
                  </Button>
                </div>
                {open === i.id && <IssueForm key={i.id} issue={i} runId={r.id} covers={covers} onDone={() => setOpen(null)} />}
              </div>
            )}
          </Sequence>
        )}
        <FormError>{error}</FormError>
      </div>
      <div className="lg:sticky lg:top-24">
        <h3 className="mb-2 text-xl">Add an issue</h3>
        {full ? (
          <p className="text-muted-foreground">A one-shot has one issue. To add more, make it another kind of comic under Details.</p>
        ) : (
          <ThreadFinder
            key={issues.length}
            skip={issues.map((i) => i.thread.id)}
            onPick={(t) =>
              void run(async () => {
                await api(`/api/comics/runs/${r.id}/issues`, { json: { threadId: t.id } });
                toast.success(`${t.title} is in the comic.`);
                router.refresh();
              })
            }
          />
        )}
      </div>
    </div>
  );
}

function IssueForm({ issue: i, runId, covers, onDone }: { issue: RunEdit["issues"][number]; runId: string; covers: MyCover[]; onDone: () => void }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [title, setTitle] = useState(i.title ?? "");
  const [number, setNumber] = useState(String(i.issueNumber));
  const [teaser, setTeaser] = useState(i.teaser ?? "");
  const setCover = (coverId: string | null) =>
    void run(async () => {
      await api(`/api/comics/issues/${i.id}`, { method: "PATCH", json: { coverId } });
      router.refresh();
    });
  const id = `issue-${i.id}`;
  return (
    <form
      className="mt-4 space-y-4 border-t border-input pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(`/api/comics/issues/${i.id}`, { method: "PATCH", json: { title, nextIssueTeaser: teaser, ...(Number(number) !== i.issueNumber && { issueNumber: Number(number) }) } });
          toast.success("Saved");
          onDone();
          router.refresh();
        });
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[6rem_1fr]">
        <Field id={`${id}-number`} label="Number" error={fields.issueNumber}>
          <Input id={`${id}-number`} type="number" min={0} max={9999} value={number} onChange={(e) => setNumber(e.target.value)} />
        </Field>
        <Field id={`${id}-title`} label="Title (optional)" error={fields.title}>
          <Input id={`${id}-title`} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </div>
      <Field id={`${id}-teaser`} label="Teaser for the next issue (optional)" hint="Printed at the end, and in the recap of the next one." error={fields.nextIssueTeaser}>
        <Textarea id={`${id}-teaser`} value={teaser} maxLength={400} rows={2} onChange={(e) => setTeaser(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-bold">Cover</span>
        {i.coverId ? (
          <Button asChild variant="outline" size="sm">
            <Link href={`/comics/covers/${i.coverId}`}>Open it in the studio</Link>
          </Button>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link href={`/comics/covers/new?issue=${i.id}`}>Design its own cover</Link>
          </Button>
        )}
        <CoverPicker
          covers={covers}
          value={i.coverId}
          onPick={setCover}
          design={`/comics/covers/new?issue=${i.id}`}
          none="The cover of the comic"
          trigger={
            <Button type="button" variant="outline" size="sm">
              Pick another
            </Button>
          }
        />
      </div>
      <FormError>{Object.keys(fields).length === 0 && error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "One moment" : "Save the issue"}
        </Button>
        <Button asChild variant="outline">
          <Link href={`/comics/runs/${runId}/interior?issue=${i.id}`}>Its pages</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/threads/${i.thread.id}`}>
            <ExternalLink aria-hidden /> Its thread
          </Link>
        </Button>
        <Ask trigger={<Button type="button" variant="outline"><Trash2 aria-hidden /> Take it out</Button>} title={`Take #${i.issueNumber} out of the comic?`} verb="Take it out" danger no="Leave it in" act={() => api(`/api/comics/issues/${i.id}`, { method: "DELETE" })} done={`#${i.issueNumber} is out.`}>
          The thread stays on the forum. What you made for this issue goes: its splash page, its recap and its pin-ups.
        </Ask>
      </div>
    </form>
  );
}

function Covers({ run: r, covers }: { run: RunEdit; covers: MyCover[] }) {
  const router = useRouter();
  const { run, error } = useRequest();
  return (
    <div className="flex flex-wrap items-start gap-6">
      <ComicCover cover={r.cover} title={r.title} line={r.subtitle} sizes="180px" className="w-44 shadow-lg" />
      <div className="min-w-0 flex-1 basis-64 space-y-4">
        <p className="max-w-xl text-lg">This is the face of the comic: on the rack, on the news and in everybody&rsquo;s pull list. Issues without a cover of their own wear it too.</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="gold">
            <Link href={r.coverId ? `/comics/covers/${r.coverId}` : `/comics/covers/new?run=${r.id}`}>{r.coverId ? "Open it in the Cover Studio" : "Design it"}</Link>
          </Button>
          <CoverPicker
            covers={covers}
            value={r.coverId}
            design={`/comics/covers/new?run=${r.id}`}
            onPick={(coverId) =>
              void run(async () => {
                await api(`/api/comics/runs/${r.id}`, { method: "PATCH", json: { coverId } });
                router.refresh();
              })
            }
            trigger={<Button variant="outline">Pick another</Button>}
          />
        </div>
        <FormError>{error}</FormError>
      </div>
    </div>
  );
}

function VariantList({ run: r, covers, finishes, picked }: { run: RunEdit; covers: MyCover[]; finishes: string[]; picked: string | null }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [coverId, setCover] = useState<string | null>(picked);
  const [type, setType] = useState<VariantType>("ALT");
  const [label, setLabel] = useState("");
  const [finish, setFinish] = useState<FinishKey | null>(null);
  const shiny = type === "FOIL" || type === "HOLO" ? type : null;
  const own = new Set(finishes);
  const wearing = shiny ? (finish && FINISHES.some((f) => f.key === finish && f.for === shiny) ? finish : plainFinish(shiny)) : null;
  const cover = covers.find((c) => c.id === coverId) ?? null;
  return (
    <div className="space-y-6">
      {r.variants.length > 0 && (
        <ul className="flex flex-wrap gap-4">
          {r.variants.map((v) => (
            <li key={v.id} className="w-28" data-testid="variant">
              <ComicCover cover={v.cover} title={r.title} finish={v.finish as FinishKey | null} sizes="112px" className="shadow-md" />
              <p className="mt-1.5 leading-tight font-bold">{VARIANTS[v.type].name}</p>
              {v.label && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{v.label}</p>}
              <Ask trigger={<Button variant="link" size="sm" className="h-auto p-0">Take it off</Button>} title="Take this variant off?" verb="Take it off" danger no="Keep it" act={() => api(`/api/comics/runs/${r.id}/variants/${v.id}`, { method: "DELETE" })} done="The variant is off the comic.">
                The cover itself stays in your Long Box.
              </Ask>
            </li>
          ))}
        </ul>
      )}
      {r.variants.length >= COMICS.variants ? (
        <p className="text-muted-foreground">Eight variants is as many as a comic can have.</p>
      ) : (
        <form
          className="grid gap-5 rounded-md bg-card p-5 sm:grid-cols-[8rem_1fr]"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api(`/api/comics/runs/${r.id}/variants`, { json: { type, label, coverId, finish: wearing } });
              setCover(null);
              setLabel("");
              toast.success("The variant is on the comic.");
              router.replace(`/comics/runs/${r.id}/edit`, { scroll: false });
              router.refresh();
            });
          }}
        >
          <CoverPicker
            covers={covers}
            value={coverId}
            onPick={setCover}
            design={`/comics/covers/new?run=${r.id}&variant=1`}
            trigger={
              <button type="button" className="block w-32 rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-ring" aria-label={cover ? "Pick another cover" : "Pick a cover"}>
                {cover ? <ComicCover cover={cover} title={cover.name} finish={wearing} sizes="128px" /> : <span className="grid aspect-[2/3] place-items-center rounded-sm border-2 border-dashed border-input p-3 text-center font-semibold hover:bg-accent">Pick a cover</span>}
              </button>
            }
          />
          <div className="space-y-4">
            <Pills label="What kind?" options={KINDS} value={type} onChange={setType} />
            <p className="text-muted-foreground">{VARIANTS[type].about}</p>
            {shiny && (
              <Field id="variant-finish" label="Finish" hint={<>Special finishes come from <Link href="/shop#comics" className="inline-link">the shop</Link>.</>} error={fields.finish}>
                <select id="variant-finish" value={wearing ?? ""} onChange={(e) => setFinish(e.target.value as FinishKey)} className={cn(selectClass, "max-w-xs")}>
                  {FINISHES.filter((f) => f.for === shiny).map((f) => (
                    <option key={f.key} value={f.key} disabled={!mayPrint(f, own)}>
                      {f.name}
                      {!mayPrint(f, own) && " (from the shop)"}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field id="variant-label" label="Label (optional)" hint="Such as: The one that glows." error={fields.label}>
              <Input id="variant-label" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} />
            </Field>
            <FormError>{error && !fields.label && !fields.finish && error}</FormError>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending || !coverId}>
                Add the variant
              </Button>
              <Button asChild variant="outline">
                <Link href={`/comics/covers/new?run=${r.id}&variant=1`}>Design a new one</Link>
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
const KINDS = Object.fromEntries(Object.entries(VARIANTS).filter(([k]) => k !== "MAIN").map(([k, v]) => [k, v.name])) as Record<VariantType, string>;

function DetailsForm({ run: r, factions, imprints }: { run: RunEdit; factions: { slug: string; name: string }[]; imprints: { id: string; name: string }[] }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [d, setD] = useState<Details>({ title: r.title, subtitle: r.subtitle ?? "", series: r.series ?? "", type: r.type, codeRating: r.codeRating, blurb: r.blurb, faction: r.faction ?? "", genres: r.genres, crossovers: r.crossovers, subImprintId: r.subImprintId ?? "", locationRegionId: r.locationRegionId });
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(`/api/comics/runs/${r.id}`, { method: "PATCH", json: toRun(d) });
          toast.success("Saved");
          router.refresh();
        });
      }}
    >
      <RunDetails value={d} onChange={setD} fields={fields} factions={factions} imprints={imprints} self={r.id} />
      <FormError>{Object.keys(fields).length === 0 && error}</FormError>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "One moment" : "Save the details"}
      </Button>
    </form>
  );
}

const STATUSES = { ONGOING: "Ongoing", COMPLETED: "Complete", HIATUS: "On hiatus", CANCELLED: "Cancelled" } as const;
function Status({ run: r }: { run: RunEdit }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const now = r.status in STATUSES ? (r.status as keyof typeof STATUSES) : null;
  return (
    <div className="space-y-3">
      <Pills
        label="Where the comic stands"
        hidden
        options={STATUSES}
        value={now as keyof typeof STATUSES}
        onChange={(status) =>
          !pending &&
          void run(async () => {
            await api(`/api/comics/runs/${r.id}`, { method: "PATCH", json: { status } });
            toast.success(RUN_STATUS[status].about);
            router.refresh();
          })
        }
      />
      <p className="text-muted-foreground">
        {RUN_STATUS[r.status as RunStatus].about} {(r.status === "COMPLETED" || r.status === "CANCELLED") && "It stands with the back issues."}
      </p>
      <FormError>{error}</FormError>
    </div>
  );
}

function Bible({ run: r }: { run: RunEdit }) {
  const { run, pending, error } = useRequest();
  const [notes, setNotes] = useState(r.bible);
  const box = (key: keyof typeof notes, label: string, hint: string) => (
    <Field id={`bible-${key}`} label={label} hint={hint}>
      <Textarea id={`bible-${key}`} value={notes[key]} maxLength={3000} rows={6} onChange={(e) => setNotes({ ...notes, [key]: e.target.value })} />
    </Field>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(`/api/comics/runs/${r.id}`, { method: "PATCH", json: { bible: notes } });
          toast.success("Your notes are saved.");
        });
      }}
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {box("premise", "The idea", "What is it really about?")}
        {box("cast", "The people", "What do they want, and what do they hide?")}
        {box("plans", "The plan", "Where is it going, and what may nobody give away?")}
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "One moment" : "Save your notes"}
      </Button>
    </form>
  );
}
