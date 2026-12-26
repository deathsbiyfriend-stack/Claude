import { Pin } from "lucide-react";
import type { Metadata } from "next";
import { Portrait } from "@/components/avatar";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Story } from "@/components/story";
import { TimeAgo } from "@/components/time-ago";
import { Button } from "@/components/ui/button";
import { announcementFeed, type Notice } from "@/lib/claims";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const [viewer, notices] = await Promise.all([getViewer(), announcementFeed()]);
  return (
    <div className="page pb-16">
      <PageHeader
        title="Announcements"
        actions={
          viewer?.role === "ADMIN" && (
            <Button asChild variant="outline">
              <Link href="/admin?tab=announcements">Write or edit</Link>
            </Button>
          )
        }
      >
        News from the admins, and every character who has been given up.
      </PageHeader>
      {notices.length === 0 ? (
        <EmptyState title="Nothing announced yet">When a claimed character is dropped, it shows up here.</EmptyState>
      ) : (
        <ul className="max-w-4xl space-y-1.5">{notices.map((n) => (n.dropped ? <Dropped key={n.id} notice={n} name={n.dropped} /> : <News key={n.id} notice={n} />))}</ul>
      )}
    </div>
  );
}

function News({ notice }: { notice: Notice }) {
  return (
    <li className="rounded-md bg-card p-5 sm:p-7">
      <h2 className="flex items-start gap-2.5 text-3xl">
        {notice.pinned && <Pin className="mt-1 size-5 shrink-0 text-gold-ink" aria-label="Pinned" />}
        <span className="[overflow-wrap:anywhere]">{notice.title}</span>
      </h2>
      <p className="mt-1.5 mb-4 text-muted-foreground">
        {notice.author.username}, <TimeAgo date={notice.publishedAt} />
      </p>
      <Story>{notice.content}</Story>
    </li>
  );
}

/** Someone who was given up. Once another player has claimed them, it says who instead of offering them. */
function Dropped({ notice, name }: { notice: Notice; name: string }) {
  const { character, takenBy } = notice;
  // An edit nobody has read yet can be on the sheet, so its picture and page stay out of sight.
  const open = character?.moderationStatus === "APPROVED";
  return (
    <li className="flex items-center gap-4 rounded-md bg-card p-3 pr-4 sm:pr-6">
      <Portrait src={open ? character.portraitUrl : null} name={name} className="w-14 self-start sm:w-16" sizes="64px" />
      <div className="min-w-0 flex-1">
        <h2 className="text-xl leading-tight [overflow-wrap:anywhere] sm:text-2xl">{notice.title}</h2>
        <p className="mt-1 flex flex-wrap gap-x-4 text-muted-foreground">
          <span>{notice.content}</span>
          <TimeAgo date={notice.publishedAt} />
        </p>
        {(open || takenBy || character?.kind === "CANON") && (
          <p className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 font-semibold">
            {takenBy ? (
              <span>
                Now played by{" "}
                <Link href={`/u/${takenBy.user.username}`} className="inline-link">
                  {takenBy.user.username}
                </Link>
              </span>
            ) : (
              character?.kind === "CANON" && (
                <Link href="/characters/new" className="inline-link">
                  Claim them
                </Link>
              )
            )}
            {open && (
              <Link href={`/characters/${character.id}`} className="inline-link">
                Their page
              </Link>
            )}
          </p>
        )}
      </div>
    </li>
  );
}
