import { z } from "zod";

/** Kinds of answer that both a card and the box around somebody's writing use. */
export const pick = <T extends Record<string, unknown>>(options: T) => z.enum(Object.keys(options) as [keyof T & string, ...(keyof T & string)[]]);
export const hex = z.string().trim().toLowerCase().regex(/^#[0-9a-f]{6}$/, "Colours look like #1a2b3c.");
const at = z.number().min(0).max(1);
export const shot = z.object({ picture: z.uuid().nullable(), x: at, y: at, zoom: z.number().min(1).max(4) });
export const PLAIN_SHOT = { picture: null, x: 0.5, y: 0.3, zoom: 1 };

export const FILLS = { solid: "Solid", fade: "Fade", diagonal: "Diagonal", glow: "Spotlight", split: "Split" } as const;
export const STRENGTHS = { soft: "Soft", normal: "Normal", strong: "Strong" } as const;
export const CORNERS = { square: "Square", soft: "Soft", round: "Round", cut: "Cut" } as const;
