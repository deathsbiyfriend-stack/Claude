import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/literata/index.css";
import "@fontsource-variable/literata/wght-italic.css";
import "./fonts.css";
import "./globals.css";
import "./cards.css";
import "./posts.css";
import "./nemesis.css";
import "./skirmish.css";
import "./scale.css";
import "./threads.css";
import "./comics.css";
import "./atlas.css";
import { MotionProvider } from "@/components/providers/motion-provider";
import { MusicProvider } from "@/components/providers/music-provider";
import { SocketProvider } from "@/components/providers/socket-provider";
import { RanksProvider } from "@/components/ranks-context";
import { Chrome } from "@/components/shell/chrome";
import { ProgressBar } from "@/components/shell/progress";
import { SiteFooter } from "@/components/shell/site-footer";
import { SiteHeader } from "@/components/shell/site-header";
import { Toaster } from "@/components/toaster";
import { ConfirmBanner } from "@/components/account/confirm";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ViewerProvider } from "@/components/viewer-context";
import { splitOf } from "@/lib/boosters/purse";
import { getRanks } from "@/lib/economy";
import { SITE } from "@/lib/site";
import { siteUrl } from "@/lib/site-url";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  openGraph: { siteName: SITE.name, title: SITE.name, description: SITE.description, images: ["/art/assembled.webp"] },
};
export const viewport: Viewport = { themeColor: [{ color: "#070d28" }] };

async function currentTheme(setting?: "dark" | "light") {
  return setting ?? ((await cookies()).get("theme")?.value === "light" ? "light" : "dark");
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [viewer, ranks] = await Promise.all([getViewer(), getRanks()]);
  const dark = (await currentTheme(viewer?.settings.theme)) === "dark";
  const client = viewer && { id: viewer.id, username: viewer.username, role: viewer.role, coins: viewer.coins, split: await splitOf(viewer), avatarUrl: viewer.avatarUrl, settings: viewer.settings };

  return (
    <html lang="en" className={dark ? "dark" : undefined} data-motion={viewer?.settings.animationLevel ?? "full"} data-plain-posts={viewer?.settings.plainPosts || undefined}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <ProgressBar />
        <ViewerProvider value={client}>
          <RanksProvider value={ranks}>
            <MotionProvider>
              <TooltipProvider>
                <SocketProvider>
                  <MusicProvider dark={dark}>
                    <Chrome>
                      <SiteHeader />
                      {viewer?.needsConfirm && <ConfirmBanner />}
                    </Chrome>
                    <main id="main" className="flex-1">
                      {children}
                    </main>
                    <Chrome foot>
                      <SiteFooter />
                    </Chrome>
                  </MusicProvider>
                </SocketProvider>
              </TooltipProvider>
            </MotionProvider>
          </RanksProvider>
        </ViewerProvider>
        <Toaster dark={dark} />
      </body>
    </html>
  );
}
