import { readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { ranksSchema } from "@/lib/schemas";
import { getRank } from "@/lib/stats";
import { requireAdmin } from "@/lib/viewer";

/** Replaces the rank table and re-ranks every character to match. */
export const PUT = route(async (req) => {
  await requireAdmin();
  const rows = await readBody(req, ranksSchema);
  const ranks = rows.map((r, i) => ({ ...r, order: i + 1, maxTotal: rows[i + 1] ? rows[i + 1].minTotal - 1 : null }));
  const changed = await db.$transaction(async (tx) => {
    await tx.rankThreshold.deleteMany();
    await tx.rankThreshold.createMany({ data: ranks });
    let count = 0;
    for (const s of await tx.characterStats.findMany({ select: { id: true, total: true, rank: true } })) {
      const { rankName } = getRank(s.total, ranks);
      if (rankName === s.rank) continue;
      await tx.characterStats.update({ where: { id: s.id }, data: { rank: rankName } });
      count += 1;
    }
    return count;
  });
  return { changed };
});
