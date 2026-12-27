import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CardStudio } from "@/components/cards/studio/studio";
import Link from "@/components/link";
import { PageHeader } from "@/components/page-header";
import { MOST_LOOKS, studio } from "@/lib/cards/cards";
import { MOST_PICTURES } from "@/lib/cards/pictures";
import { calledBy } from "@/lib/cards/view";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Design their card" };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function CardPage({ params, searchParams }: PageProps<"/characters/[id]/card">) {
  const [{ id }, { for: start }, viewer] = await Promise.all([params, searchParams, getViewer()]);
  if (!UUID.test(id)) notFound();
  if (!viewer) redirect(`/login?next=/characters/${id}/card`);
  if (viewer.needsConfirm) redirect("/confirm");
  const data = await studio(viewer, id);
  if (!data) notFound();
  return (
    <div className="page pb-16">
      <PageHeader title={`${calledBy(data.view)}’s card`}>
        It goes next to everything they post, and it follows them into fights. The box around their words is made here too, under Their posts. Most of it is free. The rest is in the{" "}
        <Link href="/shop#cards" className="inline-link">
          shop
        </Link>
        , or comes with a higher rank.
      </PageHeader>
      <CardStudio data={data} coins={viewer.coins} most={{ looks: MOST_LOOKS, pictures: MOST_PICTURES }} start={start === "posts" ? "posts" : "card"} />
    </div>
  );
}
