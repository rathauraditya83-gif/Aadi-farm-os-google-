import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Calendar,
  ChevronRight,
  Droplets,
  FileText,
  Filter,
  MessageCircle,
  Printer,
  Share2,
  Sheet,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ChartSkeleton, StatGridSkeleton } from "@/components/feedback/Skeletons";
import { formatINR, formatDateShort } from "@/lib/format";
import { getCurrentMonthKey, monthKeyToRange } from "@/lib/milk-ledger";
import {
  applyFilters,
  baakiMazdooriAnalytics,
  bucketByDay,
  bucketByMonth,
  computeKpis,
  farmerAnalytics,
  labourCostBySite,
  labourCostByWorkType,
  motorUsage,
  resolveRange,
  useRawDataset,
  villageRevenue,
  workerAnalytics,
  type RangePreset,
  type ReportFilters,
} from "@/lib/reports/analytics";
import { buildReport, defaultRangeFor, TEMPLATES, type ReportId } from "@/lib/reports/templates";
import { exportCSV, exportPDF, printReport } from "@/lib/reports/export";
import {
  buildBaakiMazdooriShareText,
  shareOnWhatsAppText,
  shareText,
} from "@/lib/sharing";
import type { LucideIcon } from "lucide-react";

export const Route = createFileRoute("/_app/reports")({
  head: () => ({
    meta: [
      { title: "Reports — Aadi FarmOS" },
      { name: "description", content: "Live business intelligence for your farm." },
    ],
  }),
  component: ReportsPage,
});

type Tab = "reports" | "overview" | "farmers" | "irrigation" | "labour";

const PALETTE = {
  primary: "#A8512E",
  primarySoft: "#EFD8C6",
  olive: "#7C8A52",
  oliveSoft: "#DDE3C7",
  gold: "#B8893A",
  goldSoft: "#EFDCB4",
  ink: "#2A211A",
  inkMuted: "#7A6E62",
  cream: "#F3EADA",
};

