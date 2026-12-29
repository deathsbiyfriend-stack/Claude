import Link from "@/components/link";
import type { NemesisPart } from "@/lib/nemesis/read";
import { TROPHY_LINE } from "@/lib/nemesis/words";
import type { Trophy } from "@/lib/nemesis/rewards";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { StatusTag } from "../page-header";
import { Button } from "../ui/button";
import { FileView, NemesisTag, ThreatTag } from "./bits";
import { MakeNemesis, StandDown } from "./nemesis-tools";

type Who = { id: string; name: string };
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const record = ({ unbroken, wins, losses }: NemesisPart, name: string) =>
  unbroken
    ? `Nemesis Unbroken. Nobody has brought ${name} down since ${wins === 1 ? "their victory" : "their last victory"}.`
    : wins > 0
      ? `Stood over them all ${times(wins)}, and was brought down ${times(losses)}.`
      : losses > 0
        ? `Brought down ${times(losses)}, and still not done.`
        : "An enemy with a player behind them, waiting for heroes to stand in their way.";

/** Across the top of the page of whoever is somebody's Nemesis. */
export function NemesisBanner({ part, character }: { part: NemesisPart; character: Who }) {
  const { file, status, fight, wins, losses } = part;
  const ready = file && status === "APPROVED";
  return (
    <aside aria-label="About this Nemesis" className="nm-cover dark" data-testid="nemesis-banner">
      <div className="page relative flex flex-wrap items-center gap-x-10 gap-y-4 py-5">
        <div className="min-w-0 flex-1 basis-80">
          <p className="flex flex-wrap items-center gap-2">
            <NemesisTag />
            {file && ready && <ThreatTag tier={file.tier} />}
            {file && status && !ready && <StatusTag status={status} label={status === "PENDING" ? "Threat file under review" : "Threat file sent back"} />}
          </p>
          <p className="mt-2 text-lg font-bold">{record(part, character.name)}</p>
          {part.owner && status === "DENIED" && part.modComment && <p className="mt-1 text-white/80 [overflow-wrap:anywhere]">{part.modComment}</p>}
        </div>
        <dl className="flex gap-7">
          {[
            ["Won", wins],
            ["Lost", losses],
          ].map(([label, n]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-sm text-white/75">{label}</dt>
              <dd className="display num text-4xl leading-none">{n}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          {fight && (
            <Button asChild variant="destructive">
              <Link href={`/threads/${fight.threadId}#fight`}>{fight.lobby ? "Stand against them" : "See the fight"}</Link>
            </Button>
          )}
          {part.owner && (
            <>
              {!fight && ready && (
                <Button asChild variant="destructive">
                  <Link href="/nemesis/fights/new">Open a boss fight</Link>
                </Button>
              )}
              <Button asChild variant={file ? "outline" : "gold"}>
                <Link href="/nemesis/build">{file ? "Threat file" : "Write their threat file"}</Link>
              </Button>
              {!fight && <StandDown character={character} />}
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

/** How they fight, for whoever thinks about standing against them. */
export const ThreatSection = ({ part }: { part: NemesisPart }) =>
  part.isNemesis && part.file ? (
    <section id="threat" className="scroll-mt-24">
      <h2 className="mb-5 text-3xl">Threat file</h2>
      <FileView file={part.file} arena={part.arena} />
    </section>
  ) : null;

/** In the margin: what they have done in boss fights, and the way to make them the Nemesis. */
export function NemesisAside({ part, character, can }: { part: NemesisPart; character: Who; /** They could be made the Nemesis of whoever is looking. */ can: boolean }) {
  const { stood, brought } = part.hero;
  const offer = can && !part.isNemesis;
  if (stood === 0 && !offer) return null;
  return (
    <section>
      <h2 className="mb-3 text-3xl">Boss fights</h2>
      <div className="space-y-4 rounded-md bg-card p-4">
        {stood > 0 && (
          <p>
            Stood in <span className="num font-bold">{stood}</span> {stood === 1 ? "boss fight" : "boss fights"}
            {brought > 0 && (
              <>
                {" "}
                and helped stop <span className="num font-bold">{brought === stood ? (brought === 1 ? "the Nemesis" : "every Nemesis") : brought}</span>
              </>
            )}
            .
          </p>
        )}
        {offer && (
          <div>
            <p className="mb-3 text-muted-foreground">Make {character.name} an enemy that others team up against, with you in the role.</p>
            <MakeNemesis character={character} instead={part.instead} />
          </div>
        )}
      </div>
    </section>
  );
}

/** Everything somebody has taken home from boss fights. */
export function TrophyWall({ trophies }: { trophies: Trophy[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2.5" data-testid="trophies">
      {trophies.map((t) => {
        const { title, line } = TROPHY_LINE[t.kind](t.nemesisName);
        const body = (
          <>
            <Portrait src={t.portraitUrl} name={t.nemesisName} className={cn("w-full", t.kind !== "LORD" && "grayscale transition-[filter] group-hover:grayscale-0")} sizes="170px" />
            <span className={cn("absolute inset-x-0 bottom-0 block border-t-4 px-2.5 py-2 text-white", t.kind === "CHAMPION" ? "border-[#ffc629] bg-[#0b1437]" : t.kind === "LORD" ? "border-crimson bg-[#12060d]" : "border-white/70 bg-[#26303f]")}>
              <span className="block leading-tight font-bold [overflow-wrap:anywhere]">{title}</span>
              <span className="mt-0.5 block text-xs text-white/80">{line}</span>
            </span>
          </>
        );
        return (
          <li key={t.id} className="group relative overflow-hidden rounded-md">
            {t.threadId ? (
              <Link href={`/threads/${t.threadId}#fight`} className="block outline-none focus-visible:ring-4 focus-visible:ring-ring">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}
