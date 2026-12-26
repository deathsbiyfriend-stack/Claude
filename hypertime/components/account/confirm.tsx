"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import { FormError } from "../field";
import { Button } from "../ui/button";

export function ConfirmButton({ token, signedIn }: { token: string; signedIn: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  return (
    <div className="space-y-6">
      <p className="text-lg leading-relaxed">One press and you can start posting.</p>
      <FormError>{error}</FormError>
      <Button
        size="lg"
        variant="gold"
        disabled={pending}
        onClick={() =>
          run(async () => {
            await api("/api/account/confirm", { json: { token } });
            toast.success("Email confirmed");
            router.replace(signedIn ? "/characters/new" : "/login?next=/characters/new");
            router.refresh();
          })
        }
      >
        {pending ? "Confirming" : "Confirm my email"}
      </Button>
    </div>
  );
}

export function SendAgain() {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [sent, setSent] = useState(false);
  return (
    <div className="space-y-4">
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          disabled={pending || sent}
          onClick={() =>
            run(async () => {
              await api("/api/account/confirm/send", { method: "POST" });
              setSent(true);
            })
          }
        >
          {pending ? "Sending" : sent ? "Sent again" : "Send it again"}
        </Button>
        <Button size="lg" variant="outline" onClick={() => router.refresh()}>
          I have confirmed it
        </Button>
      </div>
    </div>
  );
}

/** Sits under the header until the email is confirmed. The confirm page says the same thing itself. */
export function ConfirmBanner() {
  if (usePathname() === "/confirm") return null;
  return (
    <div className="bg-gold text-[#0b1437]">
      <p className="page py-2.5 font-semibold">
        Confirm your email to start posting.{" "}
        <Link href="/confirm" className="font-extrabold underline underline-offset-4">
          Get the link
        </Link>
      </p>
    </div>
  );
}
