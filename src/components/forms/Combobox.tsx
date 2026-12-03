import { useMemo, useRef, useState, useEffect } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ComboboxItem {
  value: string;
  label: string;
  sub?: string;
}

interface Props {
  items: ComboboxItem[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
  emptyHint?: string;
  /** Optional CTA shown when no items match the query (e.g. "Create new"). */
  onCreateNew?: (query: string) => void;
  createLabel?: (query: string) => string;
  invalid?: boolean;
  id?: string;
}

/**
 * Touch-friendly searchable combobox built without Radix / Command —
 * keeps bundle small and gives us full control over large hit targets.
 */
export function Combobox({
  items,
  value,
  onChange,
  placeholder = "Search…",
  emptyHint = "No results",
  onCreateNew,
  createLabel,
  invalid,
  id,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => items.find((i) => i.value === value),
    [items, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 50);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          (i.sub ?? "").toLowerCase().includes(q),
      )
      .slice(0, 50);
  }, [items, query]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        id={id}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-xl border bg-surface px-4 py-3 text-left text-base shadow-sm transition-colors",
          invalid ? "border-destructive" : "border-input",
        )}
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>
          {selected ? selected.label : placeholder}
        </span>
        {selected ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear selection"
            onClick={(e) => {
              e.stopPropagation();
              onChange(undefined);
            }}
            className="rounded-full p-1 hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </span>
        ) : (
          <Search className="h-5 w-5 text-muted-foreground" />
        )}
      </button>

      {open ? (
        <div className="absolute z-40 mt-2 w-full overflow-hidden rounded-2xl border border-border bg-popover shadow-[var(--shadow-elevated)]">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul className="max-h-72 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-muted-foreground">
                {emptyHint}
              </li>
            ) : (
              filtered.map((i) => (
                <li key={i.value}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(i.value);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-base hover:bg-muted",
                      i.value === value && "bg-primary-soft text-foreground",
                    )}
                  >
                    <span className="truncate">{i.label}</span>
                    {i.sub ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {i.sub}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
            {onCreateNew && query.trim() ? (
              <li className="border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    onCreateNew(query.trim());
                    setOpen(false);
                    setQuery("");
                  }}
                  className="w-full px-4 py-3 text-left text-base font-medium text-primary hover:bg-primary-soft"
                >
                  {createLabel ? createLabel(query.trim()) : `+ Create "${query.trim()}"`}
                </button>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
