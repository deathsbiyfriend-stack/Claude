"use client";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/field";
import Link from "@/components/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorMessage, useRequest } from "@/lib/client";
import { REWARDS } from "@/lib/writing-coins";
import { Choice } from "./settings-form";

type Alerts = "MAIN" | "ALL" | "OFF";
type Link = { name: string; alerts: Alerts } | null;

export function DiscordForm({ link, given }: { link: Link; given: string }) {
  return link ? <Connected link={link} /> : <Connect given={given} />;
}

/** Two steps on purpose: whoever holds the Discord account can post as this player, so the name comes first. */
function Connect({ given }: { given: string }) {
  const router = useRouter();
  const { run, pending, error, fields } = useRequest();
  const [code, setCode] = useState(given);
  const [name, setName] = useState<string | null>(null);

  if (name !== null)
    return (
      <div className="max-w-2xl space-y-5 rounded-md bg-card p-6">
        <p className="text-lg leading-relaxed">
          This code belongs to the Discord account <strong className="[overflow-wrap:anywhere]">{name}</strong>. Connect it only if that is you. It will be able to post, spend coins and fight as you.
        </p>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={pending}
            onClick={() =>
              run(async () => {
                await api("/api/account/discord", { json: { code } });
                toast.success("Connected", { description: "Skeets will send you a hello on Discord." });
                router.replace("/settings#discord", { scroll: false });
                router.refresh();
              })
            }
          >
            {pending ? "Connecting" : "Yes, that is me"}
          </Button>
          <Button variant="ghost" onClick={() => setName(null)}>
            Not me
          </Button>
        </div>
      </div>
    );

  return (
    <form
      noValidate
      className="max-w-2xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => setName((await api<{ name: string }>(`/api/account/discord?code=${encodeURIComponent(code)}`)).name));
      }}
    >
      <p className="text-lg leading-relaxed">
        Connect Discord to post, fight, shop and check your characters from our server, and to hear from Skeets when something needs you. In the server, type <strong>/link</strong> and he will give you a code.
      </p>
      <Field id="discord-code" label="Your code" error={fields.code}>
        <Input id="discord-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-2345" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} className="max-w-56 uppercase" aria-describedby="discord-code-note" aria-invalid={Boolean(fields.code)} />
      </Field>
      {!fields.code && <FormError>{error}</FormError>}
      <Button type="submit" disabled={pending}>
        {pending ? "Checking" : "Check the code"}
      </Button>
    </form>
  );
}

function Connected({ link }: { link: NonNullable<Link> }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [alerts, show] = useOptimistic(link.alerts);
  const [, start] = useTransition();
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-md bg-card p-4">
        <p className="min-w-0 flex-1 basis-56">
          Connected to <strong className="[overflow-wrap:anywhere]">{link.name}</strong> on Discord.
        </p>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            run(async () => {
              await api("/api/account/discord", { method: "DELETE" });
              toast.success("Disconnected");
              router.refresh();
            })
          }
        >
          {pending ? "Disconnecting" : "Disconnect"}
        </Button>
      </div>
      <FormError>{error}</FormError>
      <Choice
        legend="Messages from Skeets"
        name="discordAlerts"
        value={alerts}
        onChange={(value: Alerts) =>
          start(async () => {
            show(value);
            try {
              await api("/api/account/discord", { method: "PATCH", json: { alerts: value } });
              router.refresh();
            } catch (e) {
              toast.error(errorMessage(e));
            }
          })
        }
        options={[{ value: "MAIN", label: "What needs me" }, { value: "ALL", label: "Everything" }, { value: "OFF", label: "Nothing" }]}
        hint="“What needs me” is review results, fights, your own threads and your boost. “Everything” adds replies and coins."
      />
      <p className="text-muted-foreground">
        Bring your friends: type <strong>/invite link</strong> in the server for a link of your own. Everybody who joins with it brings you {REWARDS.invited} coins.
      </p>
      <p className="text-muted-foreground">
        Do you boost our server? This connection is what turns on{" "}
        <Link href="/boost" className="inline-link">
          your perks
        </Link>
        . After you disconnect, they stay for a week.
      </p>
    </div>
  );
}
