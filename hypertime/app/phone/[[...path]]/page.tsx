import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Phone } from "@/components/phone/phone";
import type { Boot } from "@/components/phone/use-phone";
import { db } from "@/lib/db";
import { openPhone, type Me } from "@/lib/phone/accounts";
import { homeScreen } from "@/lib/phone/home";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: { absolute: "Phone" }, robots: { index: false } };

/**
 * The phone. Every address under /phone is this one page: it hands over who is holding the phone, and from there the
 * screens change in the browser without coming back here.
 */
export default async function PhonePage({ params, searchParams }: PageProps<"/phone/[[...path]]">) {
  const [viewer, { path = [] }, query, jar] = await Promise.all([getViewer(), params, searchParams, cookies()]);
  const here = `/phone${path.map((p) => `/${p}`).join("")}`;
  if (!viewer) {
    const rest = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
    redirect(`/login?next=${encodeURIComponent(`${here}${rest && `?${rest}`}`)}`);
  }
  const { accounts, activeId } = await openPhone(viewer, typeof query.as === "string" ? query.as : null);
  const active = accounts.find((a) => a.id === activeId);
  const me: Me | null = active ? { id: active.id, userId: viewer.id, viewer, handle: active.handle, name: active.name, characterId: active.characterId } : null;
  const [data, waiting] = await Promise.all([me && path.length === 0 ? homeScreen(me) : null, accounts.length === 0 ? db.character.findFirst({ where: { userId: viewer.id, isNpc: false, moderationStatus: "PENDING" }, orderBy: { createdAt: "desc" }, select: { name: true, alias: true } }) : null]);
  const boot: Boot = {
    accounts,
    activeId,
    first: data && { path: "home", data },
    dark: (viewer.settings.theme ?? jar.get("theme")?.value) !== "light",
    tier: viewer.boosterTier,
    coins: viewer.coins,
    locked: path.length === 0 && !jar.has("phone-awake"),
    waiting: waiting && (waiting.alias || waiting.name),
  };
  return <Phone boot={boot} />;
}
