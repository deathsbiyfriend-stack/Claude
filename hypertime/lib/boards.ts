import { cache } from "react";
import { ApiError } from "./api";
import { inSections, settle } from "./board-sections";
import { db, type Tx } from "./db";

export type Board = { slug: string; name: string; about: string; art: string; section: string; inCharacter: boolean; /** Where its threads are set, on the Atlas. */ locationRegionId: string | null };

const IN_ORDER = [{ order: "asc" }, { createdAt: "asc" }] as const;

/** Every board, in the order they are shown. Asked for once per page, however many parts of it need one. */
export const listBoards = cache((): Promise<Board[]> =>
  db.board.findMany({ orderBy: [...IN_ORDER], select: { slug: true, name: true, about: true, art: true, section: true, inCharacter: true, locationRegionId: true } }),
);
export const getBoard = async (slug: string) => (await listBoards()).find((b) => b.slug === slug);

/** Two admins at once wait for each other. Everybody can still read. */
async function lockBoards(tx: Tx) {
  await tx.$executeRaw`LOCK TABLE "boards" IN SHARE ROW EXCLUSIVE MODE`;
  return tx.board.findMany({ orderBy: [...IN_ORDER], select: { slug: true, section: true, inCharacter: true } });
}
const number = (tx: Tx, boards: { slug: string }[]) =>
  tx.$executeRaw`UPDATE "boards" SET "order" = placed.place * 10 FROM unnest(${boards.map((b) => b.slug)}::text[]) WITH ORDINALITY AS placed(slug, place) WHERE placed.slug = "boards".slug`;

/** Saves the order somebody put them in. It has to name every board once, so that none gets lost between two admins. */
export const arrangeBoards = (slugs: string[]) =>
  db.$transaction(async (tx) => {
    const boards = new Map((await lockBoards(tx)).map((b) => [b.slug, b]));
    const wanted = [...new Set(slugs)].flatMap((slug) => boards.get(slug) ?? []);
    if (wanted.length !== boards.size || slugs.length !== boards.size) throw new ApiError(409, "Somebody added or deleted a location in the meantime. Here is the list as it is now, so try again.");
    await number(tx, inSections(wanted));
  });

/** Changes the boards, and then puts this one last in its section if it is new there. */
export const saveBoard = (slug: string, save: (tx: Tx) => Promise<{ section: string; inCharacter: boolean }>) =>
  db.$transaction(async (tx) => {
    const boards = await lockBoards(tx);
    const board = { ...(await save(tx)), slug };
    if (boards.find((b) => b.slug === slug)?.section !== board.section) await number(tx, settle(boards, board));
  });
