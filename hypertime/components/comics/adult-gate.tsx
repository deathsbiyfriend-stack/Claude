"use client";
import { usePathname, useRouter } from "next/navigation";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/components/viewer-context";
import { api, useRequest } from "@/lib/client";

function useConfirm() {
  const viewer = useViewer();
  const router = useRouter();
  const path = usePathname();
  const { run, pending, error } = useRequest();
  const confirm = () => {
    if (!viewer) return router.push(`/login?next=${encodeURIComponent(path)}`);
    void run(async () => {
      await api("/api/comics/adult", { method: "POST" });
      router.refresh();
    });
  };
  return { confirm, pending, error, guest: !viewer };
}

/** In place of a comic that is for adults only, the first time. */
export function AdultGate({ title }: { title: string }) {
  const { confirm, pending, error, guest } = useConfirm();
  return (
    <div className="page grid min-h-[60vh] place-items-center py-16">
      <div className="max-w-xl rounded-md border-2 border-crimson bg-card p-6 text-center sm:p-10">
        <p className="mx-auto grid size-20 place-items-center rounded-full border-[6px] border-crimson text-3xl font-black [font-stretch:75%]">18+</p>
        <h1 className="mt-5 text-4xl [overflow-wrap:anywhere]">{title}</h1>
        <p className="mt-3 text-lg text-muted-foreground">Whoever made this comic rated it Adults Only: it goes to dark places. There is nothing explicit in it, because the rules do not allow that anywhere.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Button variant="destructive" size="lg" onClick={confirm} disabled={pending}>
            {guest ? "Sign in to read it" : "I am 18 or older"}
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/rack">Back to the rack</Link>
          </Button>
        </div>
        {error && <p role="alert" className="mt-4 font-semibold text-destructive">{error}</p>}
      </div>
    </div>
  );
}

/** Above a list that leaves some comics out. */
export function HeldBack({ count }: { count: number }) {
  const { confirm, pending, guest } = useConfirm();
  if (count === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-card px-4 py-3 text-muted-foreground">
      {count === 1 ? "One more comic is" : `${count} more comics are`} for adults only.
      <Button variant="outline" size="sm" onClick={confirm} disabled={pending}>
        {guest ? "Sign in to see" : "I am 18 or older"}
      </Button>
    </p>
  );
}
