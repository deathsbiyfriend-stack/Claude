import { readBody, route } from "@/lib/api";
import { connect, disconnect, readCode, setAlerts } from "@/lib/discord-link";
import { alertsSchema, linkCodeSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

/** Whose code it is. Shown before anything is connected. */
export const GET = route(async (req) => {
  const viewer = await requireViewer();
  return readCode(viewer, linkCodeSchema.parse({ code: req.nextUrl.searchParams.get("code") ?? "" }).code);
});

export const POST = route(async (req) => connect(await requireViewer(), (await readBody(req, linkCodeSchema)).code));

export const PATCH = route(async (req) => {
  const viewer = await requireViewer();
  await setAlerts(viewer.id, (await readBody(req, alertsSchema)).alerts);
});

export const DELETE = route(async () => {
  await disconnect((await requireViewer()).id);
});
