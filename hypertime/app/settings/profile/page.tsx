import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { ProfileStudio } from "@/components/profile/studio";
import { db } from "@/lib/db";
import { profileCosmetics } from "@/lib/profile";
import { readStyle } from "@/lib/profile-style";
import { isScene } from "@/lib/scenes";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Customize your profile" };

export default async function CustomizePage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/settings/profile");
  if (viewer.needsConfirm) redirect("/confirm");
  const [user, worn, items] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { username: true, avatarUrl: true, style: true } }),
    profileCosmetics(viewer.id),
    db.shopItem.findMany({ where: { cosmeticType: "SCENE" }, orderBy: [{ cost: "asc" }, { name: "asc" }], include: { inventory: { where: { userId: viewer.id }, select: { id: true } } } }),
  ]);
  const scenes = items.flatMap((i) => {
    const { scene } = i.design as { scene?: string };
    const owned = i.inventory.length > 0;
    // One an admin took off sale stays usable by whoever already bought it.
    return isScene(scene) && (i.available || owned) ? [{ id: i.id, name: i.name, description: i.description, cost: i.cost, scene, owned }] : [];
  });
  return (
    <div className="page pb-16">
      <PageHeader title="Customize your profile">
        All of it is free except the scenes. Your picture, bio and song are in{" "}
        <Link href="/settings" className="inline-link">
          settings
        </Link>
        , and banners are in the{" "}
        <Link href="/shop#banners" className="inline-link">
          shop
        </Link>
        .
      </PageHeader>
      <ProfileStudio user={{ username: user.username, avatarUrl: user.avatarUrl }} coins={viewer.coins} saved={readStyle(user.style)} playing={worn.scene?.itemId ?? null} banner={worn.banner && { art: worn.banner.art, position: worn.banner.position }} scenes={scenes} />
    </div>
  );
}
