import { readBody, route } from "@/lib/api";
import { officeSchema, runOffice, searchPhones } from "@/lib/phone/admin";
import { requireAdmin } from "@/lib/viewer";

export const GET = route(async (req) => {
  await requireAdmin();
  return { phones: await searchPhones(new URL(req.url).searchParams.get("q") ?? "") };
});
export const PATCH = route(async (req) => runOffice(await requireAdmin(), await readBody(req, officeSchema)));
