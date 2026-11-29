# CP3 — Characterization test evidence

## Baseline

Tests were added before any production changes. They use literal in-memory line-item fixtures and import only the pricing/invoice modules; they do not read or write `data/db.json`.

Command: `node --test`

Result against the original implementation: **10 passed, 0 failed, 0 skipped** (Node test runner; 2026-11-29). This includes checkout subtotal precision, 5%/12%/18% HSN slabs, percentage discounts, SAVE10's checkout cap, multi-slab line-tax rounding, and the invoice's existing incorrect default-rate, coupon-base, and cap behavior.

The tests marked `CURRENT BEHAVIOUR` intentionally recorded the invoice defects before changing production logic. Their before-fix values and names are preserved in this document; their assertions are updated alongside the fix and regression tests.

## Existing test command

`package.json` has no project test suite configured: its `npm test` script prints “Error: no test specified” and exits 1. The workshop suite therefore uses Node's built-in runner directly as requested.
