/** Gives an existing account a staff role. Usage: npm run make-admin -- you@example.com [MODERATOR|ADMIN|USER] */
import "dotenv/config";
import { db } from "../lib/db";

const [email, role = "ADMIN"] = process.argv.slice(2);
if (!email || !["USER", "MODERATOR", "ADMIN"].includes(role)) {
  console.error("Usage: npm run make-admin -- you@example.com [MODERATOR|ADMIN|USER]");
  process.exit(1);
}
const { count } = await db.user.updateMany({ where: { email: email.toLowerCase() }, data: { role: role as "ADMIN" } });
console.log(count ? `${email} is now ${role}.` : `No account uses ${email}. Register on the site first.`);
await db.$disconnect();
process.exit(count ? 0 : 1);
