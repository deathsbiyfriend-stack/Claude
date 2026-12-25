import { cn } from "@/lib/utils";

export function Coin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("size-4.5 shrink-0", className)} aria-hidden>
      <path d="M6 0h8l6 6v8l-6 6H6l-6-6V6Z" fill="#c98f00" />
      <path d="M6.6 1.6h6.8l5 5v6.8l-5 5H6.6l-5-5V6.6Z" fill="#ffc629" />
      <path d="M11.6 3.6 5.6 11h3.6l-1 5.6L14.4 9h-3.7Z" fill="#0b1437" />
    </svg>
  );
}
