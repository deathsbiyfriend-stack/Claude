import { Landmark, Megaphone, MessagesSquare, Swords, TriangleAlert, type LucideIcon } from "lucide-react";
import type { HappeningKind } from "@/lib/atlas/rules";

/** What each thing that can go on looks like, on the map and off it. */
export const SIGNS: Record<HappeningKind, LucideIcon> = { THREAD: MessagesSquare, BOSS: Swords, EVENT: Landmark, CRISIS: TriangleAlert, CUSTOM: Megaphone };
