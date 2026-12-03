import { defineMcp } from "@lovable.dev/mcp-js";
import appInfoTool from "./tools/app-info";
import listReportTemplatesTool from "./tools/list-report-templates";

export default defineMcp({
  name: "aadi-farmos-mcp",
  title: "Aadi FarmOS MCP",
  version: "0.1.0",
  instructions:
    "Read-only metadata about the Aadi FarmOS app. All farmer, irrigation, payment, expense and labour records are stored on-device (IndexedDB) and are not accessible via this server; use these tools to answer questions about what the app does and which reports it can generate.",
  tools: [appInfoTool, listReportTemplatesTool],
});
