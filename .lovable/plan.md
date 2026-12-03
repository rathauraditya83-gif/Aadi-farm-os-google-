# Aadi FarmOS Repair — Phase 1 Plan

## Goal and boundaries

Implement backup validation and recoverable soft-delete Trash without changing the app’s existing design, business calculations, routes, Dexie schema, or stored records. Keep TanStack Start, React, and local Dexie/IndexedDB; do not add a backend, dependency, or schema migration.

## 1. Backup safety

- Update `src/lib/backup.ts` to parse and validate the complete file before opening any write transaction: app identifier, supported schema version, export timestamp, all ten expected tables, counts, every row’s current entity fields/types/enums, duplicate IDs within a table, and known cross-table references.
- Keep backups from schema v1 usable by normalizing the two fields introduced in v2 in memory, using the existing Dexie upgrade defaults (`Farmer.ratePerBigha` and `openingBalance` to `0`; `Irrigation.entryDate` to local midnight of `startedAt` and `bigha` to `0`). Validate the normalized rows against v2 before import. This does not change or migrate the database.
- For Replace, verify references against the backup itself; for Merge, allow references present either in the backup or the existing local database. Unsupported versions or malformed/inconsistent files fail before any table is cleared or written.
- Preserve current Merge semantics (`bulkPut` upserts by ID). Preserve Replace as one Dexie transaction that clears and repopulates the existing stores, but only after preflight validation. Keep export reading every row, including soft-deleted rows.
- Return clear Hindi/English validation errors and display them in `src/routes/_app.settings.data.tsx` instead of hiding them behind the current generic import error.

## 2. Trash and safe restore

- Add `src/lib/trash.ts` for deleted-record listing, readable labels, and guarded restore operations.
- Add `src/routes/_app.trash.tsx`, using existing styles and components. Group soft-deleted user records by Farmers, Expenses, Villages, Motors, Irrigations, Payments, Workers, Attendance, and Notes; show a useful record label, deletion date, and Restore action. Exclude the `meta` singleton because it is application configuration, not a user record.
- Restore only an existing deleted row. Check its known relationships first; if a required or populated optional relationship points to a missing/deleted parent, refuse with a clear message so the user can restore that parent first. Restore in a Dexie transaction by updating that same row’s `deletedAt` to `null` and `updatedAt`; never insert, cascade, or permanently delete records.
- Add a Trash link to `src/routes/_app.more.tsx`. The Farmer confirmation already points to “More → Trash”; once the route exists that text is accurate, so no profile copy or deletion behavior change is planned.

## 3. Exact files and database effects

**Modify:**
- `src/lib/backup.ts` — validation, preflight, and bilingual errors; no schema change.
- `src/routes/_app.settings.data.tsx` — surface specific validation messages; no layout change.
- `src/routes/_app.more.tsx` — add the Trash navigation row.

**Add:**
- `src/lib/trash.ts` — read deleted rows and perform guarded in-place restore.
- `src/routes/_app.trash.tsx` — Trash screen.
- `tests/data-safety.test.mjs` — focused backup-validation regression tests using the available Bun test runner, without adding a package.

`src/routeTree.gen.ts` is generated and will update automatically; it will not be edited manually. No changes are planned to `src/lib/db/client.ts`, `src/lib/db/types.ts`, repositories, Dexie versions/indexes, or any database migration.

**Database operations:** exports read all ten stores; invalid imports perform no writes; valid Merge uses the existing transactional `bulkPut` behavior; valid Replace clears and repopulates the same ten stores inside one transaction after validation; Trash restore updates one existing row’s soft-delete fields after relationship checks. No reset, schema upgrade, permanent delete, or ledger-row creation is involved.

## 4. Verification plan

- Unit/regression checks: malformed JSON, unsupported version, missing tables, invalid row fields, incorrect counts, duplicate IDs, dangling references, and v1-to-v2 in-memory normalization.
- Browser checks in a fresh isolated browser profile: export includes deleted rows; invalid Replace leaves existing rows unchanged; valid Merge and Replace retain their established behavior; Trash lists a deleted farmer; restore makes the same farmer visible with the same ledger entries; active-record queries remain unchanged; state survives refresh.
- Check a narrow mobile viewport and browser console during those flows. Do not use or modify the user’s existing browser data, and report only tests actually executed.

## Complexity estimate

Medium, focused data-safety work: strict version-aware backup parsing and relationship checks are the main risk; the Dexie schema and business calculations remain unchanged. Implementation and QA begin only after approval of this plan.
