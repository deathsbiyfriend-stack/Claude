import { cache } from "react";
import { db } from "./db";

export type Board = { slug: string; name: string; about: string; art: string; section: string; inCharacter: boolean };

/** Every board, in the order they are shown. Asked for once per page, however many parts of it need one. */
export const listBoards = cache((): Promise<Board[]> =>
  db.board.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { slug: true, name: true, about: true, art: true, section: true, inCharacter: true } }),
);
export const getBoard = async (slug: string) => (await listBoards()).find((b) => b.slug === slug);
