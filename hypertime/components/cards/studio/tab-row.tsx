import type { ReactNode } from "react";

/** Keeps a long row of tabs on one line, and lets it slide on a phone. */
export const TabRow = ({ children }: { children: ReactNode }) => <div className="-mx-4 [scrollbar-width:none] overflow-x-auto px-4 pb-1.5 sm:mx-0 sm:px-0">{children}</div>;
