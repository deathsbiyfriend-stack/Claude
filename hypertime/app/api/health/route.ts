import { cpus } from "node:os";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { container, health } from "@/lib/health";

export const dynamic = "force-dynamic";

/** For checking on the server without its logs. Numbers about the machine only, nothing about anyone on it. */
export async function GET() {
  const trips: number[] = [];
  for (let i = 0; i < 4; i++) {
    const start = performance.now();
    await db.$queryRaw`SELECT 1`;
    trips.push(Math.round((performance.now() - start) * 10) / 10);
  }
  const { rss, heapUsed, external } = process.memoryUsage();
  const mb = (n: number) => Math.round(n / 1048576);
  return NextResponse.json(
    {
      ok: true,
      upMinutes: Math.round(process.uptime() / 60),
      processors: cpus().length,
      memory: { process: mb(rss), heap: mb(heapUsed), external: mb(external), ...container() },
      database: { trips, privateNetwork: /\.railway\.internal\b/.test(process.env.DATABASE_URL ?? "") },
      ...health(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
