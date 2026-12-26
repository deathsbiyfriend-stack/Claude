import type { Metadata } from "next";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="page py-24 sm:py-32">
      <h1 className="display max-w-4xl text-6xl sm:text-8xl">This page is not on any Earth</h1>
      <p className="mt-5 max-w-xl text-xl text-muted-foreground">The link may be old, or the thread may still be waiting for a moderator.</p>
      <div className="mt-8 flex flex-wrap gap-2.5">
        <Button asChild size="lg">
          <Link href="/boards">Go to the boards</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/roster">See the roster</Link>
        </Button>
      </div>
    </div>
  );
}
