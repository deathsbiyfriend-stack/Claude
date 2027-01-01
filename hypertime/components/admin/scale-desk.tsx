"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, errorMessage, useRequest } from "@/lib/client";
import type { ScaleOffice } from "@/lib/scale/office";
import { ALL_SCALES, scaleName } from "@/lib/scale/rules";
import { Portrait } from "../avatar";
import { NpcTag } from "../characters/npc-tag";
import { selectClass } from "../field";
import { ScaleBars } from "../scale/badge";
import { SetScale } from "../scale/section";
import { Button } from "../ui/button";

type Row = ScaleOffice["known"][number];

/** Everybody and how big they are, to go through in one sitting. Choosing something saves it. */
export function ScaleTable({ office, q }: { office: ScaleOffice; q: string }) {
  const { unknown, known, more } = office;
  return (
    <div className="max-w-4xl space-y-12">
      {unknown.length > 0 && (
        <Group title={`Nobody knows yet (${unknown.length})`} about="Their names are not on the built-in list of DC characters, so they stand at Street until somebody says otherwise. Keeping them there counts as well.">
          {unknown.map((c) => (
            <Person key={`${c.id}:${c.stats.scale}`} c={c} keep />
          ))}
        </Group>
      )}
      <Group title={unknown.length > 0 ? "Everybody else" : "Everybody"} about="What you choose counts at once, and their player is told. Cosmic and Abstract take somebody out of the ranking.">
        {known.length === 0 ? <li className="text-muted-foreground">{q ? `Nobody matches “${q}”.` : "Nobody is here yet."}</li> : known.map((c) => <Person key={`${c.id}:${c.stats.scale}`} c={c} />)}
      </Group>
      {more && <p className="text-muted-foreground">This is the first five hundred. Search to find the rest.</p>}
    </div>
  );
}

const Group = ({ title, about, children }: { title: string; about: string; children: React.ReactNode }) => (
  <section>
    <h2 className="mb-1 text-2xl">{title}</h2>
    <p className="mb-4 max-w-3xl text-muted-foreground">{about}</p>
    <ul className="space-y-1.5">{children}</ul>
  </section>
);

function Person({ c, keep = false }: { c: Row; keep?: boolean }) {
  const router = useRouter();
  const { run, pending } = useRequest();
  const name = c.alias || c.name;
  const save = (scale: number) =>
    void run(async () => {
      try {
        await api(`/api/characters/${c.id}/scale`, { method: "PUT", json: { scale } });
        toast.success(`${name}: ${scaleName(scale)}`);
        router.refresh();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    });
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-card p-3 pr-4" data-testid="scale-row">
      <Portrait src={c.portraitUrl} name={c.name} className="w-12" sizes="48px" />
      <div className="min-w-0 flex-1 basis-52">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={`/characters/${c.id}#scale`} className="font-bold [overflow-wrap:anywhere] hover:underline">
            {name}
          </Link>
          {c.isNpc && <NpcTag forum={c.isSystemNpc} />}
        </p>
        <p className="text-sm text-muted-foreground">
          {!c.isSystemNpc && `${c.user.username}, `}
          {c.stats.total} points{c.unranked && ", out of the ranking"}
          {c.scaleAsk !== null && `, asked for ${scaleName(c.scaleAsk)}`}
        </p>
        {c.usual && c.usual.scale !== c.stats.scale && (
          <button type="button" disabled={pending} onClick={() => save(c.usual!.scale)} className="text-left text-sm font-semibold text-link hover:underline">
            Usually {scaleName(c.usual.scale)}. Use that
          </button>
        )}
      </div>
      <label className="flex items-center gap-2.5">
        <ScaleBars scale={c.stats.scale} className="text-2xl" />
        <span className="sr-only">Scale of {name}</span>
        <select value={c.stats.scale} disabled={pending} onChange={(e) => save(Number(e.target.value))} className={`${selectClass} w-44`}>
          {[...ALL_SCALES].reverse().map((s) => (
            <option key={s} value={s}>
              {scaleName(s)}
            </option>
          ))}
        </select>
      </label>
      {keep && (
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => save(c.stats.scale)}>
          Keep {scaleName(c.stats.scale)}
        </Button>
      )}
      <SetScale c={{ id: c.id, name, scale: c.stats.scale, restraint: c.restraint, usual: c.usual }} admin label="More" />
    </li>
  );
}
