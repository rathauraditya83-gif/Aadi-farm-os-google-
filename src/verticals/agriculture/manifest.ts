/**
 * Aadi OS — Agriculture Vertical Manifest.
 *
 * Reproduces the labels, modules, and reports that Aadi FarmOS ships today.
 * Repositories are wired later via a pass-through adapter over the existing
 * Dexie tables (`farmers`, `motors`, `irrigations`, `payments`, …). Adding
 * this manifest does not change any current behavior — routes and components
 * still read the legacy stores directly until they are migrated to
 * `useRepos()`.
 */

import type { VerticalManifest } from "@/core/manifest/types";
import { TEMPLATES as REPORT_TEMPLATES, type TemplateMeta } from "@/lib/reports/templates";

export const agricultureManifest: VerticalManifest = {
  id: "agriculture",
  name: "Agriculture",
  tagline: "Irrigation, farmers, motors, labour and expenses.",
  status: "available",
  iconName: "Sprout",
  modules: {
    parties: {
      label: "Farmer",
      pluralLabel: "Farmers",
      fields: [
        { key: "name", label: "Name", type: "text", required: true, storage: "field" },
        { key: "phone", label: "Phone", type: "phone", storage: "field" },
        { key: "groupId", label: "Village", type: "select", storage: "field" },
        { key: "address", label: "Address", type: "text", storage: "field" },
        { key: "fatherName", label: "Father's name", type: "text", storage: "attribute" },
        { key: "ratePerBigha", label: "Rate per bigha", type: "number", storage: "attribute" },
        { key: "openingBalance", label: "Opening balance", type: "number", storage: "field" },
        { key: "photo", label: "Photo", type: "photo", storage: "field" },
        { key: "notes", label: "Notes", type: "textarea", storage: "field" },
      ],
    },
    items: {
      label: "Motor",
      pluralLabel: "Motors",
      fields: [
        { key: "name", label: "Name", type: "text", required: true, storage: "field" },
        { key: "groupId", label: "Village", type: "select", storage: "field" },
        {
          key: "powerSource",
          label: "Power source",
          type: "select",
          storage: "attribute",
          options: [
            { value: "electric", label: "Electric" },
            { value: "diesel", label: "Diesel" },
            { value: "solar", label: "Solar" },
          ],
        },
        { key: "hp", label: "Horsepower", type: "number", storage: "attribute" },
        { key: "rate", label: "Rate per bigha", type: "number", storage: "field" },
      ],
    },
    transactions: {
      kind: "irrigation",
      label: "Irrigation",
      pluralLabel: "Irrigations",
      actionLabel: "Add Irrigation",
      quantityUnit: "bigha",
      fields: [
        { key: "entryDate", label: "Date", type: "date", required: true, storage: "field" },
        { key: "partyId", label: "Farmer", type: "select", required: true, storage: "field" },
        { key: "itemId", label: "Motor", type: "select", storage: "field" },
        { key: "quantity", label: "Bigha", type: "number", required: true, storage: "field" },
        { key: "rateSnapshot", label: "Rate per bigha", type: "number", required: true, storage: "field" },
        { key: "durationMinutes", label: "Duration (minutes)", type: "number", storage: "attribute" },
        { key: "remarks", label: "Remarks", type: "textarea", storage: "field" },
      ],
    },
    payments: {
      methods: ["cash", "upi", "bank", "cheque", "other"],
    },
    expenses: {
      categories: [
        "diesel",
        "electricity",
        "repair",
        "seeds",
        "fertilizer",
        "transport",
        "labour",
        "other",
      ],
    },
    attendance: { enabled: true },
    inventory: { enabled: false },
    documents: { enabled: false },
    reports: REPORT_TEMPLATES.map((t: TemplateMeta) => ({
      id: t.id,
      name: t.title,
      description: t.description,
    })),
  },
  navigation: [
    { to: "/", label: "Home", iconName: "Home" },
    { to: "/farmers", label: "Farmers", iconName: "Users" },
    { to: "/irrigation", label: "Irrigation", iconName: "Droplets" },
    { to: "/reports", label: "Reports", iconName: "BarChart3" },
    { to: "/more", label: "More", iconName: "MoreHorizontal" },
  ],
};
