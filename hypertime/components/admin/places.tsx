"use client";
import { Plus } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PlacePicker } from "@/components/atlas/place-picker";
import Link from "@/components/link";
import { bySection, moveBoard, moveSection } from "@/lib/board-sections";
import type { Board } from "@/lib/boards";
import { api, errorMessage, useRequest } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Field, FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { ImageUpload } from "../image-upload";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { MoveButtons, useGlide, type Way } from "./arrange";

const select = "h-10 w-full rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const NEW = "\n";

type Row = Board & { threads: number };

/** The order somebody is making. It shows at once and saves itself, one request at a time, and only the latest. */
function useOrder(boards: Row[]) {
  const router = useRouter();
  const [mine, setMine] = useState<Row[] | null>(null);
  const [saving, setSaving] = useState(false);
  const next = useRef<string[] | null>(null);
  // The page brings the list anew after every save. That one counts, unless there is a newer order still on its way.
  const [seen, setSeen] = useState(boards);
  if (seen !== boards) {
    setSeen(boards);
    if (!saving) setMine(null);
  }

  const arrange = async (rows: Row[]) => {
    setMine(rows);
    next.current = rows.map((b) => b.slug);
    if (saving) return;
    setSaving(true);
    try {
      while (next.current) {
        const slugs = next.current;
        next.current = null;
        await api("/api/admin/boards", { method: "PUT", json: { slugs } });
      }
      toast.success("Order saved", { id: "board-order" });
    } catch (e) {
      next.current = null;
      setMine(null);
      toast.error(errorMessage(e), { id: "board-order" });
    }
    setSaving(false);
    router.refresh();
  };
  return [mine ?? boards, arrange] as const;
}

