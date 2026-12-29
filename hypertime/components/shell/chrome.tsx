"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The header, the footer and whatever else belongs to the forum. The phone has the screen to itself, and so does a comic somebody is reading. */
export function Chrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  return path.startsWith("/phone") || /^\/comics\/.+\/read$/.test(path) ? null : children;
}
