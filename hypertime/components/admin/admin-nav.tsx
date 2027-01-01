import Link from "@/components/link";
import { cn } from "@/lib/utils";

export const ADMIN_TABS = [
  ["players", "Players"],
  ["announcements", "Announcements"],
  ["boards", "Boards"],
  ["factions", "Factions"],
  ["ranks", "Ranks"],
  ["shop", "Shop"],
  ["email", "Email"],
  ["discord", "Discord"],
  ["boosters", "Boosters"],
  ["phone", "Phone"],
  ["npcs", "NPCs"],
  ["scales", "Scales"],
  ["arenas", "Arenas"],
] as const;
/** Sections with a page of their own. */
const PAGES = [["eras", "Eras", "/admin/timeline/eras"]] as const;

export function AdminNav({ here }: { here: string }) {
  return (
    <nav aria-label="Admin sections" className="mb-8 flex gap-x-1 overflow-x-auto border-b">
      {[...ADMIN_TABS.map(([value, label]) => [value, label, `/admin?tab=${value}`] as const), ...PAGES].map(([value, label, href]) => (
        <Link
          key={value}
          href={href}
          aria-current={value === here ? "page" : undefined}
          className={cn("-mb-px border-b-3 border-transparent px-4 py-2.5 font-bold whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset", value === here && "border-gold text-foreground")}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
