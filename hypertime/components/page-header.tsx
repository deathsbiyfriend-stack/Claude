import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, children, actions, className }: { title: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end gap-x-8 gap-y-4 pt-10 pb-7", className)}>
      <div className="min-w-0 flex-1 basis-80">
        <h1 className="display text-5xl sm:text-6xl">{title}</h1>
        {children && <div className="mt-3 max-w-2xl text-lg leading-relaxed text-muted-foreground">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-md border-2 border-dashed border-input px-6 py-10">
      <p className="text-xl font-bold [font-stretch:84%]">{title}</p>
      {children && <p className="mt-1.5 max-w-xl text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const STATUS = {
  PENDING: { label: "Waiting for review", className: "bg-gold text-(--on-gold)" },
  DENIED: { label: "Needs changes", className: "bg-crimson text-white" },
  APPROVED: { label: "Approved", className: "bg-[#0f7a41] text-white" },
};
export function StatusTag({ status, label, className }: { status: keyof typeof STATUS; label?: string; className?: string }) {
  return <span className={cn("inline-flex h-6 w-fit items-center rounded-sm px-2 text-[0.8125rem] font-bold whitespace-nowrap", STATUS[status].className, className)}>{label ?? STATUS[status].label}</span>;
}
