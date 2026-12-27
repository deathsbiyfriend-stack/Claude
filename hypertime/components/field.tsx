import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Label } from "./ui/label";

/** For a plain list to choose from, which phones show in their own way. */
export const selectClass = "h-10 w-full rounded-md border border-input bg-field px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

/** Label, control, then either the problem or the hint. Pass the same id to the control. */
export function Field({ id, label, hint, error, children, className }: { id: string; label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-base font-bold">
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-note`} className="text-sm font-semibold text-destructive" role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-note`} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-md border border-crimson bg-crimson/12 px-4 py-3 font-semibold">
      {children}
    </p>
  );
}
