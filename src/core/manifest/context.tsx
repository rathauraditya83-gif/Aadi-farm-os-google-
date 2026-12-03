/**
 * Aadi OS — Active-vertical React context.
 *
 * Provides the currently-selected VerticalManifest to the component tree.
 * Defaults to Agriculture so nothing breaks before onboarding is wired up.
 */

import { createContext, useContext, type ReactNode } from "react";
import type { VerticalManifest } from "./types";
import { agricultureManifest } from "@/verticals/agriculture/manifest";

const ActiveVerticalContext = createContext<VerticalManifest>(agricultureManifest);

export function ActiveVerticalProvider({
  manifest,
  children,
}: {
  manifest?: VerticalManifest;
  children: ReactNode;
}) {
  return (
    <ActiveVerticalContext.Provider value={manifest ?? agricultureManifest}>
      {children}
    </ActiveVerticalContext.Provider>
  );
}

export function useActiveVertical(): VerticalManifest {
  return useContext(ActiveVerticalContext);
}
