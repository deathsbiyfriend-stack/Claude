import { phone } from "@/lib/phone/me";
import { uuidOr404 } from "@/lib/api";
import { explore, listPosts, search } from "@/lib/phone/pulse";

/** With words to look for: people, posts and tags. With a thread: what was said about it. Without: what is popular, and whom to follow. */
export const GET = phone(async ({ me, ask }) => (ask("thread") ? listPosts(me, { threadId: uuidOr404(ask("thread")!) }, null, 50) : ask("q")?.trim() ? search(me, ask("q")!) : explore(me)));
