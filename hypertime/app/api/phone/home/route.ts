import { readBody } from "@/lib/api";
import { clearHome, clearSchema, homeScreen } from "@/lib/phone/home";
import { phone } from "@/lib/phone/me";

export const GET = phone(async ({ me }) => homeScreen(me));
export const POST = phone(async ({ me, req }) => clearHome(me, await readBody(req, clearSchema)));
