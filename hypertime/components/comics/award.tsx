import Link from "@/components/link";
import type { Award } from "@/lib/comics/around";

const KIND: Record<Award["kind"], { mark: string; name: string; tone: string }> = {
  COVER_OF_THE_MONTH: { mark: "★", name: "Cover of the Month", tone: "gold" },
  LETTER_OF_THE_MONTH: { mark: "✉", name: "Letter of the Month", tone: "blue" },
  NO_PRIZE: { mark: "Ø", name: "No-Prize", tone: "paper" },
};

/** What somebody won at the comic rack. Each leads to what it was for. */
export function Awards({ awards }: { awards: Award[] }) {
  return (
    <ul className="flex flex-wrap gap-2.5" data-testid="comic-awards">
      {awards.map((a) => {
        const { mark, name, tone } = KIND[a.kind];
        // "No-Prize for The Long Night" and "Cover of the Month, July 2026" start with what they are.
        const rest = a.title.startsWith(name) ? a.title.slice(name.length).replace(/^,\s*/, "").trim() : a.title;
        return (
          <li key={a.id} className="min-w-0">
            <Link href={a.href} className="cx-award" data-tone={tone}>
              <span className="cx-award-seal" aria-hidden>
                {mark}
              </span>
              <span className="min-w-0">
                <span className="block font-bold">{name}</span>
                {rest && <span className="block truncate text-sm">{rest}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
