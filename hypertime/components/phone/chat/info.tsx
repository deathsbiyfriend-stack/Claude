"use client";
import { BellOff, BellRing, Flag, ImagePlus, LogOut, PenLine, UserMinus, UsersRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ChatView, Face as FaceType, Member } from "@/lib/phone/view";
import { GROUP, LIMITS } from "@/lib/phone/words";
import { Bar, Body, Confirm, Faces, Pill, Report, Sheet, Trouble, useUpload, Waiting } from "../bits";
import { chatPath } from "../live";
import { Who } from "../pulse/post";
import { useData, usePhone } from "../use-phone";
import { titleOf } from "./chat";
import { ContactPicker } from "./people";

export type Tool = "add" | "rename" | "picture" | "leave" | "report";

/** Everything that can be done to a group, for the menu in the chat and for the page about the group. */
export function GroupTools({ chat, tool, onDone }: { chat: ChatView; tool: Tool | null; onDone: () => void }) {
  const { me, call, attempt, store, go } = usePhone();
  const path = chatPath(chat.id);
  const [chosen, setChosen] = useState<FaceType[]>([]);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(chat.name ?? "");
  const upload = useUpload();
  const picked = useRef<string | null>(null);
  const group = chat.kind === "GROUP";
  const room = GROUP.max - chat.members.length;
  const change = async (json: object) => {
    store.seed(path, await call<{ chat: ChatView }>(path, { method: "PATCH", json }));
    store.touch("messages/threads");
    store.touch(`${path}/messages`);
  };
  // Opens the file chooser straight away, once for each time it is asked for.
  const { open } = upload;
  useEffect(() => {
    if (tool !== "picture") return void (picked.current = null);
    if (picked.current) return;
    picked.current = "asked";
    open();
    onDone();
  }, [tool, open, onDone]);
  return (
    <>
      {upload.pick("Picture for the group", (r) => void attempt(() => change({ avatarImageId: r.image.id })))}
      <Sheet
        tall
        open={tool === "add"}
        onClose={() => (onDone(), setChosen([]))}
        title="Add people"
        about={group ? `Room for ${room} more. New people can read what was written before.` : <b className="text-foreground">This turns the chat into a group. Whoever you add can read everything the two of you have written here so far.</b>}
      >
        <ContactPicker
          mode="multi"
          exclude={chat.members.map((m) => m.id)}
          chosen={chosen}
          onChange={setChosen}
          most={room}
          label="Add"
          busy={busy}
          onDone={() => {
            setBusy(true);
            void attempt(async () => {
              const json = { participantHandles: chosen.map((c) => c.handle) };
              if (group) await call(`${path}/members`, { method: "POST", json });
              else await call(`${path}/upgrade`, { method: "PATCH", json });
              store.touch(path);
              store.touch(`${path}/messages`);
              store.touch("messages/threads");
              setChosen([]);
              onDone();
            }).finally(() => setBusy(false));
          }}
        />
      </Sheet>
      <Sheet open={tool === "rename"} onClose={onDone} title="Name of the group" about="Leave it empty to show who is in it instead.">
        <form
          className="grid gap-[0.8em] px-[1.1em]"
          onSubmit={(e) => {
            e.preventDefault();
            void attempt(() => change({ name })).then(onDone);
          }}
        >
          <input className="ph-field" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.group} aria-label="Name of the group" autoFocus />
          <Pill type="submit" solid>
            Save
          </Pill>
        </form>
      </Sheet>
      <Confirm
        open={tool === "leave"}
        onClose={onDone}
        title="Leave this group?"
        about={chat.owner === me.id && chat.members.length > 1 ? "You are the owner. Leaving will transfer ownership to whoever has been in it longest." : "You stop getting its messages and cannot read them any more. Somebody in it can add you again."}
        yes="Leave"
        bad
        act={async () => {
          await call(`${path}/members/${me.id}`, { method: "DELETE" });
          store.drop(path);
          store.drop(`${path}/messages`);
          store.touch("messages/threads");
          go("/phone/messages", { replace: true });
        }}
      />
      <Report open={tool === "report"} onClose={onDone} what="this group" note="The moderators get a copy of the last few messages, and who is in it. They cannot read the rest." send={(reason) => call(`${path}/report`, { method: "POST", json: { reason } })} />
    </>
  );
}

