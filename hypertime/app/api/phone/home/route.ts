import { homeScreen } from "@/lib/phone/home";
import { phone } from "@/lib/phone/me";

export const GET = phone(async ({ me }) => homeScreen(me));
