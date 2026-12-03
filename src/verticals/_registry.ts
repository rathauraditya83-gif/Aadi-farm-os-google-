/**
 * Aadi OS — Vertical registry.
 *
 * Central lookup for every business vertical the platform supports. Only
 * Agriculture is fully implemented in this phase; the rest are stubs marked
 * `status: 'coming_soon'` so the onboarding picker can render them as
 * disabled cards.
 */

import type { VerticalId, VerticalManifest } from "@/core/manifest/types";
import { agricultureManifest } from "./agriculture/manifest";

function stub(
  id: VerticalId,
  name: string,
  tagline: string,
  iconName: string,
): VerticalManifest {
  return {
    id,
    name,
    tagline,
    status: "coming_soon",
    iconName,
    modules: {},
    navigation: [],
  };
}

export const VERTICALS: Record<VerticalId, VerticalManifest> = {
  agriculture: agricultureManifest,
  kirana: stub("kirana", "Kirana Store", "Retail grocery, billing and khata.", "Store"),
  medical: stub("medical", "Medical Store", "Pharmacy sales, batch and expiry.", "Pill"),
  restaurant: stub("restaurant", "Restaurant", "Orders, tables and KOTs.", "UtensilsCrossed"),
  dairy: stub("dairy", "Dairy", "Milk collection, fat/SNF and payouts.", "Milk"),
  poultry: stub("poultry", "Poultry", "Flock, feed and mortality tracking.", "Egg"),
  hardware: stub("hardware", "Hardware", "Building material sales and stock.", "Wrench"),
  workshop: stub("workshop", "Workshop", "Repair jobs, parts and labour.", "Hammer"),
  salon: stub("salon", "Salon", "Appointments, services and staff.", "Scissors"),
  gym: stub("gym", "Gym", "Members, plans and attendance.", "Dumbbell"),
  school: stub("school", "School / Tuition", "Students, fees and attendance.", "GraduationCap"),
  distributor: stub("distributor", "Distributor", "Orders, dispatch and party ledgers.", "Truck"),
  custom: stub("custom", "Custom Business", "Start from a blank template.", "LayoutGrid"),
};

export function getVertical(id: VerticalId): VerticalManifest {
  return VERTICALS[id] ?? agricultureManifest;
}

export function listVerticals(): VerticalManifest[] {
  return Object.values(VERTICALS);
}