export function ChatInfo({ id }: { id: string }) {
  const { me, call, attempt, store } = usePhone();
  const { data, error, reload } = useData<{ chat: ChatView }>(chatPath(id), 0);
  const [tool, setTool] = useState<Tool | null>(null);
  const [out, setOut] = useState<Member | null>(null);
  const chat = data?.chat;
  if (!chat || chat.kind !== "GROUP")
    return (
      <>
        <Bar title="Group info" up={`/phone/messages/${id}`} />
        <Body>{error ? <Trouble text={error} again={() => void reload()} /> : chat ? <p className="p-[2em] text-center text-muted-foreground">This is a chat between two people.</p> : <Waiting />}</Body>
      </>
    );
  const own = chat.owner === me.id;
  const members = [...chat.members].sort((a, b) => Number(b.role === "OWNER") - Number(a.role === "OWNER"));
  return (
    <>
      <Bar title="Group info" up={`/phone/messages/${id}`} />
      <Body>
        <div className="grid justify-items-center gap-[0.7em] px-[1em] py-[1.3em] text-center">
          {own ? (
            <button type="button" className="relative rounded-full" onClick={() => setTool("picture")} aria-label="Change the picture of the group">
              <Faces faces={chat.members.filter((m) => m.id !== me.id)} picture={chat.picture} size={96} />
              <span className="ph-tool absolute right-0 bottom-0 rounded-full">
                <ImagePlus className="size-[1.1em]" />
              </span>
            </button>
          ) : (
            <Faces faces={chat.members.filter((m) => m.id !== me.id)} picture={chat.picture} size={96} />
          )}
          <h2 className="ph-head text-[1.4em] leading-tight">
            {own ? (
              <button type="button" onClick={() => setTool("rename")} aria-label={`${titleOf(chat, me.id)}. Rename the group.`}>
                {titleOf(chat, me.id)} <PenLine className="inline size-[0.7em] text-(--p-link)" />
              </button>
            ) : (
              titleOf(chat, me.id)
            )}
          </h2>
          <p className="text-muted-foreground">
            {chat.members.length} of {GROUP.max} people
          </p>
          <div className="flex flex-wrap justify-center gap-[0.5em]">
            <Pill solid onClick={() => setTool("add")} disabled={chat.members.length >= GROUP.max}>
              <UsersRound className="size-[1.1em]" /> Add members
            </Pill>
            <Pill onClick={() => void attempt(async () => (store.seed(chatPath(id), await call(chatPath(id), { method: "PATCH", json: { muted: !chat.muted } })), store.touch("messages/threads")))}>
              {chat.muted ? <BellRing className="size-[1.1em]" /> : <BellOff className="size-[1.1em]" />} {chat.muted ? "Unmute" : "Mute"}
            </Pill>
          </div>
        </div>
        <ul aria-label="Members" className="border-t">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-[0.6em] px-[1em] py-[0.55em]">
              <div className="min-w-0 flex-1">
                <Who face={m} />
              </div>
              {m.role === "OWNER" && <span className="ph-chip" data-on>Owner</span>}
              {m.id === me.id && m.role !== "OWNER" && <span className="ph-chip">You</span>}
              {own && m.id !== me.id && (
                <Pill quiet onClick={() => setOut(m)} aria-label={`Remove ${m.name}`}>
                  <UserMinus className="size-[1.1em]" /> Remove
                </Pill>
              )}
            </li>
          ))}
        </ul>
        <div className="grid border-t py-[0.5em]">
          <button type="button" className="ph-row text-left font-semibold text-destructive" onClick={() => setTool("leave")}>
            <LogOut className="size-[1.3em]" /> Leave group
          </button>
          <button type="button" className="ph-row text-left font-semibold text-destructive" onClick={() => setTool("report")}>
            <Flag className="size-[1.3em]" /> Report group
          </button>
        </div>
      </Body>
      <GroupTools chat={chat} tool={tool} onDone={() => setTool(null)} />
      <Confirm
        open={out !== null}
        onClose={() => setOut(null)}
        title={`Remove ${out?.name}?`}
        about="They stop getting messages from the group and cannot read it any more. They are told."
        yes="Remove"
        bad
        act={async () => {
          await call(`${chatPath(id)}/members/${out!.id}`, { method: "DELETE" });
          store.touch(chatPath(id));
        }}
      />
    </>
  );
}
