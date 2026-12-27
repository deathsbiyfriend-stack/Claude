"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/client";

/** What this character wears in this thread. It changes right away, on everything they said here. */
export function LookPicker({ threadId, characterId, looks, chosen }: { threadId: string; characterId: string; looks: { id: string; name: string }[]; chosen: string }) {
  const router = useRouter();
  const [value, setValue] = useState(chosen);
  const wear = async (lookId: string) => {
    const before = value;
    setValue(lookId);
    try {
      await api(`/api/threads/${threadId}/look`, { method: "PUT", json: { characterId, lookId } });
      router.refresh();
    } catch (e) {
      setValue(before);
      toast.error(errorMessage(e));
    }
  };
  return (
    <fieldset>
      <legend className="mb-2 font-bold">Look in this thread</legend>
      <div className="flex flex-wrap gap-2">
        {looks.map((l) => (
          <label key={l.id} className="flex min-h-10 cursor-pointer items-center rounded-md border border-input px-4 font-semibold hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
            <input type="radio" name="look" className="sr-only" checked={value === l.id} onChange={() => void wear(l.id)} />
            {l.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
