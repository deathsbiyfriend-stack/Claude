import type { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, route } from "../api";
import { db } from "../db";
import { requireMember, requireViewer } from "../viewer";
import { heldBy, type Me } from "./accounts";

/** Whose phone a request comes from. Every tab says for itself, so that changing character in one cannot make another post as them. */
export async function requirePhone(req: NextRequest): Promise<Me> {
  const viewer = req.method === "GET" ? await requireViewer() : await requireMember();
  const said = req.headers.get("x-phone");
  const id = z.uuid().safeParse(said).success ? said! : (await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { activePhoneId: true } })).activePhoneId;
  const account = id && (await db.phoneAccount.findFirst({ where: { id, ...heldBy(viewer) }, select: { id: true, handle: true, displayName: true, characterId: true } }));
  if (!account) throw new ApiError(409, "This phone is not in service any more. Choose another character.");
  return { id: account.id, userId: viewer.id, viewer, handle: account.handle, name: account.displayName, characterId: account.characterId };
}

type Ctx<P extends string> = { params: Promise<Record<P, string>> };
type Asked<P extends string> = { me: Me; req: NextRequest; params: Record<P, string>; /** From the address: ?before=… */ ask: (name: string) => string | null };
/** A route that only works from a phone. Nothing it answers may be kept by a browser or anything in between. */
export const phone = <P extends string = never>(handler: (asked: Asked<P>) => Promise<object | null | undefined | void>) =>
  route<Ctx<P>>(async (req, ctx) => {
    const [me, params] = await Promise.all([requirePhone(req), ctx.params]);
    const ask = (name: string) => req.nextUrl.searchParams.get(name);
    return Response.json((await handler({ me, req, params: params ?? {}, ask })) ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  });
/** Where the last page ended. */
export const cursor = (value: string | null) => (value && z.uuid().safeParse(value).success ? value : null);
