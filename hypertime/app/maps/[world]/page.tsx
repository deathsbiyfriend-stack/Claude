import type { Metadata } from "next";
import { AtlasPage } from "@/components/atlas/atlas-page";
import { directory } from "@/lib/atlas/directory";

export async function generateMetadata({ params }: PageProps<"/maps/[world]">): Promise<Metadata> {
  const world = (await directory()).world.get((await params).world);
  return world ? { title: `${world.name}, the Atlas`, description: world.about } : { title: "The Atlas" };
}

export default async function MapPage({ params, searchParams }: PageProps<"/maps/[world]">) {
  return <AtlasPage world={(await params).world} query={await searchParams} />;
}
