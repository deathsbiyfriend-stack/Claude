import { route } from "@/lib/api";
import { minePhones, skinShelf } from "@/lib/phone/accounts";
import { requireViewer } from "@/lib/viewer";

/** Your phones, and what the skins cost that you do not have yet. */
export const GET = route(async () => {
  const viewer = await requireViewer();
  const [accounts, shelf] = await Promise.all([minePhones(viewer), skinShelf(viewer)]);
  return { accounts, shelf };
});
