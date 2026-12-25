import { wiki } from "better-wiki";
import { ApiError } from "./api";
import { db } from "./db";
import { articleFromWikitext, decodeEntities, redirectTarget, templateFields, toMarkdown } from "./wikitext";
import type { CodexCategory } from "../generated/prisma/enums";
import type { Prisma } from "../generated/prisma/client";

const dc = wiki("https://dc.fandom.com", { CACHE_TTL: 300_000, userAgent: "dc-roleplay-forum/1.0", timeout: 12_000 });

export type InfoboxRow = { label: string; value: string };
export type WikiResult = { title: string; category: CodexCategory; thumbnail: string | null; url: string; imported: boolean };
export type CodexDraft = { title: string; category: CodexCategory; summary: string; content: string; infobox: InfoboxRow[]; imageUrl: string | null; sourceUrl: string; truncated: boolean };

export function categorise(categories: string[]): CodexCategory {
  const names = categories.map((c) => c.replace(/^Category:/, "").toLowerCase());
  const has = (re: RegExp) => names.some((n) => re.test(n));
  if (has(/^characters$|character debuts$|^(good|bad|neutral) characters$/)) return "CHARACTER";
  if (has(/^teams?$|teams$|organi[sz]ations$|^races$/)) return "TEAM";
  if (has(/^(locations|cities|planets|islands|buildings|countries|realms|dimensions)$|locations$|cities$|planets$/) && !has(/^concepts$/)) return "LOCATION";
  return "CONCEPT";
}

/** Wiki outages should read as a wiki problem, not as a fault in the forum. */
async function fromWiki<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("DC wiki request failed:", error);
    throw new ApiError(502, "The DC Database wiki did not answer. Try again in a minute.");
  }
}

export async function searchCodex(query: string): Promise<WikiResult[]> {
  const pages = await fromWiki(() => dc.getPage(query, { limit: 10, thumbnailSize: 240 }));
  const known = await db.codexEntry.findMany({ where: { title: { in: pages.map((p) => p.title) } }, select: { title: true } });
  const titles = new Set(known.map((k) => k.title));
  return pages.slice(0, 10).map((p) => ({ title: p.title, category: categorise(p.categories), thumbnail: wikiImage(p.thumbnail), url: p.canonicalUrl, imported: titles.has(p.title) }));
}

const wikiImage = (url: string | undefined) => (url?.startsWith("https://static.wikia.nocookie.net/marvel_dc/") ? url : null);

export async function importCodexPage(title: string): Promise<CodexDraft | null> {
  return fromWiki(async () => {
    let page = await dc.getPageByTitle(title, { thumbnailSize: 800 });
    if (!page) return null;
    let wikitext = await dc.getPageContent(page.id);
    // Common names such as "Themyscira" are redirects, which better-wiki returns as empty pages.
    const target = wikitext ? redirectTarget(wikitext) : null;
    if (target) {
      page = await dc.getPageByTitle(target, { thumbnailSize: 800 });
      if (!page) return null;
      wikitext = await dc.getPageContent(page.id);
    }
    if (!wikitext) return null;
    const { summary, content, truncated } = articleFromWikitext(wikitext);
    if (!content) return null; // disambiguation pages and stubs have no prose to import
    return {
      title: page.title,
      category: categorise(page.categories),
      summary,
      content,
      infobox: cleanInfobox({ ...(await page.getInfobox()), ...aliases(wikitext) }),
      imageUrl: wikiImage(page.thumbnail),
      sourceUrl: page.canonicalUrl || `https://dc.fandom.com/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
      truncated,
    };
  });
}

/** better-wiki runs line-separated aliases together, so read that one field from the source. */
function aliases(wikitext: string): Record<string, string> {
  const raw = templateFields(wikitext).Aliases;
  return raw ? { Aliases: toMarkdown(raw).replace(/[*]/g, "").split(/\n+|·|;/).map((a) => a.replace(/^-\s*|,\s*$/g, "").trim()).filter(Boolean).join(", ") } : {};
}

export function cleanInfobox(infobox: Record<string, string>): InfoboxRow[] {
  return Object.entries(infobox)
    .map(([label, value]) => ({
      label: decodeEntities(label).trim(),
      value: decodeEntities(value).replace(/\[\d+\]/g, "").replace(/\s*·\s*/g, ", ").replace(/\s+/g, " ").replace(/#(\d+)\(/g, "#$1 (").replace(/ {2,}/g, " ").trim(),
    }))
    .filter((r) => r.value && r.value.length <= 600)
    .slice(0, 16);
}

export type CodexHit = { id: string; title: string; category: CodexCategory; summary: string; imageUrl: string | null; excerpt: string };

/** Full-text search over approved entries. Uses the GIN index from the codex_search migration. */
export async function searchEntries(query: string, options: { category?: CodexCategory; limit?: number } = {}): Promise<CodexHit[]> {
  const category = options.category ?? null;
  const limit = options.limit ?? 24;
  return db.$queryRaw<CodexHit[]>`
    WITH q AS (SELECT websearch_to_tsquery('english', ${query}) AS query)
    SELECT id, title, category, summary, image_url AS "imageUrl",
           ts_headline('english', summary || ' ' || content, q.query, 'StartSel=<<,StopSel=>>,MaxWords=28,MinWords=12') AS excerpt
    FROM (SELECT id::text, title, category::text, summary, content, "imageUrl" AS image_url, "moderationStatus" FROM codex_entries) e, q
    WHERE e."moderationStatus" = 'APPROVED'
      AND (${category}::text IS NULL OR category = ${category}::text)
      AND (codex_document(title, summary, content) @@ q.query OR title ILIKE '%' || ${query} || '%')
    ORDER BY (title ILIKE ${query}) DESC, (title ILIKE '%' || ${query} || '%') DESC, ts_rank(codex_document(title, summary, content), q.query) DESC
    LIMIT ${limit}`;
}

/** Loose match for whole questions: any of the words may hit, best matches first. */
export async function retrieveForQuestion(question: string, limit = 5) {
  return db.$queryRaw<{ id: string; title: string; content: string; annotation: string | null }[]>`
    WITH q AS (SELECT replace(plainto_tsquery('english', ${question})::text, '&', '|')::tsquery AS query)
    SELECT id::text, title, content, annotation
    FROM codex_entries, q
    WHERE "moderationStatus" = 'APPROVED' AND codex_document(title, summary, content) @@ q.query
    ORDER BY ts_rank(codex_document(title, summary, content), q.query) DESC
    LIMIT ${limit}`;
}

export async function saveDraft(draft: CodexDraft, importedById: string) {
  const existing = await db.codexEntry.findUnique({ where: { title: draft.title }, select: { id: true } });
  if (existing) throw new ApiError(409, `The Codex already has an entry for ${draft.title}.`);
  const { title, category, summary, content, imageUrl, sourceUrl, infobox } = draft;
  return db.codexEntry.create({ data: { title, category, summary, content, imageUrl, sourceUrl, infobox: infobox as unknown as Prisma.InputJsonValue, importedById } });
}
