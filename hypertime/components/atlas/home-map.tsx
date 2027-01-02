import Link from "@/components/link";
import type { Skin } from "@/lib/atlas/skins";
import type { Glance } from "@/lib/atlas/view";
import { MiniMap } from "./mini-map";

/** Everybody's lights on the map of Earth, on the home page. */
export function HomeMap({ glance, skin }: { glance: Glance; skin?: Skin }) {
  const busy = glance.lights.slice(0, 3);
  return (
    <section data-testid="home-atlas">
      <h2 className="mb-3 text-2xl">
        <Link href="/maps" className="hover:underline">
          The Atlas
        </Link>
      </h2>
      <div className="overflow-hidden rounded-md bg-card">
        <Link href="/maps" className="block outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset" aria-label="Open the Atlas">
          <MiniMap world={glance.world} lights={glance.lights} skin={skin} className="h-42 rounded-none border-0" />
        </Link>
        {busy.length > 0 ? (
          <ul className="divide-y">
            {busy.map((p) => (
              <li key={p.id}>
                <Link href={p.href} className="flex items-baseline justify-between gap-3 px-4 py-2 outline-none hover:bg-accent focus-visible:bg-accent">
                  <span className="min-w-0 truncate font-bold">{p.name}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    <span className="num">{p.people}</span> {p.people === 1 ? "person" : "people"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-muted-foreground">Not one light on the map yet.</p>
        )}
      </div>
    </section>
  );
}
