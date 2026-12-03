import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import {
  Fuel,
  Package,
  Plus,
  Receipt,
  Sprout,
  Trash2,
  Truck,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";

import { getDb } from "@/lib/db/client";
import { getRepositories } from "@/lib/db/repositories";
import { formatDate, formatINR, fromDateInputValue, toDateInputValue } from "@/lib/format";
import type { Expense, ExpenseCategory } from "@/lib/db/types";

export const Route = createFileRoute("/_app/expenses")({
  head: () => ({
    meta: [
      { title: "Expenses — Aadi FarmOS" },
      { name: "description", content: "Track diesel, repairs, seeds and other costs." },
    ],
  }),
  component: ExpensesPage,
});

const CATEGORIES: { id: ExpenseCategory; label: string; icon: LucideIcon }[] = [
  { id: "diesel", label: "Diesel", icon: Fuel },
  { id: "electricity", label: "Electric", icon: Zap },
  { id: "repair", label: "Repair", icon: Wrench },
  { id: "seeds", label: "Seeds", icon: Sprout },
  { id: "fertilizer", label: "Fertilizer", icon: Package },
  { id: "transport", label: "Transport", icon: Truck },
  { id: "labour", label: "Labour", icon: Receipt },
  { id: "other", label: "Other", icon: Receipt },
];

const CAT_MAP = new Map(CATEGORIES.map((c) => [c.id, c] as const));

function ExpensesPage() {
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState<ExpenseCategory | "all">("all");

  const expenses = useLiveQuery(
    () =>
      getDb()
        .expenses.filter((e) => e.deletedAt === null)
        .toArray(),
    [],
  );

  const list = useMemo(() => {
    if (!expenses) return [];
    const filtered = filter === "all" ? expenses : expenses.filter((e) => e.category === filter);
    return filtered.slice().sort((a, b) => b.occurredAt - a.occurredAt);
  }, [expenses, filter]);

  const monthTotals = useMemo(() => {
    if (!expenses) return { month: 0, week: 0, today: 0 };
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekStart = dayStart - 6 * 86_400_000;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    let today = 0, week = 0, month = 0;
    for (const e of expenses) {
      if (e.occurredAt >= dayStart) today += e.amount;
      if (e.occurredAt >= weekStart) week += e.amount;
      if (e.occurredAt >= monthStart) month += e.amount;
    }
    return { today, week, month };
  }, [expenses]);

  async function onDelete(id: string) {
    await getRepositories().expenses.remove(id);
    toast.success("Expense removed");
  }

  return (
    <>
      <AppHeader title="Expenses" subtitle="Diesel, repairs, supplies" />

      <section className="mx-4 rounded-3xl bg-gradient-hero p-5 text-primary-foreground shadow-card">
        <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
          This month
        </p>
        <p className="mt-1 font-display text-3xl font-black tracking-tight">
          {formatINR(monthTotals.month)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <MiniTile label="Today" value={formatINR(monthTotals.today)} />
          <MiniTile label="7 days" value={formatINR(monthTotals.week)} />
        </div>
      </section>

      <div className="mt-4 flex items-center gap-2 overflow-x-auto px-4 pb-2 scrollbar-hide">
        <FilterChip label="All" active={filter === "all"} onClick={() => setFilter("all")} />
        {CATEGORIES.map((c) => (
          <FilterChip
            key={c.id}
            label={c.label}
            active={filter === c.id}
            onClick={() => setFilter(c.id)}
          />
        ))}
      </div>

      <div className="px-4">
        {!expenses ? (
          <p className="py-8 text-center text-sm text-ink-muted">Loading…</p>
        ) : list.length === 0 ? (
          <div className="rounded-3xl bg-surface p-8 text-center shadow-card">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-gold text-primary-foreground shadow-card">
              <Receipt className="h-7 w-7" />
            </div>
            <p className="mt-4 font-display text-lg font-extrabold text-ink">
              No expenses yet
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              Track diesel, repairs, and other costs.
            </p>
            <button
              onClick={() => setShowAdd(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-ink px-5 py-3 text-sm font-bold text-primary-foreground active:scale-95"
            >
              <Plus className="h-4 w-4" /> Add first expense
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {list.map((e) => (
              <ExpenseRow key={e.id} expense={e} onDelete={() => onDelete(e.id)} />
            ))}
          </ul>
        )}
      </div>

      <button
        onClick={() => setShowAdd(true)}
        aria-label="Add expense"
        className="fixed bottom-28 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-ink text-primary-foreground shadow-elevated active:scale-95"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 96px)" }}
      >
        <Plus className="h-6 w-6" strokeWidth={2.5} />
      </button>

      {showAdd ? <AddExpenseSheet onClose={() => setShowAdd(false)} /> : null}
    </>
  );
}

function MiniTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/15 p-3 ring-1 ring-white/20 backdrop-blur">
      <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">{label}</p>
      <p className="mt-0.5 font-display text-lg font-extrabold">{value}</p>
    </div>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        "shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all " +
        (active ? "bg-gradient-ink text-primary-foreground shadow-card" : "bg-surface text-ink-muted shadow-card")
      }
    >
      {label}
    </button>
  );
}

