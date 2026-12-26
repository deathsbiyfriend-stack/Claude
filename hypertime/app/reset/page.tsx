import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth-frame";
import { ResetForm } from "@/components/account/reset-forms";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { tokenWorks } from "@/lib/account";

// The address holds a secret, so keep it out of search engines and out of the Referer header.
export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const { token } = await searchParams;
  const valid = typeof token === "string" && (await tokenWorks("RESET", token));
  return (
    <AuthFrame title={valid ? "Choose a new password" : "That link no longer works"}>
      {valid ? (
        <ResetForm token={token} />
      ) : (
        <div className="space-y-6">
          <p className="text-lg leading-relaxed">Reset links work once and then expire. Ask for a new one and use the latest.</p>
          <Button asChild size="lg">
            <Link href="/forgot">Get a new link</Link>
          </Button>
        </div>
      )}
    </AuthFrame>
  );
}
