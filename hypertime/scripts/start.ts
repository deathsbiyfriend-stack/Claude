/** What the Docker image runs: update the tables, fill an empty forum, then start it. */
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { db } from "../lib/db";
import { seedCore } from "../prisma/seed";

const migrate = spawnSync("node_modules/.bin/prisma", ["migrate", "deploy"], { stdio: "inherit" });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);
// Only the first time, so anything an admin has deleted since stays deleted.
if ((await db.rankThreshold.count()) === 0) await seedCore();

await import("../server");
