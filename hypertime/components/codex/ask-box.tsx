"use client";
import { useState } from "react";
import Link from "@/components/link";
import { api, useRequest } from "@/lib/client";
import type { OracleAnswer } from "@/lib/oracle";
import { FormError } from "../field";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

export function AskBox() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<(OracleAnswer & { question: string }) | null>(null);
  const { run, pending, error } = useRequest();
  return (
    <section className="mb-10 rounded-md bg-card p-5 sm:p-6">
      <h2 className="text-2xl">Ask the Codex</h2>
      <p className="mt-1 text-muted-foreground">Answers come only from approved entries, with links to the ones used.</p>
      <form
        className="mt-4 flex max-w-2xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => setAnswer({ ...(await api<OracleAnswer>("/api/codex/ask", { json: { question } })), question }));
        }}
      >
        <Input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={400} aria-label="Your question" placeholder="What happens to someone who uses a Lazarus Pit twice?" />
        <Button type="submit" disabled={pending || question.trim().length < 5}>
          {pending ? "Reading" : "Ask"}
        </Button>
      </form>
      <div className="mt-4 empty:hidden" aria-live="polite">
        <FormError>{error}</FormError>
        {answer && !pending && (
          <div className="max-w-2xl">
            <p className="font-bold">{answer.question}</p>
            <p className="mt-2 font-prose text-[1.0625rem] leading-relaxed whitespace-pre-line">
              {answer.segments.map((s, i) => (
                <span key={i}>
                  {s.text}
                  {s.sources.map((n) => (
                    <sup key={n} className="ml-0.5 text-link">
                      <Link href={`/codex/${answer.sources[n].id}`} aria-label={`Source: ${answer.sources[n].title}`}>
                        {n + 1}
                      </Link>
                    </sup>
                  ))}
                </span>
              ))}
            </p>
            {answer.sources.length > 0 && (
              <ol className="mt-3 list-inside list-decimal text-sm text-muted-foreground">
                {answer.sources.map((s) => (
                  <li key={s.id}>
                    <Link className="inline-link" href={`/codex/${s.id}`}>
                      {s.title}
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
