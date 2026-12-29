"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormError, selectClass } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, useRequest } from "@/lib/client";
import { ROLES, type CreditRole } from "@/lib/comics/kinds";
import type { RunEdit } from "@/lib/comics/read";
import { cn } from "@/lib/utils";
import { Sequence } from "./sequence";

type Credit = RunEdit["credits"][number];
const nameOf = (c: Credit) => c.user?.username ?? c.name ?? "";

/** The Bullpen: who did what, in the order it is printed. */
export function CreditsEditor({ runId, credits: saved }: { runId: string; credits: Credit[] }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [credits, setCredits] = useState(saved);
  const [was, setWas] = useState(saved);
  if (was !== saved) {
    setWas(saved);
    setCredits(saved);
  }
  const [role, setRole] = useState<CreditRole>("ART");
  const [who, setWho] = useState("");
  const [guest, setGuest] = useState(false);
  const at = `/api/comics/runs/${runId}/credits`;
  return (
    <div className="space-y-4">
      <Sequence
        items={credits}
        onChange={setCredits}
        onDrop={(next) => void run(async () => void (await api(`${at}/reorder`, { method: "PATCH", json: { ids: next.map((c) => c.id) } })))}
        name={(c) => `${ROLES[c.role].name} ${nameOf(c)}`}
      >
        {(c) => (
          <div className="flex items-center gap-3">
            <span className="w-28 shrink-0 text-sm text-muted-foreground">{ROLES[c.role].line}</span>
            <strong className="min-w-0 flex-1 [overflow-wrap:anywhere]">{nameOf(c)}</strong>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={pending}
              aria-label={`Take out ${ROLES[c.role].name} ${nameOf(c)}`}
              onClick={() =>
                void run(async () => {
                  await api(`${at}/${c.id}`, { method: "DELETE" });
                  router.refresh();
                })
              }
            >
              <X />
            </Button>
          </div>
        )}
      </Sequence>
      {credits.every((c) => c.role !== "WRITER") && <p className="text-muted-foreground">Without a writer, the credits page is left out of the comic.</p>}
      <form
        className="flex flex-wrap items-end gap-2 rounded-md bg-card p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api(at, { json: { role, ...(guest ? { name: who } : { username: who }) } });
            setWho("");
            router.refresh();
          });
        }}
      >
        <label className="min-w-32 flex-1">
          <span className="mb-1 block text-sm font-bold">They did</span>
          <select value={role} onChange={(e) => setRole(e.target.value as CreditRole)} className={selectClass}>
            {(Object.entries(ROLES) as [CreditRole, { name: string }][]).map(([key, r]) => (
              <option key={key} value={key}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-28 flex-1">
          <span className="mb-1 block text-sm font-bold">Who</span>
          <select value={guest ? "guest" : "member"} onChange={(e) => setGuest(e.target.value === "guest")} className={selectClass}>
            <option value="member">A member</option>
            <option value="guest">A guest</option>
          </select>
        </label>
        <label className="min-w-40 flex-[2]">
          <span className="mb-1 block text-sm font-bold">{guest ? "Their name" : "Their username"}</span>
          <Input value={who} maxLength={guest ? 60 : 40} onChange={(e) => setWho(e.target.value)} aria-invalid={!!(fields.username ?? fields.name)} autoComplete="off" autoCapitalize="off" />
        </label>
        <Button type="submit" disabled={pending || who.trim() === ""}>
          Add
        </Button>
        <div className={cn("w-full", !error && "hidden")}>
          <FormError>{error}</FormError>
        </div>
      </form>
    </div>
  );
}
