import { z } from "zod";
import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { db } from "@/lib/db";
import { notify } from "@/lib/notify";
import { requireAdmin } from "@/lib/viewer";

const schema = z.object({ role: z.enum(["USER", "MODERATOR", "ADMIN"]).optional(), grant: z.number().int().min(-100_000).max(100_000).optional(), confirmEmail: z.literal(true).optional() });

export const PATCH = route<RouteContext<"/api/admin/users/[id]">>(async (req, { params }) => {
  const viewer = await requireAdmin();
  const id = uuidOr404((await params).id);
  const { role, grant, confirmEmail } = await readBody(req, schema);
  if (role) {
    // Otherwise the last admin could lock everyone out, themselves included.
    if (id === viewer.id) throw new ApiError(409, "You cannot change your own role. Ask another admin.");
    await db.user.update({ where: { id }, data: { role } });
  }
  if (confirmEmail) await db.user.update({ where: { id }, data: { emailConfirmedAt: new Date() } });
  if (grant) {
    const { count } = await db.user.updateMany({ where: { id, ...(grant < 0 && { coins: { gte: -grant } }) }, data: { coins: { increment: grant } } });
    if (count === 0) throw new ApiError(409, "That would take their balance below zero.");
    // What they earned goes first, and only then what came with a boost. `coins` has already gone down here.
    if (grant < 0) await db.$executeRaw`UPDATE users SET "boostCoins" = GREATEST(0, "boostCoins" - GREATEST(0, ${-grant}::int - GREATEST(0, coins + ${-grant}::int - "boostCoins"))) WHERE id = ${id}::uuid`;
    await db.coinTransaction.create({ data: { userId: id, amount: grant, reason: `Adjusted by ${viewer.username}` } });
    await notify(id, { type: "COINS", title: grant > 0 ? `You were given ${grant} coins` : `${-grant} coins were removed`, body: `By ${viewer.username}.`, href: "/shop" });
  }
});
