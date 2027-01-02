import Link from "@/components/link";
import { db } from "@/lib/db";
import { pendingCounts } from "@/lib/moderation";
import { unreadForUser } from "@/lib/phone/accounts";
import { isMod } from "@/lib/roles";
import { SITE } from "@/lib/site";
import { getViewer } from "@/lib/viewer";
import { Bullet, Wordmark } from "../brand";
import { Button } from "../ui/button";
import { CoinBalance, MobileNav, MusicButton, UserMenu } from "./header-tools";
import { NavLinks } from "./nav-links";
import { NotificationsMenu } from "./notifications-menu";
import { PhoneButton } from "./phone-button";

export async function SiteHeader() {
  const viewer = await getViewer();
  const [unread, onPhone, pending] = await Promise.all([
    viewer ? db.notification.count({ where: { userId: viewer.id, readAt: null } }) : 0,
    viewer ? unreadForUser(viewer.id) : 0,
    isMod(viewer) ? pendingCounts().then((c) => c.total) : 0,
  ]);

  return (
    <header className="sticky top-0 z-30 border-b bg-well">
      <div className="page flex h-16 items-center">
        <MobileNav />
        <Link href="/" className="mr-3 flex items-center gap-2.5 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60 lg:mr-6" aria-label={`${SITE.name} home`}>
          <Bullet size={34} />
          <Wordmark className="h-4.5 sm:h-5" />
        </Link>
        <NavLinks />
        <div className="ml-auto flex items-center">
          <CoinBalance />
          <span className="hidden sm:contents">
            <MusicButton />
          </span>
          {viewer ? (
            <>
              <PhoneButton initialUnread={onPhone} />
              <NotificationsMenu initialUnread={unread} />
              <UserMenu pending={pending} />
            </>
          ) : (
            <>
              <Button asChild variant="ghost" className="max-sm:px-3">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild className="ml-1 max-sm:hidden">
                <Link href="/register">
                  <span className="lg:max-xl:hidden">Create an account</span>
                  <span className="hidden lg:max-xl:inline">Sign up</span>
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
