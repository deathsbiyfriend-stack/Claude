/** Prints a one-time password reset link, for when the only admin is the one locked out. Usage: npm run reset-link -- you@example.com */
import "dotenv/config";
import { handmadeResetPath, RESET_HOURS } from "../lib/account";
import { db } from "../lib/db";
import { siteUrl } from "../lib/site-url";

const email = process.argv[2]?.trim().toLowerCase();
const user = email && (await db.user.findUnique({ where: { email }, select: { id: true } }));
if (user) console.log(`Works once, for ${RESET_HOURS.admin} hours:\n${siteUrl()}${await handmadeResetPath(user.id)}`);
else console.error(email ? `No account uses ${email}.` : "Usage: npm run reset-link -- you@example.com");
await db.$disconnect();
process.exit(user ? 0 : 1);
