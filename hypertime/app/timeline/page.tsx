import type { Metadata } from "next";
import { TimeStream } from "@/components/timeline/time-stream";
import { liveThreads, getStream } from "@/lib/timeline/read";
import { getViewer } from "@/lib/viewer";
import "./timeline.css";

export const metadata: Metadata = { title: "The Time Stream", description: "The history of this world, written by the people in it." };

export default async function TimelinePage() {
  const viewer = await getViewer();
  const [stream, threads] = await Promise.all([getStream(viewer), liveThreads(viewer)]);
  return <TimeStream stream={stream} threads={threads} />;
}
