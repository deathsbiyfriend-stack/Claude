import { route } from "@/lib/api";
import { unreadForUser } from "@/lib/phone/accounts";
import { getViewer } from "@/lib/viewer";

/** For the button at the top of the forum. */
export const GET = route(async () => {
  const viewer = await getViewer();
  return { unread: viewer ? await unreadForUser(viewer.id) : 0 };
});
