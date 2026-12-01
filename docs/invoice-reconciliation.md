Fixes #1

## Why the invoice differed

Order #1002 has a ₹1,020.00 subtotal. SAVE10 reduces the taxable amount to ₹918.00. Both products have a configured 5% GST rate, so the tax is ₹45.90 and the customer owes ₹963.90.

The printable invoice ran a second calculation. Order lines contain an HSN code but usually omit an explicit GST rate. The invoice ignored HSN and fell back to 18%, producing ₹183.60 tax. It then applied 10% to the tax-inclusive amount, giving a ₹120.36 discount and a ₹1,083.24 total. The same code also bypassed percentage discount caps.

## Tests added first

Four in-memory characterization tests recorded the empty invoice, an 18% sale, #1002's incorrect figures and the missing ₹150 cap. All four passed against the original module. A separate regression for the correct #1002 printable invoice then failed with `1083.24 !== 963.9`.

The two tests labelled CURRENT BEHAVIOUR for incorrect GST and the missing cap now assert the corrected amounts. The empty invoice and 18% control assertions are unchanged. Additional coverage checks the flat discount across 12% and 18% items, half-paise rounding in the central/state split, and a genuine discrepancy that still triggers a reconciliation notice.

## Change and review

`lib/invoice.js` passes the saved order lines and coupon to `pricing.computeTotals`, the same function used by checkout. The invoice maps the resulting line figures back to its existing row format, preserving the product labels, gross line amounts and printable layout. The ledger comparison still uses the independently saved order total. No change to the persistence format or stored orders is required.

## Verification

- `node --test` passed all 7 tests.
- In a temporary running copy, the reconciliation endpoint flagged 7 of 8 orders before the fix and 0 of 8 after it.
- The printable invoice for #1002 now shows ₹963.90 with ₹45.90 GST. The audit delta fell from ₹119.34 to ₹0.00.

## Historical pricing limitation

Orders save their aggregate amounts and item prices, but generally omit the per-line tax and discount decisions made at checkout. Reprinting an old order still uses the configured rates and coupons available at reprint time. If those rules change, a historical invoice can diverge again. A durable historical record would require capturing those decisions when an order is placed and defining a policy for older records.
