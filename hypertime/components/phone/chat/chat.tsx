"use client";
import { ArrowDown, Ban, BellOff, BellRing, Copy, EllipsisVertical, Flag, Info, LogOut, PenLine, SendHorizontal, Trash2, UserRound, UsersRound, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSocketEvent } from "@/components/providers/socket-provider";
import type { ChatView, Face as FaceType, MessageView, Picture, StatusReel } from "@/lib/phone/view";
import { groupName, LIMITS, REACTIONS, typingLine } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Bar, Body, Choices, Confirm, dayOf, Face, Faces, Grow, hour, Lightbox, More, PictureButton, Pill, Report, Said, Sheet, Tick, Trouble, useHold, useUpload, Waiting } from "../bits";
import { chatPath, put, sending, type Messages } from "../live";
import { useData, useNow, usePhone } from "../use-phone";
import { StoryCard, Viewer } from "../pulse/status";
import { GroupTools, type Tool } from "./info";

type Pending = { key: string; text: string; image: Picture | null; failed: boolean };
/** What somebody had typed in each chat, for when they look something up halfway. */
const drafts = new Map<string, string>();

export const titleOf = (chat: ChatView, meId: string) => (chat.kind === "GROUP" ? groupName(chat.name, chat.members.filter((m) => m.id !== meId).map((m) => m.name)) : (other(chat, meId)?.name ?? "Nobody"));
export const other = (chat: ChatView, meId: string): FaceType | undefined => chat.members.find((m) => m.id !== meId) ?? chat.gone[0];

