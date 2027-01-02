import type { Metadata } from "next";
import { AtlasPage } from "@/components/atlas/atlas-page";

export const metadata: Metadata = { title: "The Atlas", description: "Every phone leaves a light. This is where they are." };

export default async function MapsPage({ searchParams }: PageProps<"/maps">) {
  return <AtlasPage world="earth" query={await searchParams} />;
}
