/**
 * Aadi OS — Vertical Manifest types.
 *
 * A manifest is the ENTIRE contract between a business vertical and the core.
 * It carries labels, iconography, enabled modules, field definitions, and
 * report templates. NO business logic lives here — that stays in the core.
 */

import type { ComponentType } from "react";
import type { CoreRepositories } from "../repositories/interfaces";
import type { PaymentMethod } from "../domain";

export type VerticalId =
  | "agriculture"
  | "kirana"
  | "medical"
  | "restaurant"
  | "dairy"
  | "poultry"
  | "hardware"
  | "workshop"
  | "salon"
  | "gym"
  | "school"
  | "distributor"
  | "custom";

export type VerticalStatus = "available" | "coming_soon";

export interface FieldDef {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "phone" | "select" | "textarea" | "photo";
  required?: boolean;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  /** Where to store: on the entity's typed field, or inside `attributes`. */
  storage: "field" | "attribute";
}

export interface EntityModule {
  /** Singular label — "Farmer", "Customer", "Patient". */
  label: string;
  /** Plural label — "Farmers", "Customers", "Patients". */
  pluralLabel: string;
  fields: FieldDef[];
}

export interface TransactionModule extends EntityModule {
  /** Kind discriminator written into Transaction.kind. */
  kind: string;
  /** Verb for the primary action ("Add Irrigation", "New Sale"). */
  actionLabel: string;
  /** Unit noun for `quantity` — "bigha", "kg", "hour". */
  quantityUnit: string;
}

export interface NavItem {
  to: string;
  label: string;
  iconName: string;
}

export interface ReportTemplateRef {
  id: string;
  name: string;
  description: string;
}

export interface VerticalManifest {
  id: VerticalId;
  name: string;
  tagline: string;
  status: VerticalStatus;
  iconName: string;
  /** Optional theme token overrides — applied via CSS custom properties. */
  theme?: Record<string, string>;
  modules: {
    parties?: EntityModule;
    items?: EntityModule;
    transactions?: TransactionModule;
    payments?: { methods: PaymentMethod[] };
    expenses?: { categories: string[] };
    attendance?: { enabled: boolean };
    inventory?: { enabled: boolean };
    documents?: { enabled: boolean };
    reports?: ReportTemplateRef[];
  };
  navigation: NavItem[];
  /** Factory that returns repositories bound to this vertical's storage. */
  buildRepositories?: () => CoreRepositories;
  /** Optional splash/onboarding component (rarely needed). */
  SplashComponent?: ComponentType;
}
