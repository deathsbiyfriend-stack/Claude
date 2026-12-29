import Link from "@/components/link";
import { TIERS } from "@/lib/nemesis/file";
import type { MyNemesis } from "@/lib/nemesis/nemesis";
import { StatusTag } from "../page-header";
import { Button } from "../ui/button";
import { Cover, NemesisTag, ThreatTag } from "./bits";
import { StandDown } from "./nemesis-tools";

/** The viewer's own Nemesis, and whatever comes next for them. */
export function MyNemesisCard({ mine }: { mine: MyNemesis }) {
  const { character: c, file, status, modComment, problems, fight } = mine;
  const ready = file && status === "APPROVED" && problems.length === 0 && c.approved;
  const next = fight
    ? { line: "Their fight is open.", href: `/threads/${fight.threadId}#fight`, label: "Go to the fight" }
    : !c.approved
      ? { line: "A moderator has to approve their sheet first.", href: `/characters/${c.id}`, label: "Their page" }
      : !file
        ? { line: "Next, write their threat file: how they fight, and how they can be stopped.", href: "/nemesis/build", label: "Write the threat file" }
        : problems.length > 0
          ? { line: `Their sheet has changed, and the threat file no longer fits it. ${problems[0].message}`, href: "/nemesis/build", label: "Fix the threat file" }
          : status === "PENDING"
            ? { line: "A moderator is reading the threat file. You will be told.", href: "/nemesis/build", label: "Change it" }
            : status === "DENIED"
              ? { line: modComment ?? "The threat file was sent back.", href: "/nemesis/build", label: "Make changes" }
              : { line: `They are ready for 2 to ${TIERS[file.tier].heroes} heroes.`, href: "/nemesis/fights/new", label: "Open a boss fight" };
  return (
    <Cover name={`${c.name}, your Nemesis`} portraitUrl={c.portraitUrl} className="rounded-md">
      <div className="max-w-2xl px-5 py-6 sm:px-8 sm:py-8" data-testid="my-nemesis">
        <div className="flex flex-wrap items-center gap-2">
          <NemesisTag />
          {file && <ThreatTag tier={file.tier} />}
          {file && status && status !== "APPROVED" && <StatusTag status={status} />}
        </div>
        <h2 className="display mt-3 text-5xl [overflow-wrap:anywhere] sm:text-6xl">
          <Link href={`/characters/${c.id}`} className="hover:underline">
            {c.name}
          </Link>
        </h2>
        <p className="mt-2 text-lg text-white/90 [overflow-wrap:anywhere]">{next.line}</p>
        {c.wins + c.losses > 0 && (
          <p className="mt-1 text-white/80">
            Stood over them <span className="num font-bold text-white">{c.wins}</span> {c.wins === 1 ? "time" : "times"}, brought down <span className="num font-bold text-white">{c.losses}</span>.
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button asChild variant={ready && !fight ? "destructive" : "gold"} size="lg">
            <Link href={next.href}>{next.label}</Link>
          </Button>
          {ready && (
            <Button asChild variant="outline" size="lg">
              <Link href="/nemesis/build">Change the threat file</Link>
            </Button>
          )}
          {!fight && <StandDown character={c} />}
        </div>
      </div>
    </Cover>
  );
}
