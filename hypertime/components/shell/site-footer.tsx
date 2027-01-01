import Link from "@/components/link";
import { SITE } from "@/lib/site";
import { Wordmark } from "../brand";
import { MusicButton } from "./header-tools";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t bg-well">
      <div className="page flex flex-col gap-x-12 gap-y-6 py-8 text-sm text-muted-foreground md:flex-row md:items-start">
        <div className="max-w-xl space-y-2">
          <Wordmark className="h-4 text-foreground" />
          <p>
            {SITE.name} is a fan-made game. It is not affiliated with or endorsed by DC. Characters, art and logos belong to DC and their artists. Imported Codex text comes from the{" "}
            <a className="inline-link" href="https://dc.fandom.com">
              DC Database
            </a>{" "}
            under{" "}
            <a className="inline-link" href="https://creativecommons.org/licenses/by-sa/3.0/">
              CC BY-SA
            </a>
            .
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 md:ml-auto">
          <li>
            <Link className="inline-link" href="/announcements">
              Announcements
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/wanted">
              Wanted characters
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/nemesis">
              Boss fights
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/skirmishes">
              Skirmishes
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/registry">
              Immunity registry
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/patrons">
              Patrons
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/boost">
              Boost our server
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/rules">
              How play works
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/codex">
              Codex
            </Link>
          </li>
          <li>
            <Link className="inline-link" href="/boards/lounge">
              Lounge
            </Link>
          </li>
        </ul>
        <span className="-my-2 text-foreground sm:hidden">
          <MusicButton />
        </span>
      </div>
    </footer>
  );
}
