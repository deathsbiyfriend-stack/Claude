"use client";
import { Ellipsis } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { whyNotBan } from "@/lib/ban-rules";
import { itemName, TROPHIES } from "@/lib/cards/catalog";
import { api, errorMessage } from "@/lib/client";
import { BanDialog } from "../moderation/ban-tools";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Input } from "../ui/input";
import { useViewer } from "../viewer-context";
import { GiftDialog } from "./booster-panel";

type Player = { id: string; username: string; role: "USER" | "MODERATOR" | "ADMIN"; banned: boolean; unconfirmed: boolean; trophies: string[]; /** The booster tier staff lent them. */ gift: number };

export function PlayerMenu({ player }: { player: Player }) {
  const viewer = useViewer();
  const router = useRouter();
  const [banning, setBanning] = useState(false);
  const [link, setLink] = useState<{ url: string; hours: number } | null>(null);
  const [trophies, setTrophies] = useState(false);
  const [gift, setGift] = useState(false);
  if (!viewer) return null;
  // Everything but the presents is off limits on yourself and on other admins.
  const theirs = player.id !== viewer.id && player.role !== "ADMIN";

  const act = (work: () => Promise<void>) => void work().catch((e) => toast.error(errorMessage(e)));
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`More for ${player.username}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onSelect={() => setTrophies(true)}>Give or take trophies</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setGift(true)}>Lend booster perks</DropdownMenuItem>
          {theirs && <DropdownMenuItem
            onSelect={() =>
              act(async () => {
                const { path, hours } = await api<{ path: string; hours: number }>(`/api/admin/users/${player.id}/reset-link`, { method: "POST" });
                setLink({ url: window.location.origin + path, hours });
              })
            }
          >
            Make a password reset link
          </DropdownMenuItem>}
          {theirs && player.unconfirmed && (
            <DropdownMenuItem
              onSelect={() =>
                act(async () => {
                  await api(`/api/admin/users/${player.id}`, { method: "PATCH", json: { confirmEmail: true } });
                  toast.success(`${player.username} can post now`);
                  router.refresh();
                })
              }
            >
              Mark email as confirmed
            </DropdownMenuItem>
          )}
          {!theirs ? null : player.banned ? (
            <DropdownMenuItem
              onSelect={() =>
                act(async () => {
                  await api(`/api/moderation/bans/${player.id}`, { method: "DELETE" });
                  toast.success(`${player.username} can sign in again`);
                  router.refresh();
                })
              }
            >
              Lift the ban
            </DropdownMenuItem>
          ) : (
            !whyNotBan(viewer, player) && <DropdownMenuItem onSelect={() => setBanning(true)}>Ban</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <BanDialog player={player} open={banning} onOpenChange={setBanning} />
      <GiftDialog key={player.gift} player={player} open={gift} onOpenChange={setGift} />
      <Trophies player={player} open={trophies} onOpenChange={setTrophies} />
      <Dialog open={link !== null} onOpenChange={(open) => !open && setLink(null)}>
        <DialogContent>
          <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Reset link for {player.username}</DialogTitle>
          <DialogDescription>Send this to them privately. It works once, for {link?.hours} hours, and anyone who has it can take over the account.</DialogDescription>
          <Input readOnly aria-label="Reset link" value={link?.url ?? ""} onFocus={(e) => e.target.select()} />
          <div className="flex gap-2">
            <Button
              onClick={() =>
                navigator.clipboard.writeText(link!.url).then(
                  () => toast.success("Link copied"),
                  () => toast.error("Your browser blocked copying. Select the link and copy it yourself."),
                )
              }
            >
              Copy the link
            </Button>
            <Button variant="outline" onClick={() => setLink(null)}>
              Done
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Card frames and effects that are never for sale, for events, art, long service, or anything else worth marking. */
function Trophies({ player, open, onOpenChange }: { player: Player; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const change = async (sku: string, name: string, give: boolean) => {
    setBusy(true);
    try {
      await api(`/api/admin/users/${player.id}/trophies`, { method: give ? "POST" : "DELETE", json: { sku } });
      toast.success(give ? `${player.username} has the ${name} now` : `Took the ${name} back from ${player.username}`);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="pr-8 text-2xl [overflow-wrap:anywhere]">Trophies for {player.username}</DialogTitle>
        <DialogDescription>These are card decorations nobody can buy. All of their characters can wear one once they have it, and they are told when you give it.</DialogDescription>
        <ul className="space-y-1.5">
          {TROPHIES.map((t) => {
            const has = player.trophies.includes(t.sku);
            return (
              <li key={t.sku} className="flex items-center justify-between gap-4 rounded-md bg-muted px-4 py-2.5">
                <span className="min-w-0">
                  <span className="block font-bold">{itemName(t)}</span>
                  <span className="block text-sm text-muted-foreground">{t.about}</span>
                </span>
                <Button size="sm" variant={has ? "outline" : "default"} disabled={busy} onClick={() => void change(t.sku, itemName(t), !has)}>
                  {has ? "Take back" : "Give"}
                </Button>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
