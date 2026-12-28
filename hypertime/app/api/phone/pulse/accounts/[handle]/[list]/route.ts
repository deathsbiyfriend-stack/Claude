import { z } from "zod";
import { ApiError } from "@/lib/api";
import { cursor, phone } from "@/lib/phone/me";
import { circle, CIRCLES, findAccount, PROFILE_TABS, profileTab } from "@/lib/phone/pulse";
import { statusesOf } from "@/lib/phone/statuses";

/** What they posted, who follows them and whom they follow, or what they have up for today. */
export const GET = phone<"handle" | "list">(async ({ me, params: { handle, list }, ask }) => {
  const tab = z.enum(PROFILE_TABS).safeParse(list);
  if (tab.success) return profileTab(me, handle, tab.data, cursor(ask("before")));
  const around = z.enum(CIRCLES).safeParse(list);
  if (around.success) return { people: await circle(me, handle, around.data) };
  if (list === "statuses") return { reels: await statusesOf(me, (await findAccount(me, handle)).id) };
  throw new ApiError(404, "That does not exist.");
});