function ExpenseRow({
  expense,
  onDelete,
}: {
  expense: Expense;
  onDelete: () => void;
}) {
  const cat = CAT_MAP.get(expense.category) ?? CAT_MAP.get("other")!;
  const Icon = cat.icon;
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-card ring-1 ring-border/40">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-clay-soft text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-sm font-extrabold text-ink">
          {cat.label}
          {expense.vendor ? <span className="text-ink-muted"> · {expense.vendor}</span> : null}
        </p>
        <p className="truncate text-xs text-ink-muted">
          {formatDate(expense.occurredAt)}
          {expense.notes ? ` · ${expense.notes}` : ""}
        </p>
      </div>
      <div className="text-right">
        <p className="font-display text-base font-extrabold text-primary">
          {formatINR(expense.amount)}
        </p>
        <button
          onClick={onDelete}
          aria-label="Delete"
          className="mt-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}

function AddExpenseSheet({ onClose }: { onClose: () => void }) {
  const [category, setCategory] = useState<ExpenseCategory>("diesel");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(toDateInputValue(Date.now()));
  const [vendor, setVendor] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid amount");
      return;
    }
    setSaving(true);
    try {
      await getRepositories().expenses.create({
        category,
        amount: amt,
        occurredAt: fromDateInputValue(date),
        vendor: vendor.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success("Expense added");
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-[32px] bg-card p-5 shadow-elevated"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-muted" />
        <h2 className="font-display text-xl font-extrabold text-ink">Add expense</h2>

        <label className="mt-4 block space-y-1.5">
          <span className="text-sm font-bold text-foreground/80">Category</span>
          <div className="grid grid-cols-4 gap-2">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={
                    "flex flex-col items-center gap-1 rounded-2xl p-2.5 text-[11px] font-bold transition-all " +
                    (active
                      ? "bg-gradient-ink text-primary-foreground shadow-card"
                      : "bg-surface text-ink ring-1 ring-border")
                  }
                >
                  <Icon className="h-4 w-4" />
                  {c.label}
                </button>
              );
            })}
          </div>
        </label>

        <label className="mt-4 block space-y-1.5">
          <span className="text-sm font-bold text-foreground/80">Amount (₹) *</span>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="form-input"
            placeholder="e.g. 500"
            autoFocus
          />
        </label>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-foreground/80">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="form-input"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-foreground/80">Vendor</span>
            <input
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              className="form-input"
              placeholder="Optional"
            />
          </label>
        </div>

        <label className="mt-4 block space-y-1.5">
          <span className="text-sm font-bold text-foreground/80">Notes</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="form-input"
            placeholder="Optional"
          />
        </label>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            onClick={onClose}
            className="rounded-2xl bg-surface py-3 text-sm font-bold ring-1 ring-border"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="rounded-2xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
          >
            {saving ? "Saving…" : "Add expense"}
          </button>
        </div>
      </div>
    </div>
  );
}
