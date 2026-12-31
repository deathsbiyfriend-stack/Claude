"use client";
import { useCallback, useState } from "react";

/** A failed request. `message` comes from the server and is written for the person reading it. */
export class ClientError extends Error {
  constructor(message: string, public status: number, public fields: Record<string, string> = {}) {
    super(message);
  }
}

type Init = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; json?: unknown; form?: FormData; headers?: Record<string, string>; signal?: AbortSignal; /** Finishes even if the page is being closed. Browsers only allow it for small requests. */ keepalive?: boolean };

export async function api<T = { ok: true }>(path: string, init: Init = {}): Promise<T> {
  const method = init.method ?? (init.json !== undefined || init.form ? "POST" : "GET");
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      signal: init.signal,
      keepalive: init.keepalive,
      headers: { ...init.headers, ...(init.json !== undefined && { "Content-Type": "application/json" }) },
      body: init.json !== undefined ? JSON.stringify(init.json) : init.form,
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ClientError("Could not reach the server. Check your connection and try again.", 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ClientError(body?.error ?? "Something went wrong. Try again in a moment.", res.status, body?.fields ?? {});
  return body as T;
}

/** The second line under "Approved", for whoever made the decision. */
export const paidNote = ({ coins }: { coins?: number }) => (coins ? { description: `You earned ${coins} coins.` } : undefined);
export const errorMessage = (error: unknown) => (error instanceof ClientError ? error.message : "Something went wrong. Try again in a moment.");

/** Runs one request at a time and keeps its error, for buttons and small forms. */
export function useRequest() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const run = useCallback(async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    setPending(true);
    setError(null);
    setFields({});
    try {
      return await work();
    } catch (e) {
      setError(errorMessage(e));
      if (e instanceof ClientError) setFields(e.fields);
      return undefined;
    } finally {
      setPending(false);
    }
  }, []);
  return { run, pending, error, fields, setError };
}
