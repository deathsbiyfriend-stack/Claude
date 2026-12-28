"use client";
import { SignalZero } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import Link from "@/components/link";
import { paint, PLAIN } from "@/lib/phone/skins";
import { cn } from "@/lib/utils";
import { Bar, Body, Empty, Face, Pill } from "./bits";
import { Chat } from "./chat/chat";
import { ChatNav, Chats, NewGroup, NewMessage } from "./chat/chats";
import { ChatInfo } from "./chat/info";
import { Home } from "./home";
import { Live } from "./live";
import { Photos } from "./photos";
import { Compose } from "./pulse/compose";
import { Profile } from "./pulse/profile";
import { Explore, Feed, Notes, PostScreen, PulseNav } from "./pulse/screens";
import { Settings } from "./settings";
import { BannerSpot, Device, LockScreen, StatusBar, Switcher, Wallpaper } from "./shell";
import "./phone.css";
import { PhoneProvider, usePhone, type Boot } from "./use-phone";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Which screen an address is, and what is along its bottom edge. */
function screenOf(path: string): { screen: ReactNode; nav?: ReactNode } {
  const [app, a, b, c] = path.split("/").slice(2).map(decodeURIComponent);
  if (!app) return { screen: <Home /> };
  if (app === "pulse" && !b) {
    const nav = <PulseNav />;
    if (!a) return { screen: <Feed />, nav };
    if (a === "explore") return { screen: <Explore />, nav };
    if (a === "compose") return { screen: <Compose /> };
    if (a === "notifications") return { screen: <Notes />, nav };
    return ID.test(a) ? { screen: <PostScreen id={a} /> } : { screen: <Profile handle={a.replace(/^@/, "").toLowerCase()} />, nav };
  }
  if (app === "messages" && !c) {
    if (!a) return { screen: <Chats />, nav: <ChatNav /> };
    if (a === "new" && !b) return { screen: <NewMessage /> };
    if (a === "new-group" && !b) return { screen: <NewGroup /> };
    if (ID.test(a) && !b) return { screen: <Chat id={a} /> };
    if (ID.test(a) && b === "info") return { screen: <ChatInfo id={a} /> };
  }
  if (app === "photos" && !a) return { screen: <Photos /> };
  if (app === "settings" && !a) return { screen: <Settings /> };
  return { screen: <Nowhere /> };
}
function Nowhere() {
  const { go } = usePhone();
  return (
    <>
      <Bar title="Nothing here" up="/phone" />
      <Body>
        <Empty title="This number is not in service">
          <Pill onClick={() => go("/phone", { replace: true })}>Home screen</Pill>
        </Empty>
      </Body>
    </>
  );
}

/** Remembered until the browser is closed, so that the lock screen comes once each visit. */
const wake = () => void (document.cookie = "phone-awake=1; path=/phone; samesite=lax");

export function Phone({ boot }: { boot: Boot }) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  return (
    <PhoneProvider boot={boot} box={box} fallback={(accounts, pickUp) => <Dark boot={boot} glass={setBox}>{accounts.length === 0 ? <NoSignal boot={boot} /> : <WhoseIsIt accounts={accounts} pickUp={pickUp} />}</Dark>}>
      <Inside glass={setBox} />
    </PhoneProvider>
  );
}

function Inside({ glass }: { glass: (el: HTMLElement | null) => void }) {
  const { me, skin, colors, online, path, dir, go, pickUp, boot } = usePhone();
  const [locked, setLocked] = useState(boot.locked);
  const { screen, nav } = screenOf(path);
  const home = path === "/phone";
  const lock = locked && home;
  const open = useCallback(
    (as?: { id: string }) => {
      wake();
      setLocked(false);
      if (as && as.id !== me.id) pickUp(as.id);
    },
    [me.id, pickUp],
  );
  return (
    <Device skin={skin} colors={colors} glass={glass} aside={<Holding />}>
      <StatusBar over={home} signal={online ? 3 : 1} battery={{ level: me.battery, fighting: me.fighting }}>
        {!lock && <Switcher />}
      </StatusBar>
      {/* What somebody typed and opened belongs to one character, so another one starts with a clean screen. */}
      <div key={`${me.id} ${path}`} className={cn("ph-screen", home && "ph-screen-home")} data-dir={dir} inert={lock}>
        {screen}
      </div>
      {nav}
      {!home && (
        <button type="button" className="ph-homebar" onClick={() => go("/phone")} aria-label="Home screen">
          <i />
        </button>
      )}
      {lock && <LockScreen onOpen={open} />}
      <BannerSpot />
      <Live />
    </Device>
  );
}

/** Beside the phone, on a screen wide enough for it. */
function Holding() {
  const { me } = usePhone();
  return (
    <div className="ph-holding">
      <p className="font-bold">{me.name}</p>
      <p className="opacity-75">@{me.handle}</p>
    </div>
  );
}

/** The phone before anybody has picked it up. */
function Dark({ boot, glass, children }: { boot: Boot; glass: (el: HTMLElement | null) => void; children: ReactNode }) {
  const colors = useMemo(() => paint(PLAIN, null, boot.dark), [boot.dark]);
  return (
    <Device skin={PLAIN} colors={colors} glass={glass}>
      <StatusBar over signal={0} />
      <Wallpaper me={null} skin={PLAIN} />
      <div className="ph-over relative z-10 flex min-h-0 flex-1 flex-col">{children}</div>
    </Device>
  );
}
function NoSignal({ boot }: { boot: Boot }) {
  return (
    <div className="grid flex-1 place-content-center justify-items-center gap-[1em] px-[2em] text-center">
      <SignalZero className="size-[3.5em]" />
      <h1 className="ph-head text-[1.6em] leading-tight text-balance">No signal. Create a character first.</h1>
      <p className="text-pretty">{boot.waiting ? `${boot.waiting} is with the moderators. The phone switches on by itself once they are approved.` : "Every character who is approved gets a phone of their own, with a handle, a profile and a number."}</p>
      <Link href="/characters/new" className="ph-pill" data-kind="solid">
        Create a character
      </Link>
    </div>
  );
}
function WhoseIsIt({ accounts, pickUp }: { accounts: Boot["accounts"]; pickUp: (id: string) => void }) {
  return (
    <div className="ph-scroll flex flex-1 flex-col justify-center gap-[1em] overflow-y-auto px-[1.2em] py-[3em]">
      <h1 className="ph-head text-center text-[1.7em] leading-tight">Whose phone?</h1>
      <ul className="grid gap-[0.5em]">
        {accounts.map((a) => (
          <li key={a.id}>
            <button type="button" className="ph-glassy flex w-full items-center gap-[0.8em] px-[0.9em] py-[0.7em] text-left" onClick={() => pickUp(a.id)}>
              <Face face={a} size={42} />
              <span className="min-w-0 leading-tight">
                <b className="block truncate">{a.name}</b>
                <span className="block truncate text-[0.88em]">@{a.handle}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
