"use client";
import { ChevronDown, CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import type { RoleDesk, RoleDone, RoleRow } from "@/lib/skeets/handle";
import { FormError } from "../field";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Switch } from "../ui/switch";

const select = "h-11 w-full rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";
const people = (n: number | null) => (n === null ? "" : n === 1 ? "1 person" : `${n} people`);
const inBrackets = (n: number | null) => (n === null ? "" : ` (${people(n)})`);
const change = (json: object) => api<RoleDone>("/api/admin/discord/roles", { method: "PATCH", json });

/** Which of the server's roles each choice in Skeets' menus uses, so that he never needs a second one for the same thing. */
export function RoleList({ desk }: { desk: RoleDesk }) {
  const doubles = desk.groups.flatMap((g) => g.rows.flatMap((row) => row.doubles.map((double) => ({ row, double }))));
  return (
    <section className="max-w-3xl space-y-8" aria-labelledby="menu-roles">
      <div>
        <h2 id="menu-roles" className="mb-2 text-2xl">
          Roles in the menus
        </h2>
        <p className="text-lg leading-relaxed">Next to each choice is the role people get for it. Skeets found these by their names and keeps to them, so you can rename a role on Discord whenever you like. If he picked the wrong one, choose another here.</p>
      </div>
      <Making making={desk.making} />
      {doubles.length > 0 && (
        <div>
          <h3 className="mb-3 text-xl">Two roles for the same thing</h3>
          <ul className="space-y-3">
            {doubles.map(({ row, double }) => (
              <Double key={double.id} row={row} double={double} />
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-2">
        {desk.groups.map((group) => (
          <Group key={group.label} group={group} desk={desk} />
        ))}
      </div>
      <div className="space-y-2 text-muted-foreground">
        {desk.teams.all > 0 && (
          <p>
            Team roles are kept apart: {desk.teams.ready} of {desk.teams.all} are ready. To change one, use /faction setup in Discord and fill in the team and its role.
          </p>
        )}
        {desk.tooHigh.length > 0 && <p className="[overflow-wrap:anywhere]">Not in these lists, because they are above Skeets: {desk.tooHigh.join(", ")}. In Server Settings, Roles, drag Skeets above a role to use it here.</p>}
      </div>
    </section>
  );
}

function Making({ making }: { making: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <div className="rounded-md bg-card px-5 py-4">
      <label className="flex cursor-pointer items-center justify-between gap-6">
        <span className="min-w-0">
          <span className="block text-lg font-bold">Skeets may make missing roles</span>
          <span className="block text-muted-foreground">Off means that a choice without a role stays out of the menu until you give it one. On means that he makes the role the first time somebody picks it.</span>
        </span>
        <Switch
          checked={making}
          disabled={pending}
          onCheckedChange={(on) =>
            void run(async () => {
              await change({ making: on });
              toast.success(on ? "Skeets makes what is missing now" : "Skeets makes no more roles for the menus");
              router.refresh();
            })
          }
        />
      </label>
      <FormError>{error}</FormError>
    </div>
  );
}

function Double({ row, double }: { row: RoleRow; double: RoleRow["doubles"][number] }) {
  const router = useRouter();
  const { run, pending, error, setError } = useRequest();
  const [open, setOpen] = useState(false);
  const role = row.role!;
  return (
    <li className="space-y-3 rounded-md border border-gold bg-gold/12 px-4 py-3">
      <p className="[overflow-wrap:anywhere]">
        Skeets uses <strong>{role.name}</strong>
        {inBrackets(role.people)}. Your server also has <strong>{double.name}</strong>
        {inBrackets(double.people)}.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => (setError(null), setOpen(true))}>
          Make them one role
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-auto min-h-9 max-w-full whitespace-normal"
          disabled={pending}
          onClick={() =>
            void run(async () => {
              await change({ choice: row.choice, role: double.id });
              toast.success(`Skeets uses ${double.name} now`);
              router.refresh();
            })
          }
        >
          Use {double.name} instead
        </Button>
      </div>
      {!open && <FormError>{error}</FormError>}
      <Dialog open={open} onOpenChange={(on) => !pending && setOpen(on)}>
        <DialogContent>
          <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Keep {role.name}, delete {double.name}?</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {double.people === 0 ? `Nobody has ${double.name}, so Skeets only deletes it from your server.` : `Skeets first gives ${role.name} to ${double.people === null ? "everybody" : double.people === 1 ? "the 1 person" : `all ${double.people} people`} with ${double.name}. Then he deletes ${double.name} from your server.`} A deleted role cannot be brought back.
          </DialogDescription>
          <div className="space-y-3 [overflow-wrap:anywhere]">
            {double.rooms.length > 0 && (
              <p>
                {double.rooms.length === 1 ? "This channel has a rule" : "These channels have rules"} for {double.name}, which {double.rooms.length === 1 ? "goes" : "go"} with it: <strong>{double.rooms.join(", ")}</strong>.
              </p>
            )}
            <p>Does Discord’s own onboarding or another bot hand out {double.name}? Change it to {role.name} there first.</p>
          </div>
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              className="h-auto min-h-10 max-w-full whitespace-normal"
              disabled={pending}
              onClick={() =>
                void run(async () => {
                  const { moved } = await change({ choice: row.choice, fold: double.id });
                  toast.success(moved ? `Done. ${people(moved)} got ${role.name}, and ${double.name} is gone.` : `Done. ${double.name} is gone.`);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {pending ? "Moving people…" : `Delete ${double.name}`}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              Keep both
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </li>
  );
}

function Group({ group, desk }: { group: RoleDesk["groups"][number]; desk: RoleDesk }) {
  const ready = group.rows.filter((r) => r.role && !r.wrong).length;
  return (
    <details className="group rounded-md bg-card" open={group.rows.some((r) => r.wrong)}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-md px-4 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 text-lg font-bold">{group.label}</span>
        <span className="num shrink-0 text-muted-foreground">
          {ready} of {group.rows.length}
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <ul className="divide-y border-t px-4">
        {group.rows.map((row) => (
          <Row key={row.choice} row={row} desk={desk} />
        ))}
      </ul>
    </details>
  );
}

function Row({ row, desk }: { row: RoleRow; desk: RoleDesk }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const now = row.leftOut ? "none" : (row.role?.id ?? "");
  // What was just chosen stays in view until the page has caught up with it.
  const [going, setGoing] = useState<{ from: string; to: string } | null>(null);
  const choose = (to: string) => {
    setGoing({ from: now, to });
    void run(async () => {
      const { role } = await change({ choice: row.choice, role: to }).catch((e) => {
        setGoing(null);
        throw e;
      });
      toast.success(role ? `${row.choice} uses ${role} now` : `${row.choice} is out of the menu`);
      router.refresh();
    });
  };
  const note = row.wrong ?? (row.leftOut || row.role ? null : desk.making ? "No role yet. Skeets makes one when somebody picks this." : "No role yet, so it is not in the menu.");
  return (
    <li className="grid items-center gap-x-5 gap-y-1.5 py-3 sm:grid-cols-2">
      <label htmlFor={`role-${row.choice}`} className="font-bold">
        {row.emoji && <span aria-hidden>{row.emoji} </span>}
        {row.choice}
      </label>
      <select id={`role-${row.choice}`} className={select} value={going?.from === now ? going.to : now} disabled={pending} onChange={(e) => choose(e.target.value)}>
        {now === "" && (
          <option value="" disabled>
            No role yet
          </option>
        )}
        {row.role && (
          <option value={row.role.id}>
            {row.role.name}
            {inBrackets(row.role.people)}
          </option>
        )}
        {!row.role && <option value="new">Make a new role for this</option>}
        <option value="none">Leave it out of the menu</option>
        <optgroup label="Your other roles">
          {desk.free.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </optgroup>
      </select>
      {note && (
        <p className="flex gap-2 text-sm text-muted-foreground sm:col-start-2">
          {row.wrong && <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-gold" />}
          {note}
        </p>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-destructive sm:col-start-2">{error}</p>}
    </li>
  );
}
