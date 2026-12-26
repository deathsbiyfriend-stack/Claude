import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { ConfirmButton, SendAgain } from "@/components/account/confirm";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { tokenWorks } from "@/lib/account";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false }, referrer: "no-referrer" };

export default async function ConfirmPage({ searchParams }: PageProps<"/confirm">) {
  const { token } = await searchParams;
  const viewer = await getViewer();

  // A button and not an automatic check: some mail apps open every link to scan it, which would use it up.
  if (typeof token === "string" && (await tokenWorks("CONFIRM", token)))
    return (
      <AuthFrame title="Confirm your email">
        <ConfirmButton token={token} signedIn={viewer !== null} />
      </AuthFrame>
    );

  if (viewer?.needsConfirm)
    return (
      <AuthFrame title={token ? "That link no longer works" : "Check your inbox"}>
        <div className="space-y-6">
          <p className="text-lg leading-relaxed">
            {token ? "We can send a new one to" : "We sent a link to"} <strong className="[overflow-wrap:anywhere]">{viewer.email}</strong>.{token ? "" : " Open it to start posting. If it is not there in a few minutes, look in your spam folder."}
          </p>
          <SendAgain />
          <p className="text-muted-foreground">
            Wrong address?{" "}
            <Link className="inline-link" href="/settings#account">
              Change it in Settings
            </Link>
            . You can read everything in the meantime.
          </p>
        </div>
      </AuthFrame>
    );

  if (!viewer && !token) redirect("/login?next=/confirm");
  return (
    <AuthFrame title={viewer ? "You are all set" : "That link no longer works"}>
      <div className="space-y-6">
        <p className="text-lg leading-relaxed">{viewer ? "Your email needs no confirming." : "It may have worked already. Sign in to check, or to get a new one."}</p>
        <Button asChild size="lg">
          {viewer ? <Link href="/">Go to the front page</Link> : <Link href="/login?next=/confirm">Sign in</Link>}
        </Button>
      </div>
    </AuthFrame>
  );
}
