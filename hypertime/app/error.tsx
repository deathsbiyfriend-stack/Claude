"use client";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="page py-24 sm:py-32">
      <h1 className="display max-w-4xl text-6xl sm:text-8xl">Something broke</h1>
      <p className="mt-5 max-w-xl text-xl text-muted-foreground">The page could not load. Anything you had already posted is safe.</p>
      <div className="mt-8 flex flex-wrap gap-2.5">
        <Button size="lg" onClick={reset}>
          Try again
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/">Go home</Link>
        </Button>
      </div>
      {error.digest && <p className="num mt-8 text-sm text-muted-foreground">If you report this, include the code {error.digest}.</p>}
    </div>
  );
}
