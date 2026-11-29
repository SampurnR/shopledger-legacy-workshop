# CP3 — Characterization test evidence

## Baseline

Tests were added before any production changes. They use literal in-memory line-item fixtures and import only the pricing/invoice modules; they do not read or write `data/db.json`.

Command: `node --test`

Result against the original implementation: **10 passed, 0 failed, 0 skipped** (Node test runner; 2026-11-29). This includes checkout subtotal precision, 5%/12%/18% HSN slabs, percentage discounts, SAVE10's checkout cap, multi-slab line-tax rounding, and the invoice's existing incorrect default-rate, coupon-base, and cap behavior.

Before the production change, the invoice characterization cases were labeled `CURRENT BEHAVIOUR` and asserted the incorrect invoice outputs. Those assertions were then updated as requested after the fix. During this audit, an additional below-minimum SAVE10 case was run against an isolated baseline archive; it was not part of the original CP3 characterization run. Verified historical baseline observations are:

| In-memory case | `CURRENT BEHAVIOUR` before fix | Correct checkout value |
|---|---:|---:|
| Recognized 5% HSN, ₹100 line, no coupon | 18% GST / ₹18 tax | 5% GST / ₹5 tax |
| SAVE10 on ₹2,240 at 5% HSN | ₹264.32 discount / ₹403.20 tax | ₹150 discount / ₹104.50 tax |
| SAVE10 on ₹100 (below ₹500 minimum) | ₹11.80 discount | ₹0 discount |
| Anil-style ₹1,020 basket with SAVE10 | ₹120.36 discount / ₹183.60 tax / ₹1,083.24 total | ₹102 discount / ₹45.90 tax / ₹963.90 total |

The old assertions are not left active in the current suite because they would fail after the fix. Their pre-fix command output is in the workshop execution transcript; baseline behavior was independently rechecked during the audit by running the current regression suite against an isolated archive of baseline commit `68c85a9` (5 failures, 1 pass).

## Existing test command

`package.json` has no project test suite configured: its `npm test` script prints “Error: no test specified” and exits 1. The workshop suite therefore uses Node's built-in runner directly as requested.
