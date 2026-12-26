import { Check, CircleAlert } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import type { Report } from "@/lib/skeets/handle";
import { Button } from "../ui/button";

const Code = ({ children }: { children: string }) => <code className="rounded bg-card px-1.5 py-0.5 text-base">{children}</code>;
const Steps = ({ children }: { children: ReactNode }) => <ol className="list-decimal space-y-3 pl-6 text-lg leading-relaxed marker:font-bold">{children}</ol>;

/** What an admin sees: how to turn Skeets on, or what he still needs. */
export function DiscordPanel({ report }: { report: Report | null }) {
  if (!report)
    return (
      <div className="max-w-2xl space-y-6">
        <Image src="/art/skeets.png" alt="Skeets, a round gold robot with a glowing blue visor" width={160} height={160} className="rounded-full" />
        <p className="text-lg leading-relaxed">Skeets, the Discord bot, is asleep. He needs a key from Discord, which takes about five minutes and costs nothing.</p>
        <Steps>
          <li>
            Open{" "}
            <a className="inline-link" href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">
              Discord’s developer page
            </a>{" "}
            and sign in. Press New Application and call it Skeets.
          </li>
          <li>
            Open Bot in the menu and add{" "}
            <a className="inline-link" href="/art/skeets.png" download>
              his picture
            </a>{" "}
            and{" "}
            <a className="inline-link" href="/art/skeets-banner.png" download>
              his banner
            </a>
            . Then turn off Public Bot, so nobody else can add him. If Discord complains about an install link, open Installation, set Install Link to None, and try again.
          </li>
          <li>Still under Bot, press Reset Token and copy what it gives you. That is the key. Never share it or paste it in a chat.</li>
          <li>
            In Railway, open your website, then Variables. Add one called <Code>DISCORD_BOT_TOKEN</Code>, paste the key as its value, and deploy.
          </li>
          <li>Wait for the site to come back, then open this page again.</li>
        </Steps>
      </div>
    );
  if (report.fault) return <Notice>{report.fault}</Notice>;
  if (!report.online) return <p className="text-lg">Skeets is waking up. Refresh this page in a moment.</p>;
  if (!report.server)
    return (
      <div className="max-w-2xl space-y-5">
        <p className="text-lg leading-relaxed">Skeets is awake, but he is not in your server yet. The button already has every permission he needs. Choose your server and press Authorize, then refresh this page.</p>
        {report.invite && (
          <Button asChild variant="gold">
            <a href={report.invite} target="_blank" rel="noreferrer">
              Add Skeets to your server
            </a>
          </Button>
        )}
      </div>
    );
  const bad = report.checks.filter((c) => !c.ok);
  const good = report.checks.filter((c) => c.ok);
  return (
    <div className="max-w-2xl space-y-8">
      <p className="text-lg leading-relaxed">
        Skeets is on duty in <strong className="[overflow-wrap:anywhere]">{report.server}</strong>. {bad.length === 0 ? "He has everything he needs." : "Everything below is optional, but he skips a job until it is fixed."}
      </p>
      {bad.length > 0 && (
        <section>
          <h2 className="mb-3 text-2xl">Still needed</h2>
          <ul className="divide-y border-y">
            {bad.map((c) => (
              <li key={c.label} className="flex gap-3 py-3">
                <CircleAlert aria-hidden className="mt-1 size-5 shrink-0 text-gold" />
                <div className="min-w-0">
                  <p className="font-bold [overflow-wrap:anywhere]">{c.label}</p>
                  <p className="text-muted-foreground">{c.fix?.replaceAll("`", "")}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {good.length > 0 && (
        <section>
          <h2 className="mb-3 text-2xl">Working</h2>
          <ul className="space-y-2">
            {good.map((c) => (
              <li key={c.label} className="flex gap-3">
                <Check aria-hidden className="mt-1 size-5 shrink-0" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{c.label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const Notice = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="max-w-2xl rounded-md border border-crimson bg-crimson/12 px-4 py-3 text-lg font-semibold">
    {children}
  </p>
);
