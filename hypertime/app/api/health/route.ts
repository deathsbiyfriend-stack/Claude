import { cpus } from "node:os";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { container, health } from "@/lib/health";
import { getSkeets } from "@/lib/skeets/handle";

export const dynamic = "force-dynamic";

/** Whether the bot is well, without naming any channel or person. The admin page has the details. */
async function skeets() {
  const report = await getSkeets()?.report();
  if (!report) return "off";
  return { awake: report.online, trouble: Boolean(report.fault), inServer: Boolean(report.server), stillNeeds: report.checks.filter((c) => !c.ok).length, seesArrivals: report.checks.some((c) => c.ok && c.label === "Seeing who joins") };
}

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
      skeets: await skeets().catch(() => "unknown"),
      ...health(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
