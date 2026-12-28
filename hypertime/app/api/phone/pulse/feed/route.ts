import { z } from "zod";
import { cursor, phone } from "@/lib/phone/me";
import { feed, heartbeat, TABS } from "@/lib/phone/pulse";
import { statusStrip } from "@/lib/phone/statuses";

/** The first page comes with the statuses and the pulse of the last day. */
export const GET = phone(async ({ me, ask }) => {
  const before = cursor(ask("before"));
  const page = feed(me, z.enum(TABS).catch("everyone").parse(ask("tab")), before);
  if (before) return page;
  const [posts, reels, beat] = await Promise.all([page, statusStrip(me), heartbeat()]);
  return { ...posts, reels, beat };
});
