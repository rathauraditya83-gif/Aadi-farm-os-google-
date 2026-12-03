import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

const TEMPLATES: Array<{ id: string; title: string; description: string }> = [
  { id: "daily", title: "Daily Report", description: "Transactions and totals for a single day." },
  { id: "weekly", title: "Weekly Report", description: "Rolling 7-day summary with per-day breakdown." },
  { id: "monthly", title: "Monthly Report", description: "Month-to-date totals grouped by module." },
  { id: "yearly", title: "Yearly Report", description: "Financial-year summary with monthly totals." },
  { id: "farmer-wise", title: "Farmer-wise Report", description: "Totals and outstanding dues grouped by farmer." },
  { id: "village-wise", title: "Village-wise Report", description: "Totals and dues grouped by village." },
  { id: "irrigation", title: "Irrigation Ledger", description: "All irrigation entries in the selected period." },
  { id: "payment", title: "Payment Ledger", description: "All payments in the selected period." },
  { id: "expense", title: "Expense Ledger", description: "All expenses in the selected period." },
  { id: "labour", title: "Labour Ledger", description: "Worker attendance in the selected period." },
  { id: "outstanding-dues", title: "Outstanding Dues", description: "Farmers with a positive due balance, sorted descending." },
];

export default defineTool({
  name: "list_report_templates",
  title: "List report templates",
  description: "Lists the 11 report templates Aadi FarmOS can generate offline (PDF, CSV, Print).",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: () => ({
    content: [
      {
        type: "text",
        text: TEMPLATES.map((t) => `- ${t.title} (${t.id}): ${t.description}`).join("\n"),
      },
    ],
    structuredContent: { templates: TEMPLATES },
  }),
});
