# CP4 — Ticket 1 reproduction, fix, and review

## Reproduction evidence

The seeded database was read only for investigation and hashed before and after workshop work (SHA-256: `378042ACAEF84300A04A1B6EA043A3E279ED0969D76DC1F9DEFFD91D095CEB49`). All automated tests use independent in-memory item fixtures.

Against the pre-fix invoice implementation, the in-memory fixture matching seeded order 1002 computed GST ₹183.60, SAVE10 discount ₹120.36, and invoice total ₹1,083.24, while checkout stored GST ₹45.90, discount ₹102, and total ₹963.90. The user-reported symptoms are therefore reproduced.

The same pre-fix calculation for order 1004's ₹2,240 basket computed GST ₹403.20, discount ₹264.32, and total ₹2,378.88, ignoring the ₹150 discount cap. Mixed 5%, 12%, and 18% HSN examples computed ₹54 invoice GST versus ₹35 checkout GST. A no-coupon 18% basket (order 1008 shape) computed ₹90 GST and ₹590 total in both paths.

## Verified root cause

`routes/orders.js` creates order line items with `hsn`, `price`, and `qty`; it does not store `gstRate`. Checkout and preview call `lib/pricing.js`, which resolves HSN through `lib/tax.js`, applies coupons through `lib/coupons.js` against subtotal, apportions the discount, then taxes each line's post-discount taxable amount with two-decimal rounding. `lib/invoice.js` had an independent implementation that defaulted absent `gstRate` to 18%, calculated percent discounts on subtotal plus tax, and did not honor the configured maximum. Thus the invoice did not use the tax or coupon policy that billed the customer.

## Regression tests before fix

`node --test test/regression.test.js` was run against the original production implementation before editing it. Initial result: **5 tests, 1 passed, 4 failed**. Failures demonstrated a ₹120.36 vs ₹102 discount, a ₹264.32 vs ₹150 capped discount, ₹54 vs ₹35 mixed-slab GST, and ₹72 vs ₹49.35 for a FLAT50 mixed-slab basket. The zero-discount 18% order passed, as expected. During the final audit, the expanded six-test regression suite was run against an isolated archive of baseline `68c85a9`: **6 tests, 1 passed, 5 failed**. It also showed the baseline invoice applied an ₹11.80 SAVE10 discount below the configured ₹500 minimum; only the no-coupon 18% order passed.

## Files changed

- `lib/invoice.js` — delegates invoice calculations to `pricing.computeTotals` and maps its line GST values into the existing invoice row shape.
- `test/characterization.test.js` — keeps original behavior coverage and updates the intentionally incorrect invoice assertions to the corrected shared policy.
- `test/regression.test.js` — asserts invoice/checkout parity for seeded-shape SAVE10, cap enforcement, mixed slabs, 18% no-discount, flat/percent coupons, and rounding.
- `docs/CP1_CODEBASE_ANALYSIS.md`, `docs/ARCHITECTURE.md`, `docs/CP3_TEST_EVIDENCE.md`, `AGENTS.md` — workshop deliverables and contribution guidance.
- `docs/CP4_FIX_AND_REVIEW.md`, `docs/WORKSHOP_SUBMISSION.md` — fix/review and submission evidence.

## Fix and characterization updates

The invoice now obtains subtotal, discount, tax, CGST/SGST, total, and line tax from the same pricing function used by checkout. The HTML structure and row fields remain unchanged. This applies HSN slabs, checkout coupon minimums/caps, discount allocation, and established rounding without adding dependencies. The characterization tests that recorded old incorrect behavior now assert the corrected values; CP3 evidence preserves the original pre-fix run and labels those assertions' history.

## Final verification

`node --test`: **16 passed, 0 failed, 0 skipped** (final audit run). This includes the updated characterization suite and regression coverage for a coupon below its minimum subtotal. A read-only reconciliation of all eight seeded orders after the change found exact parity of invoice and checkout subtotal, discount, GST, and total. Orders 1001–1008 all matched; order 1002 is ₹963.90 / ₹45.90 GST, order 1004 is ₹2,194.50 / ₹104.50 GST with ₹150 discount, and order 1008 remains ₹590 / ₹90 GST. `git diff --check` reported no whitespace errors. The original `data/db.json` hash is unchanged.

## Independent review

Manual diff review confirmed the change is limited to invoice calculation delegation and its ticket-specific tests/documentation. The invoice still consumes stored order item fields and keeps its public result fields (`subtotal`, `discount`, `tax`, `cgst`, `sgst`, `total`, `rows`) and HTML formatting. No new dependency or persistence write was introduced. The regression suite compares each invoice aggregate and displayed line GST against checkout output, including all configured slabs and coupon types exercised here.

Remaining risks are pre-existing and out of scope: JSON file storage is synchronous and not transactional under concurrent requests, and the administrator export key is hard-coded. Proportional discount apportionment retains its existing per-line rounding behavior; this change intentionally shares that policy rather than redefining it.
