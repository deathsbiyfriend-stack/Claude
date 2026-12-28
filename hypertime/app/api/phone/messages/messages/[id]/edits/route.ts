import { route, uuidOr404 } from "@/lib/api";
import { messageHistory } from "@/lib/phone/chats";
import { requirePhone } from "@/lib/phone/me";
import { isMod } from "@/lib/roles";
import { requireViewer } from "@/lib/viewer";

/** For its writer. Moderators need no phone for this, but somebody has to have reported the message. */
export const GET = route<RouteContext<"/api/phone/messages/messages/[id]/edits">>(async (req, { params }) => {
  const viewer = await requireViewer();
  const me = await requirePhone(req).catch((e) => {
    if (isMod(viewer)) return null;
    throw e;
  });
  return messageHistory(viewer, me, uuidOr404((await params).id));
});