function ReportsPage() {
  const raw = useRawDataset();
  const [tab, setTab] = useState<Tab>("reports");
  const [preset, setPreset] = useState<RangePreset>("this-month");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [villageId, setVillageId] = useState<string>("");
  const [farmerId, setFarmerId] = useState<string>("");
  const [motorId, setMotorId] = useState<string>("");
  const [workerId, setWorkerId] = useState<string>("");

  const range = useMemo(() => {
    if (preset === "custom" && customFrom && customTo) {
      return resolveRange("custom", {
        from: new Date(customFrom).getTime(),
        to: new Date(customTo).getTime(),
      });
    }
    return resolveRange(preset === "custom" ? "this-month" : preset);
  }, [preset, customFrom, customTo]);

  const filters: ReportFilters = useMemo(
    () => ({
      range,
      villageId: villageId || undefined,
      farmerId: farmerId || undefined,
      motorId: motorId || undefined,
      workerId: workerId || undefined,
    }),
    [range, villageId, farmerId, motorId, workerId],
  );

  if (!raw) {
    return (
      <>
        <AppHeader title="Reports" subtitle="Business intelligence" />
        <div className="space-y-4 px-4 py-4">
          <StatGridSkeleton count={6} />
          <ChartSkeleton height={200} />
          <ChartSkeleton height={180} />
        </div>
      </>
    );
  }

  const scoped = applyFilters(raw, filters);
  const kpis = computeKpis(raw);
  const dayBuckets = bucketByDay(range, scoped.payments, scoped.expenses, scoped.irrigations, scoped.attendance);
  const monthBuckets = bucketByMonth(6, raw.payments, raw.expenses, raw.irrigations, raw.attendance);
  const farmers = farmerAnalytics(raw);
  const villages = villageRevenue(raw, farmers);
  const motors = motorUsage(raw, scoped.irrigations);

  // Farmer growth cumulative
  const farmerGrowth = (() => {
    const sorted = [...raw.farmers].sort((a, b) => a.createdAt - b.createdAt);
    const buckets = new Map<string, number>();
    for (const f of sorted) {
      const d = new Date(f.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    let cum = 0;
    return [...buckets.entries()].slice(-6).map(([k, v]) => {
      cum += v;
      return { key: k.slice(5), farmers: cum, added: v };
    });
  })();

  const exportPdfNow = () => {
    exportPDF(
      {
        title: `${range.label} Report`,
        subtitle: `Generated for ${range.label.toLowerCase()} · ${formatDateShort(range.from)} — ${formatDateShort(range.to)}`,
        kpis,
        sections: [
          {
            heading: "Top farmers by revenue",
            columns: ["Farmer", "Billed", "Paid", "Due", "Runs"],
            rows: farmers
              .slice()
              .sort((a, b) => b.totalPaid - a.totalPaid)
              .slice(0, 15)
              .map((f) => [f.name, formatINR(f.totalBilled), formatINR(f.totalPaid), formatINR(f.currentDue), f.totalIrrigations]),
          },
          {
            heading: "Village revenue",
            columns: ["Village", "Farmers", "Revenue", "Due"],
            rows: villages.map((v) => [v.name, v.farmerCount, formatINR(v.revenue), formatINR(v.due)]),
          },
          {
            heading: "Motor usage",
            columns: ["Motor", "Runs", "Bigha", "Revenue"],
            rows: motors.map((m) => [m.name, m.runs, m.bigha.toFixed(2), formatINR(m.revenue)]),
          },
        ],
      },
      `aadi-farmos-report-${Date.now()}.pdf`,
    );
  };

  const exportCsvNow = () => {
    exportCSV(
      farmers.map((f) => ({
        Farmer: f.name,
        Billed: f.totalBilled,
        Paid: f.totalPaid,
        Due: f.currentDue,
        Irrigations: f.totalIrrigations,
        LastIrrigation: f.lastIrrigationAt ? new Date(f.lastIrrigationAt).toISOString() : "",
      })),
      `aadi-farmos-farmers-${Date.now()}.csv`,
    );
  };


  const clearFilters = () => {
    setVillageId("");
    setFarmerId("");
    setMotorId("");
    setWorkerId("");
  };

  const activeFilterCount =
    (villageId ? 1 : 0) + (farmerId ? 1 : 0) + (motorId ? 1 : 0) + (workerId ? 1 : 0);

  return (
    <div className="pb-10 print:pb-0">
      <AppHeader title="Reports" subtitle={range.label} />

      {/* Range chips */}
      <div className="no-print px-4">
        <div className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
          {(
            [
              ["today", "Today"],
              ["yesterday", "Yesterday"],
              ["this-week", "Week"],
              ["this-month", "Month"],
              ["last-month", "Last month"],
              ["quarter", "Quarter"],
              ["year", "Year"],
              ["custom", "Custom"],
            ] as [RangePreset, string][]
          ).map(([p, label]) => (
            <button
              key={p}
              onClick={() => setPreset(p)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                preset === p
                  ? "bg-primary text-primary-foreground shadow-card"
                  : "bg-surface text-ink-muted ring-1 ring-border"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === "custom" ? (
          <div className="mt-2 flex items-center gap-2 rounded-2xl bg-surface p-3 ring-1 ring-border">
            <Calendar className="h-4 w-4 text-ink-muted" />
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="flex-1 bg-transparent text-sm text-ink outline-none"
            />
            <span className="text-ink-muted">→</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="flex-1 bg-transparent text-sm text-ink outline-none"
            />
          </div>
        ) : null}

        {/* Filter + export toolbar */}
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={() => setFiltersOpen((v) => !v)}
            className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink shadow-card ring-1 ring-border"
          >
            <Filter className="h-3.5 w-3.5" />
            Filters {activeFilterCount ? `· ${activeFilterCount}` : ""}
          </button>
          <div className="ml-auto flex items-center gap-2">
            <IconAction onClick={exportPdfNow} icon={FileText} label="PDF" />
            <IconAction onClick={exportCsvNow} icon={Sheet} label="CSV" />
            
            <IconAction onClick={printReport} icon={Printer} label="Print" />
          </div>
        </div>

        {filtersOpen ? (
          <div className="mt-2 space-y-2 rounded-2xl bg-surface p-3 ring-1 ring-border">
            <FilterSelect
              label="Village"
              value={villageId}
              onChange={setVillageId}
              options={raw.villages.map((v) => ({ value: v.id, label: v.name }))}
            />
            <FilterSelect
              label="Farmer"
              value={farmerId}
              onChange={setFarmerId}
              options={raw.farmers.map((f) => ({ value: f.id, label: f.name }))}
            />
            <FilterSelect
              label="Motor"
              value={motorId}
              onChange={setMotorId}
              options={raw.motors.map((m) => ({ value: m.id, label: m.name }))}
            />
            <FilterSelect
              label="Worker"
              value={workerId}
              onChange={setWorkerId}
              options={raw.workers.map((w) => ({ value: w.id, label: w.name }))}
            />
            {activeFilterCount > 0 ? (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-primary"
              >
                <X className="h-3 w-3" /> Clear all
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Tabs */}
      <div className="no-print mt-4 px-4">
        <div className="grid grid-cols-5 gap-1 rounded-2xl bg-surface p-1 ring-1 ring-border">
          {(
            [
              ["reports", "Reports"],
              ["overview", "Charts"],
              ["farmers", "Farmers"],
              ["irrigation", "Paani"],
              ["labour", "Labour"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-xl py-2 text-[11px] font-bold uppercase tracking-wider transition ${
                tab === t ? "bg-primary text-primary-foreground shadow-card" : "text-ink-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 space-y-6 px-4">
        {tab === "reports" ? <ReportsCatalog raw={raw} /> : null}
        {tab === "overview" ? (
          <OverviewTab kpis={kpis} dayBuckets={dayBuckets} monthBuckets={monthBuckets} farmerGrowth={farmerGrowth} />
        ) : null}
        {tab === "farmers" ? (
          <FarmersTab farmers={farmers} villages={villages} />
        ) : null}
        {tab === "irrigation" ? (
          <IrrigationTab motors={motors} dayBuckets={dayBuckets} monthBuckets={monthBuckets} scopedIrrigations={scoped.irrigations} />
        ) : null}
        {tab === "labour" ? (
          <LabourTab
            raw={raw}
            range={range}
            workerId={workerId || undefined}
            dayBuckets={dayBuckets}
          />
        ) : null}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Reports catalog — 11 professional templates, all offline
// ─────────────────────────────────────────────────────────────────────────────
function ReportsCatalog({ raw }: { raw: ReturnType<typeof useRawDataset> extends infer T ? Exclude<T, undefined> : never }) {
  const [openId, setOpenId] = useState<ReportId | null>(null);

  return (
    <>
      <section className="rounded-3xl bg-gradient-ink p-5 text-primary-foreground shadow-elevated">
        <p className="text-[10px] font-bold uppercase tracking-widest opacity-70">Professional reports</p>
        <p className="mt-1 font-display text-xl font-extrabold">Export, print or share</p>
        <p className="mt-1 text-sm opacity-90">
          Every report is generated from your live records. PDF, CSV and print are all offline.
        </p>
      </section>

      <ul className="space-y-2.5">
        {TEMPLATES.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => setOpenId(t.id)}
              className="flex w-full items-center gap-3 rounded-3xl bg-surface p-4 text-left shadow-card ring-1 ring-border/40 transition active:scale-[0.99]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-clay-soft text-primary">
                <FileText className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-base font-extrabold text-ink">{t.title}</span>
                <span className="mt-0.5 block truncate text-xs text-ink-muted">{t.description}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
            </button>
          </li>
        ))}
      </ul>

      {openId ? (
        <ReportPreview id={openId} raw={raw} onClose={() => setOpenId(null)} />
      ) : null}
    </>
  );
}

function ReportPreview({
  id,
  raw,
  onClose,
}: {
  id: ReportId;
  raw: NonNullable<ReturnType<typeof useRawDataset>>;
  onClose: () => void;
}) {
  const [preset, setPreset] = useState<RangePreset>(
    (TEMPLATES.find((t) => t.id === id)?.defaultPreset ?? "this-month") as RangePreset,
  );
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const range = useMemo(() => {
    if (preset === "custom" && customFrom && customTo) {
      return resolveRange("custom", {
        from: new Date(customFrom).getTime(),
        to: new Date(customTo).getTime(),
      });
    }
    return preset === "custom" ? defaultRangeFor(id) : resolveRange(preset);
  }, [preset, customFrom, customTo, id]);

  const report = useMemo(() => buildReport(id, raw, range), [id, raw, range]);
  const kpis = useMemo(() => computeKpis(raw), [raw]);
  const primary = report.sections[report.sections.length - 1];
  const totalRows = report.sections.reduce((s, sec) => s + sec.rows.length, 0);

  const doPdf = () =>
    exportPDF(
      { title: report.title, subtitle: report.subtitle, kpis, sections: report.sections },
      `${report.id}-${Date.now()}.pdf`,
    );
  const doCsv = () => exportCSV(report.csvRows, `${report.id}-${Date.now()}.csv`);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-sm print:static print:bg-transparent print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-label={report.title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[32px] bg-background p-5 shadow-elevated print:max-h-none print:w-full print:max-w-none print:rounded-none print:p-0"
      >
        <div className="no-print mb-3 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">Report</p>
            <p className="truncate font-display text-lg font-extrabold text-ink">{report.title}</p>
          </div>
          <button
            type="button"
            aria-label="Close report"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-surface shadow-card ring-1 ring-border"
          >
            <X className="h-4 w-4 text-ink" />
          </button>
        </div>

        <div className="no-print scrollbar-hide -mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
          {(
            [
              ["today", "Today"],
              ["yesterday", "Yesterday"],
              ["this-week", "Week"],
              ["this-month", "Month"],
              ["last-month", "Last mo"],
              ["quarter", "Quarter"],
              ["year", "Year"],
              ["custom", "Custom"],
            ] as [RangePreset, string][]
          ).map(([p, label]) => (
            <button
              key={p}
              onClick={() => setPreset(p)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                preset === p
                  ? "bg-primary text-primary-foreground shadow-card"
                  : "bg-surface text-ink-muted ring-1 ring-border"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === "custom" ? (
          <div className="no-print mb-3 flex items-center gap-2 rounded-2xl bg-surface p-3 ring-1 ring-border">
            <Calendar className="h-4 w-4 text-ink-muted" />
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="flex-1 bg-transparent text-sm text-ink outline-none"
              aria-label="From date"
            />
            <span className="text-ink-muted">→</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="flex-1 bg-transparent text-sm text-ink outline-none"
              aria-label="To date"
            />
          </div>
        ) : null}

        <div className="no-print mb-4 flex items-center gap-2">
          <IconAction onClick={doPdf} icon={FileText} label="PDF" />
          <IconAction onClick={doCsv} icon={Sheet} label="CSV" />
          <IconAction onClick={printReport} icon={Printer} label="Print" />
          <span className="ml-auto text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            {totalRows} rows
          </span>
        </div>

        <div className="rounded-2xl bg-surface p-4 ring-1 ring-border/40 print:rounded-none print:bg-white print:ring-0">
          <p className="font-display text-lg font-extrabold text-ink">{report.title}</p>
          <p className="mt-0.5 text-xs text-ink-muted">{report.subtitle}</p>

          {report.sections.map((section) => (
            <div key={section.heading} className="mt-5">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-primary">
                {section.heading}
              </p>
              {section.rows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-ink-muted">
                  No records in this range.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl ring-1 ring-border/60">
                  <table className="w-full min-w-full text-left text-xs">
                    <thead className="bg-ink text-primary-foreground">
                      <tr>
                        {section.columns.map((c) => (
                          <th key={c} className="whitespace-nowrap px-3 py-2 font-bold uppercase tracking-wider">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.rows.slice(0, 200).map((row, i) => (
                        <tr key={i} className={i % 2 === 0 ? "bg-surface" : "bg-background"}>
                          {row.map((cell, j) => (
                            <td key={j} className="whitespace-nowrap px-3 py-2 text-ink">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {section.rows.length > 200 ? (
                    <p className="bg-surface px-3 py-2 text-[11px] text-ink-muted">
                      Preview limited to first 200 rows · full data is included in PDF and CSV exports.
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          ))}

          {primary && primary.rows.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon={FileText}
                title="Nothing to show yet"
                description="Add records within the selected date range to generate this report."
                tone="ink"
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Overview
// ─────────────────────────────────────────────────────────────────────────────
function OverviewTab({
  kpis,
  dayBuckets,
  monthBuckets,
  farmerGrowth,
}: {
  kpis: ReturnType<typeof computeKpis>;
  dayBuckets: ReturnType<typeof bucketByDay>;
  monthBuckets: ReturnType<typeof bucketByMonth>;
  farmerGrowth: { key: string; farmers: number; added: number }[];
}) {
  return (
    <>
      <section className="grid grid-cols-2 gap-3">
        <KpiCard label="Today income" value={formatINR(kpis.todayIncome)} icon={ArrowUpRight} tone="olive" />
        <KpiCard label="Today expense" value={formatINR(kpis.todayExpense)} icon={ArrowDownRight} tone="primary" />
        <KpiCard label="Today profit" value={formatINR(kpis.todayProfit)} icon={Sparkles} tone={kpis.todayProfit >= 0 ? "gold" : "primary"} />
        <KpiCard label="Month income" value={formatINR(kpis.monthIncome)} icon={TrendingUp} tone="olive" />
        <KpiCard label="Month expense" value={formatINR(kpis.monthExpense)} icon={Wallet} tone="primary" />
        <KpiCard label="Month profit" value={formatINR(kpis.monthProfit)} icon={Banknote} tone={kpis.monthProfit >= 0 ? "gold" : "primary"} />
        <KpiCard label="Farmer dues" value={formatINR(kpis.outstandingFarmerDues)} icon={Users} tone="primary" />
        <KpiCard label="Labour pending" value={formatINR(kpis.outstandingLabourSalary)} icon={Wrench} tone="primary" />
        <KpiCard label="Running works" value={String(kpis.runningWorks)} icon={Activity} tone="olive" />
        <KpiCard label="Completed" value={String(kpis.completedWorks)} icon={Droplets} tone="gold" />
      </section>

      <ChartCard title="Income vs expense" subtitle="Selected range">
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={dayBuckets} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="gInc" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE.olive} stopOpacity={0.5} />
                <stop offset="100%" stopColor={PALETTE.olive} stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE.primary} stopOpacity={0.4} />
                <stop offset="100%" stopColor={PALETTE.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} vertical={false} />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={40} />
            <Tooltip content={<TooltipINR />} />
            <Area type="monotone" dataKey="income" stroke={PALETTE.olive} strokeWidth={2} fill="url(#gInc)" />
            <Area type="monotone" dataKey="expense" stroke={PALETTE.primary} strokeWidth={2} fill="url(#gExp)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Profit trend" subtitle="Cash flow after expenses">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={dayBuckets} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} vertical={false} />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={40} />
            <Tooltip content={<TooltipINR />} />
            <Line type="monotone" dataKey="profit" stroke={PALETTE.gold} strokeWidth={3} dot={false} isAnimationActive />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Monthly comparison" subtitle="Last 6 months">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={monthBuckets} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} vertical={false} />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={40} />
            <Tooltip content={<TooltipINR />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="income" fill={PALETTE.olive} radius={[6, 6, 0, 0]} />
            <Bar dataKey="expense" fill={PALETTE.primary} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Farmer growth" subtitle="Cumulative onboarded">
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={farmerGrowth} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="gFarm" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE.gold} stopOpacity={0.5} />
                <stop offset="100%" stopColor={PALETTE.gold} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} vertical={false} />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={40} />
            <Tooltip />
            <Area type="monotone" dataKey="farmers" stroke={PALETTE.gold} strokeWidth={2} fill="url(#gFarm)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Farmers
// ─────────────────────────────────────────────────────────────────────────────
function FarmersTab({
  farmers,
  villages,
}: {
  farmers: ReturnType<typeof farmerAnalytics>;
  villages: ReturnType<typeof villageRevenue>;
}) {
  const topRevenue = [...farmers].sort((a, b) => b.totalPaid - a.totalPaid).slice(0, 8);
  const topDues = [...farmers].filter((f) => f.currentDue > 0).sort((a, b) => b.currentDue - a.currentDue).slice(0, 8);
  const mostFrequent = [...farmers].sort((a, b) => b.totalIrrigations - a.totalIrrigations).slice(0, 8);
  const now = Date.now();
  const inactive = [...farmers]
    .filter((f) => !f.lastIrrigationAt || now - f.lastIrrigationAt > 60 * 86_400_000)
    .slice(0, 8);

  return (
    <>
      <ChartCard title="Village revenue" subtitle="Lifetime paid, top villages">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={villages.slice(0, 8)} layout="vertical" margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} horizontal={false} />
            <XAxis type="number" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis type="category" dataKey="name" stroke={PALETTE.inkMuted} fontSize={10} width={80} />
            <Tooltip content={<TooltipINR />} />
            <Bar dataKey="revenue" fill={PALETTE.primary} radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ListCard title="Top customers" subtitle="Highest lifetime revenue" rows={topRevenue.map((f) => ({ id: f.id, title: f.name, subtitle: `${f.totalIrrigations} runs`, value: formatINR(f.totalPaid) }))} tone="olive" />
      <ListCard title="Highest pending dues" subtitle="Farmers who owe most" rows={topDues.map((f) => ({ id: f.id, title: f.name, subtitle: `${f.totalIrrigations} runs`, value: formatINR(f.currentDue) }))} tone="primary" />
      <ListCard title="Most frequent" subtitle="Most irrigation runs" rows={mostFrequent.map((f) => ({ id: f.id, title: f.name, subtitle: formatINR(f.totalBilled) + " billed", value: `${f.totalIrrigations}` }))} tone="gold" />
      <ListCard title="Inactive farmers" subtitle="No irrigation in last 60 days" rows={inactive.map((f) => ({ id: f.id, title: f.name, subtitle: f.lastIrrigationAt ? `Last: ${formatDateShort(f.lastIrrigationAt)}` : "Never", value: formatINR(f.currentDue) }))} tone="ink" />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Irrigation
// ─────────────────────────────────────────────────────────────────────────────
function IrrigationTab({
  motors,
  dayBuckets,
  monthBuckets,
  scopedIrrigations,
}: {
  motors: ReturnType<typeof motorUsage>;
  dayBuckets: ReturnType<typeof bucketByDay>;
  monthBuckets: ReturnType<typeof bucketByMonth>;
  scopedIrrigations: { bigha: number; amount: number; rateSnapshot: number }[];
}) {
  const totalRuns = scopedIrrigations.length;
  const totalBigha = scopedIrrigations.reduce((s, r) => s + (r.bigha || 0), 0);
  const totalAmt = scopedIrrigations.reduce((s, r) => s + (r.amount || 0), 0);
  const avgRate = totalBigha ? totalAmt / totalBigha : 0;
  const avgBill = totalRuns ? totalAmt / totalRuns : 0;
  const topMotor = motors[0];

  return (
    <>
      <section className="grid grid-cols-2 gap-3">
        <KpiCard label="Total runs" value={String(totalRuns)} icon={Droplets} tone="primary" />
        <KpiCard label="Total bigha" value={totalBigha.toFixed(1)} icon={Sparkles} tone="olive" />
        <KpiCard label="Avg rate/bigha" value={formatINR(avgRate)} icon={TrendingUp} tone="gold" />
        <KpiCard label="Avg bill" value={formatINR(avgBill)} icon={Banknote} tone="olive" />
      </section>

      {topMotor ? (
        <div className="rounded-3xl bg-gradient-ink p-5 text-primary-foreground shadow-card">
          <p className="text-[10px] font-bold uppercase tracking-widest opacity-70">Most used motor</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{topMotor.name}</p>
          <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-[10px] uppercase opacity-70">Runs</p>
              <p className="font-display text-lg font-extrabold">{topMotor.runs}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase opacity-70">Bigha</p>
              <p className="font-display text-lg font-extrabold">{topMotor.bigha.toFixed(1)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase opacity-70">Revenue</p>
              <p className="font-display text-lg font-extrabold">{formatINR(topMotor.revenue)}</p>
            </div>
          </div>
        </div>
      ) : null}

      <ChartCard title="Daily irrigation" subtitle="Runs per day">
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={dayBuckets} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} vertical={false} />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={30} />
            <Tooltip />
            <Bar dataKey="irrigations" fill={PALETTE.olive} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Area irrigated" subtitle="Bigha per day">
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={dayBuckets} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="gBigha" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE.primary} stopOpacity={0.5} />
                <stop offset="100%" stopColor={PALETTE.primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} vertical={false} />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={30} />
            <Tooltip />
            <Area type="monotone" dataKey="bigha" stroke={PALETTE.primary} strokeWidth={2} fill="url(#gBigha)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Monthly irrigation" subtitle="Last 6 months">
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={monthBuckets} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={PALETTE.primarySoft} vertical={false} />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={30} />
            <Tooltip />
            <Bar dataKey="irrigations" fill={PALETTE.gold} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Motor share" subtitle="Runs by motor">
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie data={motors} dataKey="runs" nameKey="name" outerRadius={80} innerRadius={40} paddingAngle={2}>
              {motors.map((_, i) => (
                <Cell key={i} fill={[PALETTE.primary, PALETTE.olive, PALETTE.gold, PALETTE.ink][i % 4]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
      </ChartCard>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Labour (cost strictly from attendance — never from expenses)
// ─────────────────────────────────────────────────────────────────────────────
function LabourTab({
  raw,
  range,
  workerId,
  dayBuckets,
}: {
  raw: NonNullable<ReturnType<typeof useRawDataset>>;
  range: ReturnType<typeof resolveRange>;
  workerId?: string;
  dayBuckets: ReturnType<typeof bucketByDay>;
}) {
  const [periodMode, setPeriodMode] = useState<"range" | "month">("range");
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());

  const activeRange = useMemo(() => {
    if (periodMode === "month") {
      const m = monthKeyToRange(monthKey);
      return { from: m.startMs, to: m.endMs - 1, label: m.label };
    }
    return range;
  }, [periodMode, monthKey, range]);

  const scopedLabour = useMemo(
    () => applyFilters(raw, { range: activeRange, workerId }),
    [raw, activeRange, workerId],
  );

  const workers = useMemo(
    () =>
      workerAnalytics(
        raw,
        scopedLabour.attendance,
        scopedLabour.workerPayments,
      ),
    [raw, scopedLabour.attendance, scopedLabour.workerPayments],
  );

  const siteCosts = useMemo(
    () => labourCostBySite(raw, scopedLabour.attendance),
    [raw, scopedLabour.attendance],
  );

  const workTypeCosts = useMemo(
    () => labourCostByWorkType(raw, scopedLabour.attendance),
    [raw, scopedLabour.attendance],
  );

  const baaki = useMemo(
    () => baakiMazdooriAnalytics(raw, workerId),
    [raw, workerId],
  );

  const totalCost = workers.reduce((s, w) => s + w.totalEarned, 0);
  const totalPaid = workers.reduce((s, w) => s + w.totalPaid, 0);
  const totalDaysWorked =
    Math.round(workers.reduce((s, w) => s + w.daysWorked, 0) * 100) / 100;
  const siteMax = siteCosts[0]?.totalCost ?? 0;

  const activeWorkerRows = workers.filter(
    (w) => w.daysWorked > 0 || w.totalEarned > 0 || w.totalPaid > 0,
  );

  const shareMessage = useMemo(
    () =>
      buildBaakiMazdooriShareText({
        rows: baaki.owedWorkers,
        totalOwed: baaki.totalOwed,
      }),
    [baaki.owedWorkers, baaki.totalOwed],
  );

  return (
    <>
      <section className="rounded-3xl bg-surface p-3.5 shadow-card ring-1 ring-border/40">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPeriodMode("range")}
            className={
              "min-h-[38px] rounded-xl px-3 text-xs font-bold transition " +
              (periodMode === "range"
                ? "bg-primary text-primary-foreground shadow-card"
                : "bg-background text-ink-muted ring-1 ring-border")
            }
          >
            {range.label}
          </button>
          <button
            type="button"
            onClick={() => setPeriodMode("month")}
            className={
              "min-h-[38px] rounded-xl px-3 text-xs font-bold transition " +
              (periodMode === "month"
                ? "bg-primary text-primary-foreground shadow-card"
                : "bg-background text-ink-muted ring-1 ring-border")
            }
          >
            Pick Month
          </button>
          {periodMode === "month" ? (
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              aria-label="Labour report month"
              className="ml-auto rounded-xl bg-background px-3 py-1.5 text-xs font-bold text-ink ring-1 ring-border outline-none"
            />
          ) : null}
        </div>
        <p className="mt-2 text-[11px] font-medium text-ink-muted">
          Period: <span className="font-bold text-ink">{activeRange.label}</span> · Labour cost sirf Hazri (attendance) se calculate hoti hai (Expenses se double-count nahi).
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <KpiCard
          label="Labour cost (Hazri)"
          value={formatINR(totalCost)}
          icon={Wallet}
          tone="gold"
        />
        <KpiCard
          label="Peshgi + Payments"
          value={formatINR(totalPaid)}
          icon={Banknote}
          tone="olive"
        />
        <KpiCard
          label="Baaki mazdoori"
          value={formatINR(baaki.totalOwed)}
          icon={Wrench}
          tone="primary"
        />
        <KpiCard
          label="Total din worked"
          value={String(totalDaysWorked)}
          icon={Activity}
          tone="olive"
        />
      </section>

      {/* Baaki Mazdoori List (Lifetime pending owed to workers) */}
      <section className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Who is owed how much
            </p>
            <h3 className="font-display text-lg font-extrabold text-ink">
              Baaki Mazdoori ({baaki.owedWorkers.length})
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void shareText("Baaki Mazdoori", shareMessage)}
              className="flex h-9 items-center gap-1 rounded-full bg-background px-3 text-[11px] font-bold text-ink ring-1 ring-border active:scale-95"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>
            <button
              type="button"
              onClick={() => shareOnWhatsAppText(shareMessage)}
              className="flex h-9 items-center gap-1 rounded-full bg-olive-soft px-3 text-[11px] font-bold text-olive active:scale-95"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
          </div>
        </div>

        {baaki.owedWorkers.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-xs text-ink-muted">
            Sabhi majdooron ka hisab clear hai — koi baaki mazdoori nahi hai.
          </p>
        ) : (
          <ul className="space-y-2">
            {baaki.owedWorkers.map((w, i) => (
              <li
                key={w.workerId}
                className="flex items-center gap-3 rounded-2xl bg-background px-3 py-2.5 ring-1 ring-border/50"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-clay-soft font-display text-xs font-black text-primary">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-bold text-ink">
                    {w.name}
                  </p>
                  <p className="truncate text-[11px] text-ink-muted">
                    Kamai {formatINR(w.totalEarned)} · Peshgi/Pay{" "}
                    {formatINR(w.totalAdvances + w.totalPayments)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-sm font-extrabold text-primary">
                    {formatINR(w.balance)}
                  </p>
                  <p className="text-[10px] font-bold text-ink-muted">Dena hai</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {baaki.advanceReceivableWorkers.length > 0 ? (
          <div className="mt-3 rounded-2xl bg-gold-soft/40 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gold">
              Extra Peshgi (Majdoor se lena hai · {formatINR(baaki.totalReceivable)})
            </p>
            <ul className="mt-1.5 space-y-1">
              {baaki.advanceReceivableWorkers.map((w) => (
                <li
                  key={w.workerId}
                  className="flex items-center justify-between text-xs font-semibold text-ink"
                >
                  <span>{w.name}</span>
                  <span>{formatINR(Math.abs(w.balance))} lena hai</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* Labour Cost by Site Type (Ghar vs Khet vs others) */}
      <section className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
        <div className="mb-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            Ghar vs Khet vs Others ({activeRange.label})
          </p>
          <h3 className="font-display text-lg font-extrabold text-ink">
            Cost by Site Type
          </h3>
        </div>
        {siteCosts.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-xs text-ink-muted">
            Is avadhi mein koi site-wise hazri nahi hai.
          </p>
        ) : (
          <ul className="space-y-3">
            {siteCosts.map((site) => {
              const pct =
                totalCost > 0
                  ? Math.round((site.totalCost / totalCost) * 100)
                  : 0;
              const barWidth =
                siteMax > 0
                  ? Math.max(4, Math.round((site.totalCost / siteMax) * 100))
                  : 0;
              return (
                <li key={site.siteType} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-bold text-ink">
                      {site.label}{" "}
                      <span className="font-normal text-ink-muted">
                        ({site.entriesCount} entries · {site.totalDays} din)
                      </span>
                    </span>
                    <span className="font-display font-extrabold text-primary">
                      {formatINR(site.totalCost)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${site.totalCost > 0 ? barWidth : 0}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Cost by Work Type */}
      <ListCard
        title="Cost by Work Type"
        subtitle={activeRange.label}
        tone="gold"
        rows={workTypeCosts.map((wt) => ({
          id: wt.workType,
          title: wt.workType,
          subtitle: `${wt.entriesCount} entries · ${wt.totalDays} din`,
          value: formatINR(wt.totalCost),
        }))}
      />

      {/* Monthly / Period Report by Worker */}
      <ListCard
        title="Worker-wise Report"
        subtitle={`${activeRange.label} · Kamai, Peshgi & Payment`}
        tone="olive"
        rows={activeWorkerRows.map((w) => ({
          id: w.id,
          title: w.name,
          subtitle: `${w.daysWorked} din · Peshgi ${formatINR(w.totalAdvances)} · Pay ${formatINR(w.totalPayments)}`,
          value: formatINR(w.totalEarned),
        }))}
      />

      <ChartCard title="Attendance trend" subtitle="Present days">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart
            data={dayBuckets}
            margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={PALETTE.primarySoft}
              vertical={false}
            />
            <XAxis dataKey="key" stroke={PALETTE.inkMuted} fontSize={10} />
            <YAxis stroke={PALETTE.inkMuted} fontSize={10} width={30} />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="attendance"
              stroke={PALETTE.olive}
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Reusable UI
// ─────────────────────────────────────────────────────────────────────────────
function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: "primary" | "olive" | "gold" | "ink";
}) {
  const toneMap: Record<string, string> = {
    primary: "bg-clay-soft text-primary",
    olive: "bg-olive-soft text-olive",
    gold: "bg-gold-soft text-gold",
    ink: "bg-ink/10 text-ink",
  };
  return (
    <div className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
      <div className={`flex h-9 w-9 items-center justify-center rounded-2xl ${toneMap[tone]}`}>
        <Icon className="h-4 w-4" strokeWidth={2.25} />
      </div>
      <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-ink-muted">{label}</p>
      <p className="mt-0.5 font-display text-xl font-extrabold tracking-tight text-ink">{value}</p>
    </div>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
      <div className="mb-3 flex items-end justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">{subtitle}</p>
          <h3 className="font-display text-lg font-extrabold text-ink">{title}</h3>
        </div>
      </div>
      {children}
    </section>
  );
}

interface ListRow {
  id: string;
  title: string;
  subtitle: string;
  value: string;
}

function ListCard({ title, subtitle, rows, tone }: { title: string; subtitle: string; rows: ListRow[]; tone: "primary" | "olive" | "gold" | "ink" }) {
  const chipMap: Record<string, string> = {
    primary: "bg-clay-soft text-primary",
    olive: "bg-olive-soft text-olive",
    gold: "bg-gold-soft text-gold",
    ink: "bg-ink/10 text-ink",
  };
  return (
    <section className="rounded-3xl bg-surface p-4 shadow-card ring-1 ring-border/40">
      <div className="mb-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">{subtitle}</p>
        <h3 className="font-display text-lg font-extrabold text-ink">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-xs text-ink-muted">
          No data for selection.
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full font-display text-xs font-black ${chipMap[tone]}`}>
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-bold text-ink">{r.title}</p>
                <p className="truncate text-[11px] text-ink-muted">{r.subtitle}</p>
              </div>
              <span className="shrink-0 font-display text-sm font-extrabold text-ink">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function IconAction({ onClick, icon: Icon, label }: { onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-9 items-center gap-1.5 rounded-full bg-surface px-3 text-[11px] font-bold uppercase tracking-wider text-ink shadow-card ring-1 ring-border"
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-16 text-[11px] font-bold uppercase tracking-wider text-ink-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 rounded-xl bg-background px-3 py-2 text-sm text-ink ring-1 ring-border outline-none focus:ring-primary"
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function TooltipINR({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-ink px-3 py-2 text-primary-foreground shadow-elevated">
      <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="mt-0.5 flex items-center gap-2 text-xs font-bold">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-display font-extrabold">{formatINR(p.value)}</span>
        </p>
      ))}
    </div>
  );
}
