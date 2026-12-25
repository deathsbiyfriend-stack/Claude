"use client";
import { Pin, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { cn } from "@/lib/utils";
import type { Rank } from "@/lib/stats";
import { UserAvatar } from "../avatar";
import { Field, FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { useViewer } from "../viewer-context";
import { PlayerMenu } from "./player-menu";

const select = "h-10 rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

type Announcement = { id: string; title: string; content: string; pinned: boolean; publishedAt: Date };

export function Announcements({ items }: { items: Announcement[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="max-w-4xl space-y-1.5">
      {editing === "new" ? (
        <AnnouncementForm onDone={() => setEditing(null)} />
      ) : (
        <Button variant="gold" className="mb-4" onClick={() => setEditing("new")}>
          <Plus /> New announcement
        </Button>
      )}
      {items.map((a) =>
        editing === a.id ? (
          <AnnouncementForm key={a.id} item={a} onDone={() => setEditing(null)} />
        ) : (
          <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-card p-4">
            <div className="min-w-0 flex-1 basis-64">
              <p className="flex items-center gap-2 text-lg font-bold">
                {a.pinned && <Pin className="size-4 shrink-0 text-gold-ink" aria-label="Pinned" />}
                {a.title}
              </p>
              <TimeAgo date={a.publishedAt} className="text-sm text-muted-foreground" />
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditing(a.id)}>
              Edit
            </Button>
            <DeleteAnnouncement item={a} />
          </div>
        ),
      )}
    </div>
  );
}

function DeleteAnnouncement({ item }: { item: Announcement }) {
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
        <DialogTitle className="text-2xl">Delete “{item.title}”?</DialogTitle>
        <DialogDescription>It disappears from the front page for everyone.</DialogDescription>
        <FormError>{error}</FormError>
        <div className="flex gap-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await api(`/api/admin/announcements/${item.id}`, { method: "DELETE" });
                toast.success("Announcement deleted");
                router.refresh();
              })
            }
          >
            Delete announcement
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Keep</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AnnouncementForm({ item, onDone }: { item?: Announcement; onDone: () => void }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [form, setForm] = useState({ title: item?.title ?? "", content: item?.content ?? "", pinned: item?.pinned ?? false });
  return (
    <form
      className="mb-4 space-y-5 rounded-md bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api(item ? `/api/admin/announcements/${item.id}` : "/api/admin/announcements", { method: item ? "PATCH" : "POST", json: form });
          toast.success(item ? "Announcement saved" : "Announcement posted");
          onDone();
          router.refresh();
        });
      }}
    >
      <Field id="announcement-title" label="Title" error={fields.title}>
        <Input id="announcement-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </Field>
      <WritingBox label="Announcement" value={form.content} onChange={(content) => setForm({ ...form, content })} rows={6} error={fields.content} />
      <label className="flex w-fit cursor-pointer items-center gap-3 font-semibold">
        <Switch checked={form.pinned} onCheckedChange={(pinned) => setForm({ ...form, pinned })} /> Pin to the top
      </label>
      <FormError>{error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {item ? "Save announcement" : "Post announcement"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

type Player = { id: string; username: string; email: string; role: "USER" | "MODERATOR" | "ADMIN"; coins: number; avatarUrl: string | null; createdAt: Date; characters: number; ban: string | null; unconfirmed: boolean };

export function Players({ players }: { players: Player[] }) {
  return (
    <ul className="space-y-1.5">
      {players.map((p) => (
        <PlayerRow key={p.id} player={p} />
      ))}
    </ul>
  );
}

function PlayerRow({ player }: { player: Player }) {
  const router = useRouter();
  const viewer = useViewer();
  const { run, pending, error } = useRequest();
  const [grant, setGrant] = useState("");
  const amount = Number(grant);
  const patch = (json: object, message: string) =>
    run(async () => {
      await api(`/api/admin/users/${player.id}`, { method: "PATCH", json });
      toast.success(message);
      setGrant("");
      router.refresh();
    });
  return (
    <li className="rounded-md bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <UserAvatar user={player} size={44} />
        <div className="min-w-0 flex-1 basis-52">
          <Link href={`/u/${player.username}`} className="block truncate text-lg leading-tight font-bold hover:underline">
            {player.username}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            {player.email}, {player.characters} {player.characters === 1 ? "character" : "characters"}
            {player.unconfirmed && ", email not confirmed"}
          </p>
          {player.ban && <p className="text-sm font-semibold text-destructive [overflow-wrap:anywhere]">{player.ban}</p>}
        </div>
        <select
          aria-label={`Role for ${player.username}`}
          className={select}
          value={player.role}
          disabled={pending || player.id === viewer?.id}
          title={player.id === viewer?.id ? "Another admin has to change your role" : undefined}
          onChange={(e) => patch({ role: e.target.value }, `${player.username} is now ${e.target.selectedOptions[0].text.toLowerCase()}`)}
        >
          <option value="USER">Player</option>
          <option value="MODERATOR">Moderator</option>
          <option value="ADMIN">Admin</option>
        </select>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void patch({ grant: amount }, amount > 0 ? `Gave ${player.username} ${amount} coins` : `Took ${-amount} coins from ${player.username}`);
          }}
        >
          <span className="num w-20 text-right font-bold">
            {player.coins} <span className="font-normal text-muted-foreground">coins</span>
          </span>
          <Input type="number" step={1} value={grant} onChange={(e) => setGrant(e.target.value)} placeholder="+50" aria-label={`Coins to give ${player.username}. Use a minus to take them.`} className="num w-24" />
          <Button type="submit" variant="outline" disabled={pending || !Number.isInteger(amount) || amount === 0}>
            {amount < 0 ? "Take" : "Give"}
          </Button>
        </form>
        <PlayerMenu player={{ id: player.id, username: player.username, role: player.role, banned: player.ban !== null, unconfirmed: player.unconfirmed }} />
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-destructive">{error}</p>}
    </li>
  );
}

