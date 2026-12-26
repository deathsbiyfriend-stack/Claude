import type { Metadata } from "next";
import { AskBox } from "@/components/codex/ask-box";
import { CodexSearch } from "@/components/codex/codex-search";
import { EntryGrid } from "@/components/codex/entry-grid";
import Link from "@/components/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { CODEX_CATEGORIES } from "@/lib/codex-labels";
import { db } from "@/lib/db";
import { oracleEnabled } from "@/lib/oracle";
import { getViewer, isMod } from "@/lib/viewer";

export const metadata: Metadata = { title: "Codex", description: "The lore this forum plays by, imported from the DC Database and checked by moderators." };

export default async function CodexPage() {
  const viewer = await getViewer();
  const [entries, drafts] = await Promise.all([
    db.codexEntry.findMany({ where: { moderationStatus: "APPROVED" }, orderBy: { title: "asc" }, select: { id: true, title: true, category: true, summary: true, imageUrl: true } }),
    isMod(viewer) ? db.codexEntry.count({ where: { moderationStatus: "PENDING" } }) : 0,
  ]);
  return (
    <div className="page pb-16">
      <PageHeader
        title="Codex"
        actions={
          drafts > 0 && (
            <Button asChild variant="outline">
              <Link href="/moderation?tab=codex">
                {drafts} {drafts === 1 ? "draft" : "drafts"} to review
              </Link>
            </Button>
          )
        }
      >
        The lore we play by. Moderators bring pages in from the DC Database, check them, and add house rulings where this forum does things its own way.
      </PageHeader>
      <CodexSearch>
        {viewer && oracleEnabled() && <AskBox />}
        {entries.length === 0 ? (
          <EmptyState title="The Codex is empty">{isMod(viewer) ? "Search above to find a page on the DC Database wiki and import it." : "Moderators have not added anything yet."}</EmptyState>
        ) : (
          <div className="space-y-12">
            {CODEX_CATEGORIES.map(({ value, many }) => {
              const group = entries.filter((e) => e.category === value);
              if (group.length === 0) return null;
              return (
                <section key={value}>
                  <h2 className="mb-4 text-3xl">{many}</h2>
                  <EntryGrid entries={group} />
                </section>
              );
            })}
          </div>
        )}
      </CodexSearch>
    </div>
  );
}
