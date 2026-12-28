import { readBody, uuidOr404 } from "@/lib/api";
import { muteChat, readChat } from "@/lib/phone/chats";
import { changeGroup, groupPatch } from "@/lib/phone/groups";
import { phone } from "@/lib/phone/me";

export const GET = phone<"id">(async ({ me, params }) => ({ chat: await readChat(me, uuidOr404(params.id)) }));
/** Its name and picture, for the owner. Whether it makes a sound, for anybody. */
export const PATCH = phone<"id">(async ({ me, req, params }) => {
  const id = uuidOr404(params.id);
  const { muted, ...group } = await readBody(req, groupPatch);
  if (group.name !== undefined || group.avatarImageId !== undefined) await changeGroup(me, id, group);
  if (muted !== undefined) await muteChat(me, id, muted);
  return { chat: await readChat(me, id) };
});
