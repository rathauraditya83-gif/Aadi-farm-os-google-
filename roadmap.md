# Aadi FarmOS repair roadmap

- [x] P0: Clear current build errors; validate every backup record before writes, make Replace recoverable with a safety copy, include deleted records in exports, and keep backup claims local-only.
- [ ] P0: Add Trash listing and relationship-checked in-place restore; make delete confirmations accurate.
- [ ] P1: Repair farmer uniqueness and transaction CRUD; verify deterministic ledger and balance calculations.
- [ ] P2: Complete worker/attendance and village/motor management without hard deletion or broken references.
- [ ] P3: Correct settings navigation, reports, PWA install/offline configuration, and mobile polish.
- [ ] Verify covered flows with regression tests and an isolated browser profile; document anything not verifiable here.