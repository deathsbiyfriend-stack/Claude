-- Weighted full-text document for the Codex: a match in the title beats the summary, which beats the body.
CREATE FUNCTION codex_document(title text, summary text, content text) RETURNS tsvector
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$
    SELECT setweight(to_tsvector('english'::regconfig, title), 'A')
        || setweight(to_tsvector('english'::regconfig, summary), 'B')
        || setweight(to_tsvector('english'::regconfig, content), 'C')
  $$;

CREATE INDEX "codex_entries_document_idx" ON "codex_entries" USING GIN (codex_document("title", "summary", "content"));
