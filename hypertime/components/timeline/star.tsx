/** The mark of a Fixed Point. */
export function Star({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path d="M32 2 37.6 23.2 56.7 15 44.5 32 56.7 49 37.6 40.8 32 62 26.4 40.8 7.3 49 19.5 32 7.3 15 26.4 23.2Z" fill="currentColor" />
      <circle cx="32" cy="32" r="4.5" fill="var(--background)" />
    </svg>
  );
}
