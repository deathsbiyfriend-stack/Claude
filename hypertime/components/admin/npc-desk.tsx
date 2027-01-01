"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import { daysToRestore, FORUM_NPCS, restorable } from "@/lib/npcs/limits";
import type { NpcOffice } from "@/lib/npcs/office";
import { Portrait } from "../avatar";
import { NpcTag } from "../characters/npc-tag";
import { RestoreNpc } from "../characters/npc-tools";
import { RankingToggle } from "../characters/ranking-toggle";
import { Field, FormError } from "../field";
import { StatusTag } from "../page-header";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";

type Row = NpcOffice["cast"][number];

/** Hands an NPC to another player, or to the forum. With `adrift`, their player is gone and somebody adopts them. */
export function MoveNpc({ npc, adrift }: { npc: { id: string; name: string; forum: boolean; player: string }; adrift?: boolean }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  // What was wrong is about the name that was sent, not about the one they are typing now.
  const [sent, setSent] = useState("");
  const wrong = sent === to.trim() ? fields.to : undefined;
  const send = (to: string | null) =>
    run(async () => {
      const done = await api<{ to: string | null }>(`/api/admin/npcs/${npc.id}/transfer`, { json: { to } });
      setOpen(false);
      setTo("");
      toast.success(done.to ? `${npc.name} belongs to ${done.to} now` : `${npc.name} belongs to the forum now`);
      router.refresh();
    });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{adrift ? "Find a new player" : "Move"}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">{adrift ? `Who takes on ${npc.name}?` : `Move ${npc.name}?`}</DialogTitle>
        <DialogDescription>{npc.forum ? "They are one of the forum’s NPCs." : `They belong to ${npc.player}.`} Their sheet and everything they said stay the same. What their card wears comes off if the new player does not have it, and it does not matter how many NPCs they already have.</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSent(to.trim());
            void send(to.trim());
          }}
        >
          <Field id="move-to" label="To this player" hint="Their username. They are told about it." error={wrong}>
            <Input id="move-to" value={to} onChange={(e) => setTo(e.target.value)} maxLength={40} autoComplete="off" autoCapitalize="none" aria-describedby="move-to-note" aria-invalid={Boolean(wrong)} />
          </Field>
          {!fields.to && <FormError>{error}</FormError>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending || to.trim() === ""}>
              {pending ? "One moment" : "Move them"}
            </Button>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
          </div>
        </form>
        {!npc.forum && (
          <div className="mt-2 border-t pt-4">
            <p className="font-bold">Or to the forum</p>
            <p className="mb-3 text-sm text-muted-foreground">{FORUM_NPCS}</p>
            <Button variant="secondary" disabled={pending} onClick={() => send(null)}>
              Make them the forum&rsquo;s
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EraseNpc({ npc }: { npc: { id: string; name: string; posts: number } }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="destructive">Erase</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Erase {npc.name} for good?</DialogTitle>
        <DialogDescription>
          The sheet, the card and its pictures are gone, and nobody can bring them back.
          {npc.posts > 0 && ` What they wrote stays in ${npc.posts === 1 ? "its thread" : "the threads"}, by “Unknown character”.`}
        </DialogDescription>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await api(`/api/admin/npcs/${npc.id}`, { method: "DELETE" });
                toast.success(`${npc.name} was erased`);
                router.refresh();
              })
            }
          >
            {pending ? "One moment" : "Erase them"}
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Keep</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The admin's list of every NPC. The ones that need somebody come first. */
export function NpcDesk({ office, q }: { office: NpcOffice; q: string }) {
  const { adrift, deleted, cast, total } = office;
  const nothing = q ? `Nobody matches “${q}”.` : "Nobody has made an NPC yet.";
  return (
    <div className="max-w-4xl space-y-12">
      {adrift.length > 0 && (
        <Group title="Nobody looks after them" about="Their player is banned for good, so they are off every list. Give them to somebody else, or to the forum.">
          {adrift.map((c) => (
            <NpcRow key={c.id} npc={c}>
              <MoveNpc adrift npc={{ id: c.id, name: c.alias || c.name, forum: c.isSystemNpc, player: c.user.username }} />
            </NpcRow>
          ))}
        </Group>
      )}
      <Group title={`Every NPC (${total})`} about="Players make and delete their own. You can move one to another player, or to the forum, and take any of them out of the ranking.">
        {cast.length === 0 ? (
          <li className="text-muted-foreground">{nothing}</li>
        ) : (
          cast.map((c) => (
            <NpcRow key={c.id} npc={c}>
              <div className="flex flex-wrap gap-2">
                <RankingToggle character={{ id: c.id, name: c.alias || c.name, unranked: c.unranked }} />
                <MoveNpc npc={{ id: c.id, name: c.alias || c.name, forum: c.isSystemNpc, player: c.user.username }} />
              </div>
            </NpcRow>
          ))
        )}
      </Group>
      {deleted.length > 0 && (
        <Group title="Deleted" about="They can be brought back for 30 days. After that you can erase them. The ones who never wrote or fought are erased by themselves.">
          {deleted.map((c) => {
            const days = daysToRestore(c.droppedAt!);
            return (
              <NpcRow key={c.id} npc={c} note={[c.deletionReason, days > 0 && restorable(days)].filter(Boolean).join(" ")}>
                {days > 0 ? <RestoreNpc npc={{ id: c.id, name: c.alias || c.name, droppedAt: c.droppedAt }} /> : <EraseNpc npc={{ id: c.id, name: c.alias || c.name, posts: c._count.posts }} />}
              </NpcRow>
            );
          })}
        </Group>
      )}
    </div>
  );
}

function Group({ title, about, children }: { title: string; about: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-2xl">{title}</h2>
      <p className="mb-4 max-w-3xl text-muted-foreground">{about}</p>
      <ul className="space-y-1.5">{children}</ul>
    </section>
  );
}

function NpcRow({ npc: c, note, children }: { npc: Row; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-card p-3 pr-4">
      <Portrait src={c.portraitUrl} name={c.name} className="w-12" sizes="48px" />
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={`/characters/${c.id}`} className="font-bold [overflow-wrap:anywhere] hover:underline">
            {c.alias || c.name}
          </Link>
          {c.isSystemNpc && <NpcTag forum />}
          {c.moderationStatus !== "APPROVED" && <StatusTag status={c.moderationStatus} />}
        </p>
        <p className="text-sm text-muted-foreground">
          {!c.isSystemNpc && (
            <>
              <Link href={`/u/${c.user.username}`} className="hover:underline">
                {c.user.username}
              </Link>
              ,{" "}
            </>
          )}
          {c.stats?.total ?? 0} points, {c._count.posts} {c._count.posts === 1 ? "post" : "posts"}
        </p>
        {note && <p className="text-sm [overflow-wrap:anywhere]">{note}</p>}
      </div>
      {children}
    </li>
  );
}
