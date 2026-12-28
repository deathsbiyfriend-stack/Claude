"use client";
import { BellOff, MessageSquarePlus, MessagesSquare, Search, UsersRound } from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatLine, Face as FaceType, Picture } from "@/lib/phone/view";
import { GROUP, LIMITS } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Ago, Bar, Body, Empty, Faces, Pill, Trouble, useUpload, Waiting } from "../bits";
import { Count } from "../icons";
import { useData, usePhone } from "../use-phone";
import { ContactPicker } from "./people";

/** The three places Messages has. */
export function ChatNav() {
  const { path, go } = usePhone();
  return (
    <nav className="ph-nav" aria-label="Messages" data-words>
      {(
        [
          ["/phone/messages", "Chats", <MessagesSquare key="s" />],
          ["/phone/messages/new", "New message", <MessageSquarePlus key="m" />],
          ["/phone/messages/new-group", "New group", <UsersRound key="g" />],
        ] as const
      ).map(([to, label, icon]) => (
        <a key={to} href={to} aria-current={path === to ? "page" : undefined} onClick={(e) => (e.preventDefault(), go(to))}>
          {icon}
          <b>{label}</b>
        </a>
      ))}
    </nav>
  );
}

export function Chats() {
  const { go } = usePhone();
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAsked(q.trim()), 280);
    return () => clearTimeout(timer);
  }, [q]);
  const { data, error, reload } = useData<{ chats: ChatLine[] }>(asked ? `messages/threads?q=${encodeURIComponent(asked)}` : "messages/threads", 8000);
  return (
    <>
      <Bar title="Messages" big>
        <div className="px-[0.9em] pb-[0.7em]">
          <div className="ph-search">
            <Search className="size-[1.15em] shrink-0" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A name, or something somebody said" aria-label="Search your chats" maxLength={80} />
          </div>
        </div>
      </Bar>
      <Body>
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !data ? (
          <Waiting />
        ) : data.chats.length === 0 ? (
          asked ? (
            <Empty title={`Nothing for “${asked}”`}>Names, handles and what people wrote are all looked through.</Empty>
          ) : (
            <Empty title="No messages yet">
              Everybody who has a character in play has a phone.
              <Pill solid onClick={() => go("/phone/messages/new")}>
                Write to somebody
              </Pill>
            </Empty>
          )
        ) : (
          <ul>
            {data.chats.map((c) => (
              <li key={c.id}>
                <a href={`/phone/messages/${c.id}`} className="ph-row" onClick={(e) => (e.preventDefault(), go(`/phone/messages/${c.id}`))}>
                  <Faces faces={c.faces} picture={c.picture} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-[0.4em]">
                      <b className="truncate">{c.title}</b>
                      {c.kind === "GROUP" && <span className="ph-chip" aria-label={`Group of ${c.members}`}>GROUP</span>}
                      {c.muted && <BellOff className="size-[0.95em] shrink-0 text-muted-foreground" aria-label="Muted" />}
                      <Ago at={c.at} className="ml-auto shrink-0 text-[0.84em] text-muted-foreground" />
                    </span>
                    <span className="flex items-center gap-[0.5em]">
                      <span className={cn("min-w-0 flex-1 truncate text-[0.94em]", c.unread > 0 ? "font-semibold" : "text-muted-foreground")}>{c.last?.text ?? "Nobody has written yet"}</span>
                      {c.unread > 0 && (
                        <>
                          <Count n={c.unread} />
                          <span className="sr-only">{c.unread} unread</span>
                        </>
                      )}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Body>
    </>
  );
}

export function NewMessage() {
  const { call, attempt, go, me } = usePhone();
  const write = useCallback((handle: string) => attempt(() => call<{ id: string }>("messages/threads", { method: "POST", json: { handle } })).then((r) => r && go(`/phone/messages/${r.id}`, { replace: true })), [attempt, call, go]);
  // "Message" on a character's page comes here with who it is for.
  const to = useSearchParams().get("to");
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!to || opened.current === `${me.id} ${to}`) return;
    opened.current = `${me.id} ${to}`;
    void write(to);
  }, [to, me.id, write]);
  return (
    <>
      <Bar title="New message" up="/phone/messages" />
      <ContactPicker mode="single" onPick={(p) => void write(p.handle)} />
    </>
  );
}

export function NewGroup() {
  const { call, attempt, go, store } = usePhone();
  const [chosen, setChosen] = useState<FaceType[]>([]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [picture, setPicture] = useState<Picture | null>(null);
  const [busy, setBusy] = useState(false);
  const upload = useUpload();
  if (!naming)
    return (
      <>
        <Bar title="New group" sub={`You and ${GROUP.min - 1} to ${GROUP.max - 1} others`} up="/phone/messages" />
        <ContactPicker mode="multi" chosen={chosen} onChange={setChosen} least={GROUP.min - 1} most={GROUP.max - 1} label="Continue" onDone={() => setNaming(true)} />
      </>
    );
  return (
    <>
      <Bar title="New group" sub={`${chosen.length + 1} people`} up="/phone/messages" />
      <Body>
        <form
          className="grid justify-items-center gap-[1.1em] px-[1.2em] py-[1.4em]"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            void attempt(() => call<{ id: string }>("messages/groups", { method: "POST", json: { participantHandles: chosen.map((c) => c.handle), name, avatarImageId: picture?.id } })).then((r) => {
              setBusy(false);
              if (!r) return;
              store.touch("messages/threads");
              go(`/phone/messages/${r.id}`, { replace: true });
            });
          }}
        >
          <button type="button" onClick={upload.open} className="rounded-full" aria-label={picture ? "Change the group's picture" : "Add a picture for the group"}>
            {picture ? <Image src={picture.src} alt="" width={200} height={200} className="size-[6.5em] rounded-full object-cover" /> : <Faces faces={chosen} size={100} />}
          </button>
          {upload.pick("Picture for the group", (r) => setPicture(r.image))}
          <Pill onClick={upload.open} disabled={upload.busy}>
            {upload.busy ? "Uploading" : picture ? "Another picture" : "Add a picture"}
          </Pill>
          <label className="grid w-full gap-[0.35em] font-semibold">
            Name
            <input className="ph-field font-normal" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.group} placeholder={chosen.map((c) => c.name).join(", ")} />
          </label>
          <p className="text-[0.92em] text-muted-foreground">The name and the picture are both optional. You run the group, and everybody in it can add people.</p>
          <div className="flex w-full gap-[0.6em]">
            <Pill className="flex-1" onClick={() => setNaming(false)}>
              Back
            </Pill>
            <Pill type="submit" solid className="flex-1" disabled={busy || upload.busy}>
              Create
            </Pill>
          </div>
        </form>
      </Body>
    </>
  );
}
