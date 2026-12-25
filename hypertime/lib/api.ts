import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { IllegalMove } from "./combat-engine";

/** An error whose message is safe to show the person who made the request. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response | object | null | undefined | void>;

/** Wraps a route handler so every failure leaves as `{ error, fields? }` with the right status. */
export function route<C = unknown>(handler: Handler<C>) {
  return async (req: NextRequest, ctx: C): Promise<Response> => {
    try {
      const result = await handler(req, ctx);
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) return NextResponse.json({ error: error.message, fields: error.fields }, { status: error.status });
  if (error instanceof IllegalMove) return NextResponse.json({ error: error.message }, { status: 409 });
  if (error instanceof z.ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) fields[issue.path.join(".")] ??= issue.message;
    return NextResponse.json({ error: error.issues[0]?.message ?? "Check the form and try again.", fields }, { status: 422 });
  }
  const code = (error as { code?: string } | null)?.code;
  if (code === "P2002") return NextResponse.json({ error: "That already exists." }, { status: 409 });
  if (code === "P2025") return NextResponse.json({ error: "That no longer exists." }, { status: 404 });
  console.error(error);
  return NextResponse.json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500 });
}

export async function readBody<T extends z.ZodType>(req: NextRequest, schema: T): Promise<z.output<T>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "The request body was not valid JSON.");
  }
  return schema.parse(json);
}

/** Path ids are UUIDs. Anything else would make Postgres throw, so treat it as not found. */
export function uuidOr404(id: string): string {
  if (!z.uuid().safeParse(id).success) throw new ApiError(404, "That does not exist.");
  return id;
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}
