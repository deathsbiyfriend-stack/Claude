import type { CSSProperties } from "react";
import Link from "@/components/link";
import type { TradeRow } from "@/lib/comics/read";
import { ComicCover } from "./cover";

/** Which of black and white can be read on this colour. */
export const inkOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.19 ? "#101018" : "#ffffff";
};

/** Books on a shelf, with their spines out. One steps forward when it is pointed at, and shows its cover. */
export function Spines({ trades }: { trades: TradeRow[] }) {
  return (
    <ul className="cx-shelf">
      {trades.map((t) => (
        <li key={t.id} className="cx-book-spine" style={{ "--back": t.spine.second, "--on-back": inkOn(t.spine.second), "--band": t.spine.accent, "--on-band": inkOn(t.spine.accent), "--thick": Math.min(1, 0.45 + t.issues * 0.06) } as CSSProperties} data-testid="spine">
          <Link href={`/comics/trades/${t.id}`}>
            <span className="cx-spine-back">
              <b>{t.volumeNumber}</b>
              <span>{t.spineText || t.title}</span>
              <i aria-hidden>Σ</i>
            </span>
            <span className="cx-spine-front" aria-hidden>
              <ComicCover cover={t.cover} title={t.title} line={t.subtitle} sizes="200px" />
            </span>
            <span className="sr-only">
              , {t.issues} {t.issues === 1 ? "issue" : "issues"}, by {t.owner.username}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
