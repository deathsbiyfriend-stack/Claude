"use client";
import { createContext, useContext } from "react";
import type { Viewer } from "@/lib/roles";

/** The signed-in player, as the server saw them when this page rendered. Null for guests. */
export type ClientViewer = Pick<Viewer, "id" | "username" | "role" | "coins" | "avatarUrl" | "settings">;

const ViewerContext = createContext<ClientViewer | null>(null);
export const ViewerProvider = ViewerContext.Provider;
export const useViewer = () => useContext(ViewerContext);
