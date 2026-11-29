# Invoice GST Reconciliation Plan

## Resolved behavior

- `lib/pricing.js` calculates the order ledger using HSN rates and apportions coupon discounts before GST.
- `lib/invoice.js` now reuses that calculation so its figures, line GST, coupon amount, totals, and CGST/SGST split match the stored order ledger.
- Against the checked-in development orders, reconciliation checks 8 active invoices with no mismatches and a zero total delta.

## Characterization coverage

`test/invoice-reconciliation.test.js` protects the intended reconciled results for:

1. HSN-only line items rendered with their configured GST slab.
2. A percent coupon applied before GST, matching the order ledger.
3. Aggregate reconciliation with all checked invoices matched.

## Implementation

`invoice.computeInvoiceFigures` now delegates calculation to `pricing.computeTotals` and adapts its line results for invoice rendering. This keeps one source of truth for tax resolution, coupon handling, rounding, and GST splitting without changing order records or the data store.
