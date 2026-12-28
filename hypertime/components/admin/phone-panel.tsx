"use client";
import { BadgeCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import type { PhoneOffice, PhoneRow } from "@/lib/phone/admin";
import { LIMITS } from "@/lib/phone/words";
import { Field, FormError } from "../field";
import { DeskMark } from "../phone/icons";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";

/** Sends one change, says that it worked, and shows the page as it is now. */
function useOffice() {
  const router = useRouter();
  const request = useRequest();
  const send = (json: object, done: string, after?: () => void) =>
    request.run(async () => {
      await api("/api/admin/phone", { method: "PATCH", json });
      toast.success(done);
      after?.();
      router.refresh();
    });
  return { ...request, send };
}

export function PhonePanel({ office }: { office: PhoneOffice }) {
  return (
    <div className="max-w-4xl space-y-12">
      <p className="text-lg">
        {office.phones === 1 ? "One character has" : `${office.phones} characters have`} a phone. Every character gets one when a moderator approves them, and it goes out of service when they are dropped.
      </p>
      <Switches switches={office.switches} />
      <section>
        <h2 className="mb-1 text-2xl">News desks</h2>
        <p className="mb-4 max-w-3xl text-muted-foreground">
          Accounts with no character behind them. The first three report by themselves what happens on the forum. You can write as any of them: open{" "}
          <Link href="/phone" className="inline-link">
            your phone
          </Link>
          , press the picture at the top right and choose one.
        </p>
        <ul className="mb-4 space-y-1.5">
          {office.desks.map((d) => (
            <Desk key={d.id} desk={d} />
          ))}
        </ul>
        <NewDesk />
      </section>
      <Ticks verified={office.verified} />
      <Reserved reserved={office.reserved} desks={office.desks.map((d) => d.handle)} />
    </div>
  );
}

function Switches({ switches }: { switches: PhoneOffice["switches"] }) {
  const { send, pending, error } = useOffice();
  return (
    <section className="divide-y rounded-md bg-card px-5">
      <label className="flex cursor-pointer items-center justify-between gap-6 py-4">
        <span className="min-w-0">
          <span className="block text-lg font-bold">Moderators read Pulse posts first</span>
          <span className="block text-muted-foreground">Off means that posts, comments and statuses go up straight away, like everything else people write here, and moderators take down what should not be there. Moderators never wait, and neither does anybody with twenty posts on the forum who has not had one taken down on Pulse.</span>
        </span>
        <Switch checked={switches.readFirst} disabled={pending} onCheckedChange={(readFirst) => void send({ do: "switch", readFirst }, readFirst ? "Posts wait for a moderator now" : "Posts go up straight away now")} />
      </label>
      <label className="flex cursor-pointer items-center justify-between gap-6 py-4">
        <span className="min-w-0">
          <span className="block text-lg font-bold">The news desks write by themselves</span>
          <span className="block text-muted-foreground">New stories, how fights end, Fixed Points and new characters. At most six headlines an hour.</span>
        </span>
        <Switch checked={switches.newsroom} disabled={pending} onCheckedChange={(newsroom) => void send({ do: "switch", newsroom }, newsroom ? "The news desks are back at work" : "The news desks have gone quiet")} />
      </label>
      <FormError>{error}</FormError>
    </section>
  );
}

function Desk({ desk }: { desk: PhoneOffice["desks"][number] }) {
  const [open, setOpen] = useState(false);
  const { send, pending, error, fields } = useOffice();
  const [form, setForm] = useState({ name: desk.displayName, bio: desk.bio ?? "" });
  return (
    <li className="rounded-md bg-card px-4 py-3">
      <div className="flex items-center gap-3 sm:gap-4">
        <span className="size-11 shrink-0 overflow-hidden rounded-full">
          <DeskMark handle={desk.handle} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="leading-tight font-bold [overflow-wrap:anywhere]">{desk.displayName}</p>
          <p className="text-sm text-muted-foreground">
            @{desk.handle} · {desk.posts === 1 ? "1 post" : `${desk.posts} posts`} · {desk.followers === 1 ? "1 follower" : `${desk.followers} followers`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Close" : "Edit"}
        </Button>
      </div>
      {open && (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ do: "deskEdit", id: desk.id, ...form }, "Saved", () => setOpen(false));
          }}
        >
          <Field id={`name-${desk.id}`} label="Name" error={fields.name}>
            <Input id={`name-${desk.id}`} value={form.name} maxLength={LIMITS.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field id={`bio-${desk.id}`} label="About it" error={fields.bio}>
            <Textarea id={`bio-${desk.id}`} value={form.bio} rows={2} maxLength={LIMITS.bio} className="min-h-16" onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </Field>
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              Save
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => window.confirm(`Close ${desk.displayName}? Its posts stay, but nobody can write as it any more.`) && void send({ do: "deskClose", id: desk.id }, `${desk.displayName} is closed`)}>
              Close this desk
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

function NewDesk() {
  const { send, pending, error, fields } = useOffice();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", handle: "", bio: "" });
  if (!open)
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Add a news desk
      </Button>
    );
  return (
    <form
      className="space-y-4 rounded-md bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void send({ do: "desk", ...form }, `${form.name} is on Pulse`, () => (setForm({ name: "", handle: "", bio: "" }), setOpen(false)));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="desk-name" label="Name" error={fields.name}>
          <Input id="desk-name" value={form.name} maxLength={LIMITS.name} required placeholder="Central City Citizen" onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field id="desk-handle" label="Handle" error={fields.handle}>
          <Input id="desk-handle" value={form.handle} maxLength={31} required placeholder="centralcitizen" autoCapitalize="none" onChange={(e) => setForm({ ...form, handle: e.target.value })} />
        </Field>
      </div>
      <Field id="desk-bio" label="About it" error={fields.bio}>
        <Input id="desk-bio" value={form.bio} maxLength={LIMITS.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
      </Field>
      <FormError>{error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          Add it
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Ticks({ verified }: { verified: PhoneRow[] }) {
  const { run, pending, error } = useRequest();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PhoneRow[] | null>(null);
  const search = () => run(async () => setFound((await api<{ phones: PhoneRow[] }>(`/api/admin/phone?q=${encodeURIComponent(q)}`)).phones));
  return (
    <section>
      <h2 className="mb-1 text-2xl">Ticks and handles</h2>
      <p className="mb-4 max-w-3xl text-muted-foreground">A tick on Pulse is only a mark of honour. Everybody may change their handle once, and here you can let somebody do it again.</p>
      <form
        className="mb-4 flex max-w-xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Handle, character or player" aria-label="Find a phone" />
        <Button type="submit" variant="secondary" disabled={pending || !q.trim()}>
          Find
        </Button>
        {found && (
          <Button type="button" variant="ghost" onClick={() => (setFound(null), setQ(""))}>
            Clear
          </Button>
        )}
      </form>
      <FormError>{error}</FormError>
      {(found ?? verified).length === 0 ? (
        <p className="text-muted-foreground">{found ? "Nobody has that name." : "No character has a tick yet."}</p>
      ) : (
        <ul className="space-y-1.5">
          {(found ?? verified).map((p) => (
            <Row key={p.id} phone={p} onChange={(next) => setFound((f) => f?.map((x) => (x.id === next.id ? next : x)) ?? null)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Row({ phone: p, onChange }: { phone: PhoneRow; onChange: (p: PhoneRow) => void }) {
  const { send, pending, error } = useOffice();
  return (
    <li className="rounded-md bg-card px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <p className="flex items-center gap-1.5 leading-tight font-bold">
            <Link href={`/phone/pulse/${p.handle}`} className="truncate hover:underline">
              {p.displayName}
            </Link>
            {p.isVerified && <BadgeCheck className="size-4.5 shrink-0 text-primary" aria-label="Has a tick" />}
          </p>
          <p className="text-sm text-muted-foreground">
            @{p.handle}, played by {p.player}
          </p>
        </div>
        {p.handleChanged && (
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => void send({ do: "rename", id: p.id }, `${p.displayName} can change their handle again`, () => onChange({ ...p, handleChanged: false }))}>
            Allow another handle
          </Button>
        )}
        <Button variant="outline" size="sm" disabled={pending} onClick={() => void send({ do: "verify", id: p.id, on: !p.isVerified }, p.isVerified ? "Took the tick away" : `${p.displayName} has a tick`, () => onChange({ ...p, isVerified: !p.isVerified }))}>
          {p.isVerified ? "Take the tick away" : "Give a tick"}
        </Button>
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-destructive">{error}</p>}
    </li>
  );
}

function Reserved({ reserved, desks }: { reserved: PhoneOffice["reserved"]; desks: string[] }) {
  const { send, pending, error, fields } = useOffice();
  const [form, setForm] = useState({ handle: "", why: "" });
  return (
    <section>
      <h2 className="mb-1 text-2xl">Handles nobody may take</h2>
      <p className="mb-4 max-w-3xl text-muted-foreground">For names that would mislead people, and for whoever you keep a place for.</p>
      <ul className="mb-4 flex flex-wrap gap-1.5">
        {reserved.map((r) => (
          <li key={r.handle} className="flex min-h-10 items-center gap-2 rounded-md bg-card pr-1 pl-3.5" title={r.why ?? undefined}>
            <span className="font-semibold">@{r.handle}</span>
            {desks.includes(r.handle) ? (
              <span className="pr-2.5 text-sm text-muted-foreground">News desk</span>
            ) : (
              <Button variant="ghost" size="icon-sm" disabled={pending} aria-label={`Free up @${r.handle}`} onClick={() => void send({ do: "release", handle: r.handle }, `@${r.handle} is free`)}>
                <X className="size-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send({ do: "reserve", ...form }, `Nobody can take @${form.handle.replace(/^@/, "")} now`, () => setForm({ handle: "", why: "" }));
        }}
      >
        <Input value={form.handle} maxLength={31} required placeholder="Handle" aria-label="Handle" autoCapitalize="none" className="w-48" onChange={(e) => setForm({ ...form, handle: e.target.value })} />
        <Input value={form.why} maxLength={80} placeholder="Why, or for whom" aria-label="Why, or for whom" className="w-64" onChange={(e) => setForm({ ...form, why: e.target.value })} />
        <Button type="submit" variant="secondary" disabled={pending || !form.handle.trim()}>
          Keep it back
        </Button>
      </form>
      {(fields.handle || error) && <p className="mt-2 font-semibold text-destructive">{fields.handle ?? error}</p>}
    </section>
  );
}