type RankRow = { rankName: string; minTotal: string; hpBonus: string; attackBonus: string; key: number };

export function RankTable({ ranks }: { ranks: Rank[] }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [rows, setRows] = useState<RankRow[]>(() => ranks.map((r, key) => ({ key, rankName: r.rankName, minTotal: String(r.minTotal), hpBonus: String(r.hpBonus), attackBonus: String(r.attackBonus) })));
  const set = (key: number, patch: Partial<RankRow>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  return (
    <form
      className="max-w-3xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const json = rows.map((r) => ({ rankName: r.rankName, minTotal: Number(r.minTotal), hpBonus: Number(r.hpBonus), attackBonus: Number(r.attackBonus) }));
          const { changed } = await api<{ changed: number }>("/api/admin/ranks", { method: "PUT", json });
          toast.success("Ranks saved", { description: changed === 1 ? "1 character changed rank." : `${changed} characters changed rank.` });
          router.refresh();
        });
      }}
    >
      <p className="max-w-2xl text-lg text-muted-foreground">The second rank’s starting point also sets how many points a new character gets: one less than that. Saving re-ranks every character.</p>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-xl border-separate border-spacing-x-2 border-spacing-y-1.5">
          <thead>
            <tr className="text-left text-sm text-muted-foreground">
              <th className="font-semibold">Rank</th>
              <th className="font-semibold">Starts at</th>
              <th className="font-semibold">HP bonus</th>
              <th className="font-semibold">Attack bonus</th>
              <th>
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                <td>
                  <Input aria-label={`Rank ${i + 1} name`} value={r.rankName} onChange={(e) => set(r.key, { rankName: e.target.value })} />
                </td>
                {(["minTotal", "hpBonus", "attackBonus"] as const).map((field) => (
                  <td key={field} className="w-28">
                    <Input aria-label={`${r.rankName || `Rank ${i + 1}`}: ${{ minTotal: "starts at", hpBonus: "HP bonus", attackBonus: "attack bonus" }[field]}`} type="number" min={0} className="num" value={r[field]} disabled={field === "minTotal" && i === 0} onChange={(e) => set(r.key, { [field]: e.target.value })} />
                  </td>
                ))}
                <td className="w-10">
                  {i > 0 && (
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${r.rankName || "this rank"}`} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                      <X />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FormError>{error}</FormError>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          Save ranks
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setRows((all) => {
              const last = all[all.length - 1];
              return [...all, { key: Math.max(...all.map((r) => r.key)) + 1, rankName: "", minTotal: String(Number(last.minTotal) + 100), hpBonus: String(Number(last.hpBonus) + 50), attackBonus: String(Number(last.attackBonus) + 10) }];
            })
          }
        >
          <Plus /> Add a rank
        </Button>
      </div>
    </form>
  );
}

type Stock = { id: string; name: string; kind: string; cost: number; available: boolean };

export function StockList({ items }: { items: Stock[] }) {
  const kinds = [...new Set(items.map((i) => i.kind))];
  return (
    <div className="max-w-3xl space-y-8">
      {kinds.map((kind) => (
        <section key={kind}>
          <h2 className="mb-3 text-2xl">{kind}</h2>
          <ul className="space-y-1.5">
            {items
              .filter((i) => i.kind === kind)
              .map((i) => (
                <StockRow key={i.id} item={i} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function StockRow({ item }: { item: Stock }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [cost, setCost] = useState(String(item.cost));
  const [available, setAvailable] = useState(item.available);
  const save = (json: object, message: string) =>
    run(async () => {
      await api(`/api/admin/shop/${item.id}`, { method: "PATCH", json });
      toast.success(message);
      router.refresh();
    });
  const changed = cost !== "" && Number(cost) !== item.cost;
  return (
    <li className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-card px-4 py-2.5", !available && "opacity-70")}>
      <span className="min-w-0 flex-1 basis-40 font-bold">{item.name}</span>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save({ cost: Number(cost) }, `${item.name} now costs ${cost}`);
        }}
      >
        <Input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} aria-label={`Price of ${item.name}`} className="num w-24" />
        <Button type="submit" variant="outline" size="sm" disabled={!changed || pending}>
          Save price
        </Button>
      </form>
      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
        <Switch
          checked={available}
          disabled={pending}
          onCheckedChange={async (next) => {
            setAvailable(next);
            if (!(await save({ available: next }, next ? `${item.name} is on sale` : `${item.name} is off the shelf`))) setAvailable(!next);
          }}
          aria-label={`Sell ${item.name}`}
        />
        On sale
      </label>
      {error && <p className="w-full text-sm font-semibold text-destructive">{error}</p>}
    </li>
  );
}

export function NewFaction({ existing }: { existing: { slug: string; name: string; color: string; members: number }[] }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const blank = { name: "", motto: "", about: "", color: "#2f6bff" };
  const [form, setForm] = useState(blank);
  return (
    <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-2">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api("/api/admin/factions", { json: form });
            toast.success(`${form.name} is open for members`);
            setForm(blank);
            router.refresh();
          });
        }}
      >
        <h2 className="text-2xl">Add a faction</h2>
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
        <Field id="faction-about" label="About" error={fields.about}>
          <Textarea id="faction-about" rows={6} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} />
        </Field>
        <FormError>{error}</FormError>
        <Button type="submit" disabled={pending}>
          Add faction
        </Button>
      </form>
      <div>
        <h2 className="mb-4 text-2xl">Open now</h2>
        <ul className="space-y-1.5">
          {existing.map((f) => (
            <li key={f.slug} className="flex items-center gap-3 rounded-md bg-card px-4 py-3">
              <span className="size-4 shrink-0 rounded-sm" style={{ background: f.color }} aria-hidden />
              <Link href={`/factions/${f.slug}`} className="flex-1 font-bold hover:underline">
                {f.name}
              </Link>
              <span className="num text-muted-foreground">
                {f.members} {f.members === 1 ? "member" : "members"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
