"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { REFUNDS } from "@/lib/refunds";
import type { Bought } from "@/lib/purchases";
import { Coin } from "../coins";
import { FormError } from "../field";
import Link from "../link";
import { TimeAgo } from "../time-ago";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";

const FIRST = 8;
const n = (value: number) => value.toLocaleString("en-US");

/** Everything they bought, the newest first, with a way back for whatever can still go back. */
export function Spending({ list, spent, back, fullUsed }: { list: Bought[]; spent: number; back: number; fullUsed: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, FIRST);
  const fullLeft = Math.max(0, REFUNDS.fullTimes - fullUsed);
  if (list.length === 0)
    return (
      <p className="text-lg text-muted-foreground">
        Nothing bought yet. Whatever you buy in the{" "}
        <Link className="inline-link" href="/shop">
          shop
        </Link>{" "}
        is listed here, and most of it can be returned.
      </p>
    );
  return (
    <>
      <dl className="mb-4 flex flex-wrap items-end gap-x-10 gap-y-3">
        <Total label="Spent" value={spent} />
        {back > 0 && <Total label="Came back" value={back} />}
      </dl>
      <p className="mb-4 max-w-[62ch] text-muted-foreground">
        Changed your mind? You get everything back for {REFUNDS.fullDays} days, up to {REFUNDS.fullTimes} times in {REFUNDS.everyDays} days, and half after that. What you have used up cannot go back.{" "}
        {fullUsed > 0 && (fullLeft > 0 ? `You have ${fullLeft} full ${fullLeft === 1 ? "refund" : "refunds"} left right now.` : "You have no full refunds left right now.")}
      </p>
      <ul className="divide-y border-y">
        {shown.map((p) => (
          <li key={p.id} className="flex items-start justify-between gap-x-4 py-3 sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="leading-snug [overflow-wrap:anywhere]">
                <span className="font-bold">{p.name}</span>
                {p.for && (
                  <span className="text-muted-foreground">
                    {" "}
                    for{" "}
                    <Link href={`/characters/${p.for.id}`} className="hover:underline">
                      {p.for.name}
                    </Link>
                  </span>
                )}
                {p.detail && <span className="text-muted-foreground">, {p.detail}</span>}
              </p>
              <p className="text-sm text-muted-foreground">
                <TimeAgo date={p.at} />
                {p.standing && "no" in p.standing && <>. {p.standing.no}</>}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-x-6 gap-y-1.5 sm:flex-row sm:items-center">
              <p className="flex items-center gap-1.5 font-bold">
                <Coin className="size-4.5" />
                <span className="num">
                  <span className="sr-only">Cost </span>
                  {n(p.cost)}
                </span>
              </p>
              <div className="flex justify-end sm:w-32">
                {p.returned ? (
                  <span className="text-right text-sm font-semibold text-good">Returned, +{n(p.returned.coins)}</span>
                ) : p.standing && "back" in p.standing ? (
                  <Return bought={p} back={p.standing.back} less={p.standing.less} />
                ) : (
                  <span className="text-sm text-muted-foreground">Cannot go back</span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {list.length > FIRST && (
        <Button variant="outline" className="mt-4" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "Show fewer" : `Show all ${list.length}`}
        </Button>
      )}
    </>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-1.5 text-3xl leading-none font-extrabold">
        <Coin className="size-6" />
        <span className="num">{n(value)}</span>
      </dd>
    </div>
  );
}

function Return({ bought: p, back, less }: { bought: Bought; back: number; less: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { run, pending, error, setError } = useRequest();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Return ${p.name}${p.for ? ` for ${p.for.name}` : ""}`}>
          Return
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Return {p.name}?</DialogTitle>
        <DialogDescription>{p.loses}</DialogDescription>
        <p className="flex items-start gap-3 rounded-md bg-muted px-4 py-3">
          <Coin className="mt-0.5 size-5" />
          <span>
            You get <strong className="num">{n(back)}</strong> {back === p.cost ? "coins back, all of what you paid." : `of the ${n(p.cost)} coins back.`} {less}
          </span>
        </p>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={pending}
            onClick={() =>
              run(async () => {
                const done = await api<{ name: string; back: number; coins: number }>(`/api/purchases/${p.id}`, { json: { back } });
                toast.success(`${done.name} went back`, { description: `You got ${n(done.back)} coins and have ${n(done.coins)} now.` });
                setOpen(false);
                router.refresh();
              })
            }
          >
            {pending ? "One moment" : "Return it"}
          </Button>
          <DialogClose asChild>
            <Button variant="outline">Keep it</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
