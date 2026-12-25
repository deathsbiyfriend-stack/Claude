import { SITE } from "./site";

/**
 * Sends through Brevo's web API. Cheap hosts, Railway included, block ordinary SMTP. To use another
 * service, change `deliver`. Without both settings the forum works, but never sends or asks for email.
 */
export const emailEnabled = () => Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);

type Email = { to: string; subject: string; lines: string[]; button?: { label: string; href: string } };

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderEmail({ lines, button }: Omit<Email, "to" | "subject">) {
  const text = [...lines, ...(button ? [`${button.label}: ${button.href}`] : []), SITE.name].join("\n\n");
  const p = (line: string) => `<p style="margin:0 0 16px">${escape(line)}</p>`;
  const link = button && `<p style="margin:24px 0"><a href="${escape(button.href)}" style="background:#f2c21a;color:#0b1437;padding:12px 20px;border-radius:6px;font-weight:bold;text-decoration:none">${escape(button.label)}</a></p>`;
  const plain = button && `<p style="margin:0 0 16px;font-size:13px;color:#555">If the button does not work, open this address:<br>${escape(button.href)}</p>`;
  const html = `<!doctype html><html lang="en"><body style="font:16px/1.5 Arial,sans-serif;color:#14161f;max-width:520px;margin:24px auto;padding:0 16px"><p style="margin:0 0 20px;font-size:20px;font-weight:bold">${escape(SITE.name)}</p>${lines.map(p).join("")}${link ?? ""}${plain ?? ""}</body></html>`;
  return { text, html };
}

export async function sendEmail(email: Email): Promise<void> {
  if (!emailEnabled()) throw new Error("Email is not set up. Set BREVO_API_KEY and EMAIL_FROM.");
  await deliver(email.to, email.subject, renderEmail(email));
}

async function deliver(to: string, subject: string, body: { text: string; html: string }) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: { name: SITE.name, email: process.env.EMAIL_FROM }, to: [{ email: to }], subject, htmlContent: body.html, textContent: body.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return;
  const reason = await res.json().then((b: { message?: string }) => b.message, () => null);
  throw new Error(`Brevo refused the email (${res.status}${reason ? `: ${reason}` : ""})`);
}

/** For messages nobody is waiting on. A failure is logged and the request that caused it carries on. */
export function sendInBackground(email: Email) {
  if (emailEnabled()) void sendEmail(email).catch((error) => console.error("Email failed:", (error as Error).message));
}
