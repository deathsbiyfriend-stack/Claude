import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Label } from "./ui/label";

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
