import { NextResponse } from "next/server";
import { readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { settingsPatchSchema } from "@/lib/settings";
import { requireViewer } from "@/lib/viewer";

export const PATCH = route(async (req) => {
  const viewer = await requireViewer();
  const settings = { ...viewer.settings, ...(await readBody(req, settingsPatchSchema)) };
  await db.user.update({ where: { id: viewer.id }, data: { settings } });
  const res = NextResponse.json({ settings });
  // Remembered in a cookie too, so the page keeps its theme after signing out.
  res.cookies.set("theme", settings.theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return res;
});
