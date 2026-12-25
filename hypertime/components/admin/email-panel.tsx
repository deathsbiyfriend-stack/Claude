"use client";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { FormError } from "../field";
import { Button } from "../ui/button";

export function EmailPanel({ from, to }: { from: string | null; to: string }) {
  const { run, pending, error } = useRequest();
  if (!from)
    return (
      <div className="max-w-2xl space-y-4 text-lg leading-relaxed">
        <p>The forum is not sending email. Everything else works, and new players can post straight away.</p>
        <p>
          To let people reset their own password, and to check that addresses are real, add <code className="rounded bg-card px-1.5 py-0.5 text-base">BREVO_API_KEY</code> and <code className="rounded bg-card px-1.5 py-0.5 text-base">EMAIL_FROM</code> to the site’s settings. The README has the steps.
        </p>
        <p>Until then, you can make a reset link for anyone from the Players tab.</p>
      </div>
    );
  return (
    <div className="max-w-2xl space-y-5">
      <p className="text-lg leading-relaxed">
        Email goes out from <strong className="[overflow-wrap:anywhere]">{from}</strong>. New players confirm their address before they can post, and anyone can reset their own password.
      </p>
      <Button
        disabled={pending}
        onClick={() =>
          run(async () => {
            await api("/api/admin/email-test", { method: "POST" });
            toast.success("Test sent", { description: `Look for it at ${to}, spam folder included.` });
          })
        }
      >
        {pending ? "Sending" : "Send me a test"}
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}
