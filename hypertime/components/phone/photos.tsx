"use client";
import { useState } from "react";
import type { Picture } from "@/lib/phone/view";
import { Ago, Bar, Body, Empty, Lightbox, More, Pill, Shot, Trouble, Waiting } from "./bits";
import { useData, usePhone } from "./use-phone";

type Photo = Picture & { postId: string; text: string; at: string };

export function Photos() {
  const { store, go } = usePhone();
  const { data, error, reload } = useData<{ photos: Photo[]; more: boolean }>("photos");
  const [at, setAt] = useState<number | null>(null);
  const shown = at === null ? undefined : data?.photos[at];
  return (
    <>
      <Bar title="Photos" big sub={data?.photos.length ? "Everything this character has posted" : undefined} />
      <Body>
        {error ? (
          <Trouble text={error} again={() => void reload()} />
        ) : !data ? (
          <Waiting />
        ) : data.photos.length === 0 ? (
          <Empty title="No photos yet. Post one from Pulse.">
            <Pill solid onClick={() => go("/phone/pulse/compose")}>
              Open Pulse
            </Pill>
          </Empty>
        ) : (
          <>
            <ul className="ph-grid">
              {data.photos.map((p, i) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setAt(i)} aria-label={p.alt ? `Open: ${p.alt}` : `Open picture ${i + 1}`}>
                    <Shot picture={p} sizes="140px" />
                  </button>
                </li>
              ))}
            </ul>
            <More on={data.more} load={() => store.more("photos", "photos")} />
          </>
        )}
      </Body>
      <Lightbox
        pictures={data?.photos ?? []}
        at={at}
        onClose={() => setAt(null)}
        onMove={setAt}
        foot={
          shown && (
            <div className="flex items-end gap-[1em]">
              <p className="line-clamp-4 min-w-0 flex-1">
                {shown.text || shown.alt || "Without a word"} <Ago at={shown.at} className="text-white/70" />
              </p>
              <Pill onClick={() => go(`/phone/pulse/${shown.postId}`)}>Open the post</Pill>
            </div>
          )
        }
      />
    </>
  );
}