export function BoardEditor({ boards }: { boards: Row[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [rows, arrange] = useOrder(boards);
  const [list, moving] = useGlide<HTMLDivElement>();
  const [moved, setMoved] = useState<{ id: string; words: string } | null>(null);
  useEffect(() => {
    const timer = moved && setTimeout(() => setMoved(null), 1600);
    return () => void (timer && clearTimeout(timer));
  }, [moved]);
  const sections = bySection(rows);
  const names = sections.map((s) => s.section);
  const move = (id: string, by: Way, name: string, place: number, of: number, inside: string, order: Row[]) => {
    moving(id, by);
    setMoved({ id, words: `${name} is now number ${place + by + 1} of ${of}${inside}.` });
    void arrange(order);
  };
  const glow = (id: string) => moved?.id === id && "ring-2 ring-gold";
  return (
    <div ref={list} className="max-w-4xl space-y-8 [overflow-anchor:none]">
      {editing === NEW ? (
        <BoardForm sections={names} onDone={() => setEditing(null)} />
      ) : (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button variant="gold" onClick={() => setEditing(NEW)}>
            <Plus /> Add a location
          </Button>
          {rows.length > 1 && <p className="min-w-0 flex-1 basis-64 text-muted-foreground">Press the arrows to move a location, or a whole section, up or down. To put a location in another section, press Edit.</p>}
        </div>
      )}
      <p className="sr-only" role="status">
        {moved?.words}
      </p>
      {sections.map(({ section, boards }, place) => (
        <section key={section} data-glide={`section ${section}`}>
          <div className={cn("mb-3 flex items-center gap-3 rounded-md transition-shadow duration-300", glow(`section ${section}`))}>
            {sections.length > 1 && (
              <MoveButtons
                id={`section ${section}`}
                name={`the section ${section}`}
                first={place === 0}
                last={place === sections.length - 1}
                onMove={(by) => move(`section ${section}`, by, section, place, sections.length, "", moveSection(rows, section, by))}
              />
            )}
            <h2 className="min-w-0 text-2xl [overflow-wrap:anywhere]">{section}</h2>
          </div>
          <ul className="space-y-1.5">
            {boards.map((b, i) =>
              editing === b.slug ? (
                <li key={b.slug} data-glide={b.slug}>
                  <BoardForm board={b} sections={names} onDone={() => setEditing(null)} />
                </li>
              ) : (
                <li key={b.slug} data-glide={b.slug} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden rounded-md bg-card p-2.5 pr-4", glow(b.slug))}>
                  <MoveButtons className="flex-col" id={b.slug} name={b.name} first={i === 0} last={i === boards.length - 1} onMove={(by) => move(b.slug, by, b.name, i, boards.length, ` in ${section}`, moveBoard(rows, b.slug, by))} />
                  <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-sm bg-well sm:w-20">
                    <Image src={b.art} alt="" fill sizes="80px" className="object-cover" />
                  </span>
                  <span className="min-w-0 flex-1 basis-28">
                    <Link href={`/boards/${b.slug}`} className="text-lg leading-tight font-bold hover:underline">
                      {b.name}
                    </Link>
                    <span className="block text-sm text-muted-foreground">
                      {b.threads} {b.threads === 1 ? "thread" : "threads"}
                      {!b.inCharacter && ", out of character"}
                    </span>
                  </span>
                  <span className="ml-auto flex items-center gap-1.5">
                    {b.threads === 0 && (
                      <DeleteDialog name={b.name} path={`/api/admin/boards/${b.slug}`}>
                        Nobody has posted there yet, so nothing else is lost.
                      </DeleteDialog>
                    )}
                    <Button variant="outline" size="sm" onClick={() => setEditing(b.slug)}>
                      Edit
                    </Button>
                  </span>
                </li>
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}

function BoardForm({ board, sections, onDone }: { board?: Board; sections: string[]; onDone: () => void }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [form, setForm] = useState({ name: board?.name ?? "", about: board?.about ?? "", art: board?.art ?? null, section: board?.section ?? sections[0] ?? "", inCharacter: board?.inCharacter ?? true, locationRegionId: board?.locationRegionId ?? null });
  const [own, setOwn] = useState(sections.length === 0);
  return (
    <form
      className="space-y-5 rounded-md bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(board ? `/api/admin/boards/${board.slug}` : "/api/admin/boards", { method: board ? "PATCH" : "POST", json: form });
          toast.success(board ? `${form.name} saved` : `${form.name} is open`);
          onDone();
          router.refresh();
        });
      }}
    >
      <h2 className="text-2xl [overflow-wrap:anywhere]">{board ? `Edit ${board.name}` : "Add a location"}</h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field id="board-name" label="Name" error={fields.name}>
          <Input id="board-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Blüdhaven" />
        </Field>
        <Field id="board-section" label="Section" error={fields.section} hint="The heading it goes under on the front page.">
          <select
            id="board-section"
            className={select}
            value={own ? NEW : form.section}
            onChange={(e) => {
              setOwn(e.target.value === NEW);
              setForm({ ...form, section: e.target.value === NEW ? "" : e.target.value });
            }}
          >
            {sections.map((s) => (
              <option key={s}>{s}</option>
            ))}
            <option value={NEW}>A new section</option>
          </select>
          {own && <Input aria-label="Name of the new section" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} placeholder="Hell and the Afterlife" />}
        </Field>
      </div>
      <Field id="board-about" label="Description" error={fields.about}>
        <Input id="board-about" value={form.about} maxLength={200} onChange={(e) => setForm({ ...form, about: e.target.value })} placeholder="One line on what happens there." />
      </Field>
      <div className="flex flex-wrap items-start gap-5">
        {form.art && (
          <span className="relative h-28 w-44 shrink-0 overflow-hidden rounded-md bg-well">
            <Image src={form.art} alt="" fill sizes="176px" className="object-cover" />
          </span>
        )}
        <div>
          <p className="mb-1.5 text-base font-bold">Picture</p>
          <ImageUpload kind="board" required={Boolean(board)} value={form.art} onChange={(art) => setForm({ ...form, art })} />
        </div>
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-3 font-semibold">
        <Switch checked={form.inCharacter} onCheckedChange={(inCharacter) => setForm({ ...form, inCharacter })} /> People post here in character
      </label>
      {form.inCharacter && (
        <Field id="board-setting" label="On the Atlas (optional)" hint="New threads here are set there, unless whoever starts one says otherwise." error={fields.locationRegionId} className="max-w-md">
          <PlacePicker id="board-setting" label="On the Atlas" value={{ regionId: form.locationRegionId, pinId: null }} onChange={({ regionId }) => setForm({ ...form, locationRegionId: regionId })} none="Nowhere in particular" placeholder="Nowhere in particular" />
        </Field>
      )}
      <FormError>{error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {board ? "Save location" : "Add location"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export type FactionRow = { slug: string; name: string; motto: string; about: string; color: string; members: number; threads: number };

export function FactionEditor({ factions }: { factions: FactionRow[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="max-w-4xl space-y-6">
      {editing === NEW ? (
        <FactionForm onDone={() => setEditing(null)} />
      ) : (
        <Button variant="gold" onClick={() => setEditing(NEW)}>
          <Plus /> Add a faction
        </Button>
      )}
      <ul className="space-y-1.5">
        {factions.map((f) =>
          editing === f.slug ? (
            <li key={f.slug}>
              <FactionForm faction={f} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={f.slug} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-card px-4 py-3">
              <span className="size-5 shrink-0 rounded-sm" style={{ background: f.color }} aria-hidden />
              <span className="min-w-0 flex-1 basis-32">
                <Link href={`/factions/${f.slug}`} className="text-lg leading-tight font-bold hover:underline">
                  {f.name}
                </Link>
                <span className="block text-sm text-muted-foreground">
                  {f.members} {f.members === 1 ? "member" : "members"}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                {f.members === 0 && f.threads === 0 && (
                  <DeleteDialog name={f.name} path={`/api/admin/factions/${f.slug}`}>
                    It has no members or threads, so nothing else is lost.
                  </DeleteDialog>
                )}
                <Button variant="outline" size="sm" onClick={() => setEditing(f.slug)}>
                  Edit
                </Button>
              </span>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

function FactionForm({ faction, onDone }: { faction?: FactionRow; onDone: () => void }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [form, setForm] = useState({ name: faction?.name ?? "", motto: faction?.motto ?? "", about: faction?.about ?? "", color: faction?.color ?? "#2f6bff" });
  return (
    <form
      className="space-y-5 rounded-md bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(faction ? `/api/admin/factions/${faction.slug}` : "/api/admin/factions", { method: faction ? "PATCH" : "POST", json: form });
          toast.success(faction ? `${form.name} saved` : `${form.name} is open for members`);
          onDone();
          router.refresh();
        });
      }}
    >
      <h2 className="text-2xl [overflow-wrap:anywhere]">{faction ? `Edit ${faction.name}` : "Add a faction"}</h2>
      <div className="flex gap-4">
        <Field id="faction-name" label="Name" error={fields.name} className="flex-1">
          <Input id="faction-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field id="faction-color" label="Colour" error={fields.color}>
          <input id="faction-color" type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="h-10 w-16 cursor-pointer rounded-md border border-input bg-field p-1" />
        </Field>
      </div>
      <Field id="faction-motto" label="Motto" error={fields.motto}>
        <Input id="faction-motto" value={form.motto} onChange={(e) => setForm({ ...form, motto: e.target.value })} />
      </Field>
      <WritingBox label="About" value={form.about} onChange={(about) => setForm({ ...form, about })} rows={6} error={fields.about} />
      <FormError>{error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {faction ? "Save faction" : "Add faction"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function DeleteDialog({ name, path, children }: { name: string; path: string; children: ReactNode }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Delete {name}?</DialogTitle>
        <DialogDescription>{children}</DialogDescription>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await api(path, { method: "DELETE" });
                toast.success(`${name} was deleted`);
                router.refresh();
              })
            }
          >
            Delete
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Keep</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
