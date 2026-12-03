import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

export default defineTool({
  name: "app_info",
  title: "About Aadi FarmOS",
  description:
    "Returns a description of the Aadi FarmOS app: what it does, its main modules, and how its data is stored.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: () => ({
    content: [
      {
        type: "text",
        text: [
          "Aadi FarmOS is an offline-first Android/PWA app for small agriculture businesses.",
          "",
          "Modules: Farmers, Irrigation, Payments, Expenses, Labour attendance, Reports, Settings.",
          "Reports: 11 templates (Daily, Weekly, Monthly, Yearly, Farmer-wise, Village-wise, Irrigation, Payment, Expense, Labour, Outstanding Dues) with PDF, CSV and Print export — all 100% offline.",
          "",
          "Data storage: all business data is stored locally in the user's device (IndexedDB via Dexie). There is no shared cloud database, so this MCP server exposes only app metadata, not user records.",
        ].join("\n"),
      },
    ],
  }),
});
