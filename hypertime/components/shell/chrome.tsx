"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The header, the footer and whatever else belongs to the forum. The phone has the screen to itself. */
export function Chrome({ children }: { children: ReactNode }) {
  return usePathname().startsWith("/phone") ? null : children;
}
