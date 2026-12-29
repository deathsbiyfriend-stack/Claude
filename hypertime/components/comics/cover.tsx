import Image from "next/image";
import type { CoverView } from "@/lib/comics/covers";
import type { FinishKey } from "@/lib/comics/finishes";
import { RATINGS, type Rating } from "@/lib/comics/kinds";
import { cn } from "@/lib/utils";
import { PlainCover } from "./page/view";

/** A printed cover, or a plain one with the title on it while there is none that this reader may see. */
export function ComicCover({ cover, title, number, line, sizes, finish, preload, className }: { cover: CoverView | null; title: string; number?: number | null; line?: string | null; sizes: string; finish?: FinishKey | null; preload?: boolean; className?: string }) {
  return (
    <span className={cn("cx-print w-full", className)} data-finish={finish || undefined}>
      {cover?.src ? (
        <Image src={cover.src} alt={`Cover of ${title}${number != null ? ` #${number}` : ""}`} fill sizes={sizes} placeholder={cover.blur ? "blur" : "empty"} blurDataURL={cover.blur ?? undefined} preload={preload} />
      ) : (
        <PlainCover title={title} number={number} line={line} />
      )}
      {cover?.waiting && <span className="cx-waiting">Art waits for review</span>}
    </span>
  );
}

const CODE: Record<Rating, string> = { ALL_AGES: "bg-[#0f7a41]", TEEN: "bg-[#1f5bb5]", MATURE: "bg-[#8a2be2]", ADULTS_ONLY: "bg-crimson" };
/** The stamp of the Comic Code. */
export const RatingMark = ({ rating, className }: { rating: Rating; className?: string }) => (
  <span className={cn("inline-flex h-6 w-fit items-center rounded-sm px-2 text-[0.8125rem] font-bold whitespace-nowrap text-white", CODE[rating], className)}>
    <span className="sr-only">Rated </span>
    {RATINGS[rating].name}
  </span>
);
