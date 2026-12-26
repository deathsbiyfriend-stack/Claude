import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";
import { emailEnabled } from "@/lib/email";
import { EmailForm, PasswordForm } from "./account-forms";
import { ProfileForm, SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/settings");
  const user = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { username: true, avatarUrl: true, bio: true, themeSongUrl: true } });
  return (
    <div className="page pb-16">
      <PageHeader title="Settings" />
      <div className="grid grid-cols-1 gap-x-20 gap-y-14 lg:grid-cols-2">
        <section>
          <h2 className="mb-6 text-3xl">How it looks and sounds</h2>
          <SettingsForm settings={viewer.settings} />
        </section>
        <section>
          <h2 className="mb-6 text-3xl">Your profile</h2>
          <div className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-md bg-card p-4">
            <p className="min-w-0 flex-1 basis-56">Your own colour, name effects, frames and animated scenes.</p>
            <Button asChild variant="gold">
              <Link href="/settings/profile">Customize the look</Link>
            </Button>
          </div>
          <ProfileForm user={user} />
        </section>
        <section id="account" className="scroll-mt-24 lg:col-span-2">
          <h2 className="mb-6 text-3xl">Your account</h2>
          <div className="grid grid-cols-1 gap-x-20 gap-y-12 lg:grid-cols-2">
            <EmailForm email={viewer.email} confirms={emailEnabled() && viewer.role === "USER"} />
            <PasswordForm email={viewer.email} />
          </div>
        </section>
      </div>
    </div>
  );
}
