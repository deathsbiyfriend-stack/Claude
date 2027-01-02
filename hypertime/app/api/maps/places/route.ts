import { route } from "@/lib/api";
import { placeChoices } from "@/lib/atlas/view";

/** Every place on every map, for the forms that ask for one. */
export const GET = route(async () => ({ worlds: await placeChoices() }));