export function Chat({ id }: { id: string }) {
  const { me, store, call, attempt, go, recount, tell } = usePhone();
  const chat = useData<{ chat: ChatView }>(chatPath(id), 0);
  const list = useData<Messages>(`${chatPath(id)}/messages`, 0);
  const [menu, setMenu] = useState(false);
  const [tool, setTool] = useState<Tool | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [text, setText] = useState(() => drafts.get(`${me.id} ${id}`) ?? "");
  const [image, setImage] = useState<Picture | null>(null);
  const [editing, setEditing] = useState<MessageView | null>(null);
  const [at, setAt] = useState<MessageView | null>(null);
  const [typing, setTyping] = useState<{ id: string; name: string; until: number }[]>([]);
  const [up, setUp] = useState(false);
  const [readers, setReaders] = useState(false);
  const upload = useUpload();
  const field = useRef<HTMLTextAreaElement | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const said = useRef(0);
  const now = useNow();
  const c = chat.data?.chat;
  const messages = list.data?.messages;
  const last = messages?.at(-1);

  // Reading is looking at the newest message, with the page in front of you.
  const read = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    void call(`${chatPath(id)}/read`, { method: "POST" }).then(() => (recount(), store.touch("messages/threads")), () => undefined);
  }, [call, id, recount, store]);
  const newest = last && last.senderId !== me.id ? last.id : undefined;
  const loaded = messages !== undefined;
  useEffect(() => {
    if (!loaded) return;
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [loaded, newest, read]);

  useSocketEvent("phone", (e) => {
    if (!e.for.includes(me.id) || e.type === "note" || e.threadId !== id) return;
    if (e.type === "dm:typing") setTyping((all) => [...all.filter((t) => t.id !== e.from.id), { id: e.from.id, name: e.from.name, until: Date.now() + 5000 }]);
    if (e.type === "dm:message") setTyping((all) => all.filter((t) => t.id !== e.message.senderId));
  });
  useEffect(() => {
    if (typing.length === 0) return;
    const timer = setTimeout(() => setTyping((all) => all.filter((t) => t.until > Date.now())), Math.max(50, Math.min(...typing.map((t) => t.until)) - Date.now()));
    return () => clearTimeout(timer);
  }, [typing]);

  const people = useMemo(() => new Map([...(c?.gone ?? []), ...(c?.members ?? [])].map((p) => [p.id, p as FaceType])), [c]);
  const down = () => requestAnimationFrame(() => scroller.current?.scrollTo({ top: 0 }));

  const deliver = (p: Pending) => {
    setPending((all) => [...all.filter((x) => x.key !== p.key), { ...p, failed: false }]);
    sending.add(id);
    void attempt(() => call<{ message: MessageView }>(`${chatPath(id)}/messages`, { method: "POST", json: { content: p.text, image: p.image && { id: p.image.id } } })).then((r) => {
      sending.delete(id);
      if (r) put(store, r.message);
      setPending((all) => (r ? all.filter((x) => x.key !== p.key) : all.map((x) => (x.key === p.key ? { ...x, failed: true } : x))));
      store.touch("messages/threads");
      store.touch("home");
    });
  };
  const clear = () => {
    setText("");
    drafts.delete(`${me.id} ${id}`);
    setImage(null);
    said.current = 0;
  };
  const send = () => {
    if (editing) {
      const words = text.trim();
      const before = editing;
      setEditing(null);
      clear();
      void attempt(() => call<{ message: MessageView }>(`messages/messages/${before.id}`, { method: "PATCH", json: { content: words } })).then((r) => r && put(store, r.message));
      return;
    }
    if (!text.trim() && !image) return;
    deliver({ key: `${Date.now()}`, text: text.trim(), image, failed: false });
    clear();
    down();
  };
  const write = (value: string) => {
    setText(value);
    if (editing) return;
    drafts.set(`${me.id} ${id}`, value);
    // The others see it for five seconds, so it is said again a little before that.
    if (value && Date.now() - said.current > 3500) {
      said.current = Date.now();
      void call(`${chatPath(id)}/typing`, { method: "POST" }).catch(() => undefined);
    }
  };
  const react = (m: MessageView, emoji: string) => {
    const mine = m.reactions.find((r) => r.by.includes(me.id))?.emoji;
    void attempt(() => call<{ message: MessageView }>(`messages/messages/${m.id}/react`, { method: "POST", json: { emoji: mine === emoji ? null : emoji } })).then((r) => r && put(store, r.message));
  };

  if (!c)
    return (
      <>
        <Bar title="Messages" up="/phone/messages" />
        <Body>{chat.error ? <Trouble text={chat.error} again={() => void chat.reload()} /> : <Waiting rows={6} />}</Body>
      </>
    );
  const group = c.kind === "GROUP";
  const them = other(c, me.id);
  const others = c.members.filter((m) => m.id !== me.id);
  const lastMine = messages?.findLast((m) => m.senderId === me.id && !m.system && !m.deleted);
  const readBy = lastMine ? others.filter((m) => m.readAt && m.readAt >= lastMine.at) : [];
  const receipt = !lastMine ? null : readBy.length === 0 ? "Sent" : !group ? "Read" : readBy.length === others.length ? "Read by all" : `Read by ${readBy.length}`;
  const typers = typingLine(typing.map((t) => t.name));
  const head = (
    <span className="flex min-w-0 items-center gap-[0.65em] text-left">
      {group ? <Faces faces={others} picture={c.picture} size={38} /> : them && <Face face={them} size={38} />}
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[1.06em] font-bold">
          {titleOf(c, me.id)} {!group && them?.verified && <Tick />}
        </span>
        <span className="block truncate text-[0.82em] text-muted-foreground">{typers ? `${typers}…` : group ? `${c.members.length} people` : `@${them?.handle}`}</span>
      </span>
    </span>
  );
  const about = group ? `/phone/messages/${id}/info` : `/phone/pulse/${them?.handle}`;
  const mute = () =>
    void attempt(async () => {
      const r = await call<{ chat: ChatView }>(chatPath(id), { method: "PATCH", json: { muted: !c.muted } });
      store.seed(chatPath(id), r);
      store.touch("messages/threads");
      tell({ title: r.chat.muted ? "Muted" : "Not muted any more", text: r.chat.muted ? "Messages still arrive here, without a sound or a number. A message with your @handle gets through." : "You hear about new messages again." });
    });

  let before: MessageView | undefined;
  return (
    <>
      <Bar
        up="/phone/messages"
        left={
          <a href={about} className="min-w-0 flex-1 rounded-md py-[0.3em]" aria-label={group ? `About the group ${titleOf(c, me.id)}` : `${them?.name}'s profile`} onClick={(e) => (e.preventDefault(), go(about))}>
            {head}
          </a>
        }
        right={
          <button type="button" className="ph-tap" onClick={() => setMenu(true)} aria-label="What you can do in this chat">
            <EllipsisVertical className="size-[1.3em]" />
          </button>
        }
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={scroller} className="ph-scroll ph-chat" role="log" aria-label="Messages" onScroll={(e) => setUp(e.currentTarget.scrollTop < -160)}>
          <div className="px-[0.75em] pt-[0.8em] pb-[0.5em]">
            <More on={list.data?.more ?? false} load={() => store.more(`${chatPath(id)}/messages`, "messages")} />
            {list.error ? <Trouble text={list.error} again={() => void list.reload()} /> : !messages && <Waiting rows={4} />}
            {messages?.length === 0 && pending.length === 0 && (
              <div className="grid justify-items-center gap-[0.7em] py-[3em] text-center text-muted-foreground">
                {them && <Face face={them} size={72} />}
                <p className="text-balance">{them?.desk ? `This is ${them.name}. They read everything, and sometimes print it.` : `This is the start of ${me.name} and ${them?.name}. Only the two of you can read it.`}</p>
              </div>
            )}
            {messages?.map((m) => {
              const day = !before || dayOf(before.at, now) !== dayOf(m.at, now);
              const near = !day && before && !before.system && before.senderId === m.senderId && new Date(m.at).getTime() - new Date(before.at).getTime() < 5 * 60_000;
              before = m;
              const sender = people.get(m.senderId);
              return (
                <div key={m.id}>
                  {day && now > 0 && <p className="ph-day">{dayOf(m.at, now)}</p>}
                  {m.system ? (
                    <p className="ph-system">{m.text}</p>
                  ) : (
                    <Bubble message={m} mine={m.senderId === me.id} near={Boolean(near)} sender={group ? sender : undefined} group={group} onMenu={() => setAt(m)} onReact={(e) => react(m, e)} faces={people} />
                  )}
                  {m.id === lastMine?.id && pending.length === 0 && (
                    <p className="ph-receipt">
                      {group && readBy.length > 0 ? (
                        <button type="button" onClick={() => setReaders(true)}>
                          {receipt}
                        </button>
                      ) : (
                        receipt
                      )}
                    </p>
                  )}
                </div>
              );
            })}
            {pending.map((p) => (
              <div key={p.key} className="ph-line" data-mine>
                <div className="ph-stack">
                  <div className="ph-bubble" data-sending={!p.failed || undefined}>
                    {p.image && <Image src={p.image.src} alt="" width={p.image.width} height={p.image.height} className="mb-[0.3em] max-h-[15em] w-auto rounded-md" />}
                    {p.text && <Said text={p.text} />}
                  </div>
                  {p.failed ? (
                    <p className="ph-receipt flex justify-end gap-[0.8em] !text-destructive">
                      Not sent
                      <button type="button" className="underline" onClick={() => deliver(p)}>
                        Try again
                      </button>
                      <button type="button" className="underline" onClick={() => setPending((all) => all.filter((x) => x.key !== p.key))}>
                        Remove
                      </button>
                    </p>
                  ) : (
                    <p className="ph-receipt">Sending</p>
                  )}
                </div>
              </div>
            ))}
            <p className="ph-typing" role="status">
              {typers && (
                <>
                  <span className="ph-dots" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  {typers}
                </>
              )}
            </p>
          </div>
        </div>
        {up && (
          <button type="button" className="ph-tap ph-down" onClick={() => scroller.current?.scrollTo({ top: 0, behavior: "smooth" })} aria-label="To the newest message">
            <ArrowDown className="size-[1.3em]" />
          </button>
        )}
      </div>

      {c.silent ? (
        <p className="ph-compose text-center text-[0.94em] text-muted-foreground">{c.silent}</p>
      ) : (
        <form
          className="ph-compose"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {editing && (
            <p className="mb-[0.5em] flex items-center gap-[0.5em] text-[0.92em]">
              <PenLine className="size-[1.1em] text-(--p-link)" />
              <b>Editing</b>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{editing.text}</span>
              <Pill quiet onClick={() => (setEditing(null), clear())}>
                Cancel
              </Pill>
            </p>
          )}
          {image && (
            <div className="mb-[0.5em] flex items-center gap-[0.4em]">
              <Image src={image.src} alt="" width={image.width} height={image.height} className="h-[4em] w-auto rounded-sm" />
              <button type="button" className="ph-tap" onClick={() => setImage(null)} aria-label="Take the picture off">
                <X className="size-[1.2em]" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-[0.35em]">
            {!editing && (
              <>
                {upload.pick("Picture for your message", (r) => setImage(r.image))}
                <PictureButton onClick={upload.open} busy={upload.busy} />
              </>
            )}
            <Grow
              id="ph-message"
              className="flex-1"
              value={text}
              max={6}
              maxLength={LIMITS.message}
              aria-label="Write a message"
              placeholder="Message"
              onFocus={(e) => void (field.current = e.currentTarget)}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && editing) {
                  setEditing(null);
                  clear();
                }
                // On a touch screen the return key makes a new line, because the button is right there.
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || matchMedia("(pointer: coarse)").matches) return;
                e.preventDefault();
                send();
              }}
            />
            {editing ? (
              <Pill type="submit" solid disabled={!text.trim() && !editing.image}>
                Save
              </Pill>
            ) : (
              <button type="submit" className="ph-send" disabled={upload.busy || (!text.trim() && !image)} aria-label="Send">
                <SendHorizontal className="size-[1.25em]" />
              </button>
            )}
          </div>
        </form>
      )}

      <Sheet open={menu} onClose={() => setMenu(false)} title={titleOf(c, me.id)}>
        <Choices
          onDone={() => setMenu(false)}
          choices={[
            { label: "Group info", icon: <Info />, hide: !group, do: () => go(about) },
            { label: "Open their profile", icon: <UserRound />, hide: group, do: () => go(about) },
            { label: "Add people", note: group ? undefined : "This turns it into a group", icon: <UsersRound />, hide: !group && (Boolean(them?.desk || me.desk) || c.silent !== null), do: () => setTool("add") },
            { label: "Rename", icon: <PenLine />, hide: !group || c.owner !== me.id, do: () => setTool("rename") },
            { label: "Change the picture", icon: <Copy />, hide: !group || c.owner !== me.id, do: () => setTool("picture") },
            { label: c.muted ? "Unmute" : "Mute", note: c.muted ? undefined : "No sound and no number for this chat", icon: c.muted ? <BellRing /> : <BellOff />, do: mute },
            { label: `Block ${them?.name}`, note: "On their profile", icon: <Ban />, bad: true, hide: group || them?.desk || !them?.live, do: () => go(about) },
            { label: "Leave the group", icon: <LogOut />, bad: true, hide: !group, do: () => setTool("leave") },
            { label: "Report the group", icon: <Flag />, bad: true, hide: !group, do: () => setTool("report") },
          ]}
        />
      </Sheet>
      <GroupTools chat={c} tool={tool} onDone={() => setTool(null)} />
      <MessageMenu
        message={at}
        onClose={() => setAt(null)}
        onReact={react}
        onEdit={(m) => {
          setEditing(m);
          setText(m.text);
          setImage(null);
          requestAnimationFrame(() => document.getElementById("ph-message")?.focus());
        }}
      />
      <Sheet open={readers} onClose={() => setReaders(false)} title="Read by">
        <ul>
          {others.map((m) => {
            const has = readBy.some((r) => r.id === m.id);
            return (
              <li key={m.id} className={cn("ph-row", !has && "opacity-60")}>
                <Face face={m} size={36} />
                <span className="min-w-0 flex-1 truncate font-bold">{m.name}</span>
                <span className="text-[0.88em] text-muted-foreground">{has ? hour(m.readAt!) : "Not yet"}</span>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </>
  );
}

function Bubble({ message: m, mine, near, sender, group, onMenu, onReact, faces }: { message: MessageView; mine: boolean; near: boolean; sender?: FaceType; group: boolean; onMenu: () => void; onReact: (emoji: string) => void; faces: Map<string, FaceType> }) {
  const { me, go, call, attempt } = usePhone();
  const [open, setOpen] = useState<number | null>(null);
  const [history, setHistory] = useState(false);
  const hold = useHold(onMenu);
  const [watch, setWatch] = useState<StatusReel[] | null>(null);
  const story = m.story?.now;
  // A story is only ever answered between two people: whoever did not write the message is the one it belongs to.
  const look = () => {
    const owner = mine ? [...faces.values()].find((f) => f.id !== me.id)?.handle : me.handle;
    if (owner) void attempt(() => call<{ reels: StatusReel[] }>(`pulse/accounts/${owner}/statuses`)).then((r) => r && r.reels.length > 0 && setWatch(r.reels));
  };
  const alone = !m.image && /^\p{Extended_Pictographic}(?:\u200d\p{Extended_Pictographic}|\ufe0f|\p{Emoji_Modifier})*$/u.test(m.text);
  return (
    <div className="ph-line" data-mine={mine || undefined} data-near={near || undefined}>
      {group && !mine && (near || !sender ? <span className="w-[2em] shrink-0" /> : <Face face={sender} size={30} className="mt-[1.35em]" />)}
      <div className="ph-stack">
        {group && !mine && !near && sender && (
          <a href={`/phone/pulse/${sender.handle}`} className="ph-from" onClick={(e) => (e.preventDefault(), sender.live && go(`/phone/pulse/${sender.handle}`))}>
            @{sender.handle}
          </a>
        )}
        {m.story && (
          <div className="ph-about">
            <span>{story ? (mine ? "You replied to their story" : "Replied to your story") : mine ? "You replied to a story that is over" : "Replied to a story of yours that is over"}</span>
            {story && (
              <button type="button" onClick={look} aria-label={`Open the story${story.text ? `: ${story.text.slice(0, 60)}` : ""}`}>
                <StoryCard story={story} />
              </button>
            )}
          </div>
        )}
        <div className="flex items-center gap-[0.2em]" data-row>
          {m.deleted ? (
            <p className="ph-bubble" data-gone>
              This message was deleted.
            </p>
          ) : (
            <>
              <div className="ph-bubble" data-alone={alone || undefined} data-image={m.image ? "" : undefined} {...hold}>
                {m.image && (
                  <button type="button" className="block" onClick={() => setOpen(0)} aria-label="Open the picture">
                    <Image src={m.image.src} alt={m.image.alt} width={m.image.width} height={m.image.height} sizes="260px" className="max-h-[17em] w-auto rounded-md" draggable={false} />
                  </button>
                )}
                {m.text && <Said text={m.text} />}
              </div>
              <button type="button" className="ph-tap ph-dotted" onClick={onMenu} aria-label="What you can do with this message">
                <EllipsisVertical className="size-[1.1em]" />
              </button>
            </>
          )}
        </div>
        {m.reactions.length > 0 && (
          <ul className="ph-reacts">
            {m.reactions.map((r) => (
              <li key={r.emoji}>
                <button type="button" onClick={() => onReact(r.emoji)} data-on={r.by.includes(me.id) || undefined} title={r.by.map((x) => (x === me.id ? "You" : (faces.get(x)?.name ?? "Somebody"))).join(", ")} aria-label={`${r.emoji} from ${r.by.length}`}>
                  {r.emoji} {r.by.length > 1 && <span className="num">{r.by.length}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {(!near || m.edits > 0) && (
          <p className="ph-when">
            <time dateTime={m.at} suppressHydrationWarning>
              {hour(m.at)}
            </time>
            {m.edits > 0 &&
              (mine ? (
                <button type="button" onClick={() => setHistory(true)} aria-label="Edited. See what it said before.">
                  (edited)
                </button>
              ) : (
                <span>(edited)</span>
              ))}
          </p>
        )}
      </div>
      {m.image && <Lightbox pictures={[m.image]} at={open} onClose={() => setOpen(null)} onMove={setOpen} />}
      {watch && <Viewer reels={watch} at={0} first={story?.id} onClose={() => setWatch(null)} />}
      <History id={history ? m.id : null} onClose={() => setHistory(false)} />
    </div>
  );
}

type Versions = { now: { text: string; at: string }; before: { text: string; until: string }[] };
function History({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, error } = useData<Versions>(id && `messages/messages/${id}/edits`, 0);
  const when = (at: string) => new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  return (
    <Sheet open={id !== null} onClose={onClose} title="What it said before" about="Only you can open this list. A moderator can too, once somebody has reported the message.">
      {error ? (
        <p className="px-[1.1em]">{error}</p>
      ) : !data ? (
        <Waiting rows={2} />
      ) : (
        <ol className="grid gap-[0.7em] px-[1.1em]">
          {[{ text: data.now.text, when: `Now, since ${when(data.now.at)}` }, ...data.before.map((b) => ({ text: b.text, when: `Until ${when(b.until)}` }))].map((v, i) => (
            <li key={i} className={cn("rounded-md border px-[0.8em] py-[0.6em]", i > 0 && "text-muted-foreground")}>
              <p className="ph-said">{v.text || "Only the picture"}</p>
              <p className="mt-[0.2em] text-[0.84em] text-muted-foreground">{v.when}</p>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}

function MessageMenu({ message, onClose, onReact, onEdit }: { message: MessageView | null; onClose: () => void; onReact: (m: MessageView, emoji: string) => void; onEdit: (m: MessageView) => void }) {
  const { me, call, store, tell } = usePhone();
  const [remove, setRemove] = useState<MessageView | null>(null);
  const [report, setReport] = useState<MessageView | null>(null);
  const mine = message?.senderId === me.id;
  const chosen = message?.reactions.find((r) => r.by.includes(me.id))?.emoji;
  return (
    <>
      <Sheet open={message !== null} onClose={onClose} title={mine ? "Your message" : "Message"}>
        {message && (
          <>
            <div className="flex justify-between px-[1em] pb-[0.7em]" role="group" aria-label="React">
              {REACTIONS.map((e) => (
                <button key={e} type="button" className="ph-emoji" aria-pressed={chosen === e} data-on={chosen === e || undefined} onClick={() => (onClose(), onReact(message, e))}>
                  {e}
                </button>
              ))}
            </div>
            <Choices
              onDone={onClose}
              choices={[
                { label: "Edit", icon: <PenLine />, hide: !mine, do: () => onEdit(message) },
                { label: "Copy", icon: <Copy />, hide: !message.text, do: () => void navigator.clipboard?.writeText(message.text).then(() => tell({ title: "Copied", text: "It is ready to paste." }), () => undefined) },
                { label: "Delete", icon: <Trash2 />, bad: true, hide: !mine, do: () => setRemove(message) },
                { label: "Report", icon: <Flag />, bad: true, hide: mine, do: () => setReport(message) },
              ]}
            />
          </>
        )}
      </Sheet>
      <Confirm open={remove !== null} onClose={() => setRemove(null)} title="Delete this message?" about="Everybody in the chat sees that something was deleted here, and nobody can read it any more." yes="Delete it" bad act={async () => put(store, (await call<{ message: MessageView }>(`messages/messages/${remove!.id}`, { method: "DELETE" })).message)} />
      <Report open={report !== null} onClose={() => setReport(null)} what="this message" note="The moderators get a copy of this message and the few around it. They cannot read the rest of your chat, and whoever wrote it is not told that it was you." send={(reason) => call(`messages/messages/${report!.id}/report`, { method: "POST", json: { reason } })} />
    </>
  );
}
