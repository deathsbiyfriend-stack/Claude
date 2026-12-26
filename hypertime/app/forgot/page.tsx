import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth-frame";
import { ForgotForm } from "@/components/account/reset-forms";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { emailEnabled } from "@/lib/email";

export const metadata: Metadata = { title: "Forgot your password" };

export default async function ForgotPage() {
  return (
    <AuthFrame title="Forgot your password?">
      {emailEnabled() ? (
        <ForgotForm />
      ) : (
        <div className="space-y-6">
          <p className="text-lg leading-relaxed">Ask an admin of the forum for a reset link. They can make one from the admin page and send it to you. It works once, for 24 hours.</p>
          <Button asChild size="lg" variant="outline">
            <Link href="/login">Back to sign in</Link>
          </Button>
        </div>
      )}
    </AuthFrame>
  );
}
