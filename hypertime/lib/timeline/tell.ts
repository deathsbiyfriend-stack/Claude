import { db } from "../db";
import { notify } from "../notify";

export const eventLink = (id: string) => `/timeline#event-${id}`;

/** Tells whoever wrote the cause that their story goes on, once the event that follows it is up. */
export async function tellCause(event: { id: string; title: string; authorId: string; causedByEventId: string | null }) {
  if (!event.causedByEventId) return;
  const [cause, author] = await Promise.all([
    db.timelineEvent.findUnique({ where: { id: event.causedByEventId }, select: { title: true, authorId: true } }),
    db.user.findUnique({ where: { id: event.authorId }, select: { username: true } }),
  ]);
  if (!cause || cause.authorId === event.authorId) return;
  await notify(cause.authorId, { type: "THREAD", title: `Your event “${cause.title}” led to something`, body: `${author?.username ?? "Somebody"} added “${event.title}” to the Time Stream.`, href: eventLink(event.id) });
}
