# CP1 — Codebase analysis

> This document records the read-only baseline analysis from CP1, before the Ticket 1 fix. The current `lib/invoice.js` now delegates calculation to `lib/pricing.js`; the CP1 invoice divergence described below was resolved in CP4.

## Executive summary

ShopLedger is a small, server-rendered-by-static-files point-of-sale and inventory application. The browser uses plain JavaScript to call an Express JSON API. Business logic is CommonJS modules under `lib/`; `data/db.json` is the JSON persistence store. Checkout uses `lib/pricing.js`, while the accountant invoice separately recomputes its figures in `lib/invoice.js`. That duplicate calculation is the verified source of Ticket 1's mismatch.

## Technology stack

- Node.js/CommonJS; `server.js` starts Express on `config.port` (default 3000).
- Express 4 and body-parser; no frontend framework or build step.
- Static HTML, CSS, and browser JavaScript in `public/`.
- JSON file persistence through `lib/store.js` and `data/db.json`.
- `package.json` declares `npm start`; its `npm test` script is a placeholder that exits with an error. There was no test suite at baseline.

## Module map

| Area | Responsibilities |
|---|---|
| `server.js` | Express setup, static assets, route mounting, printable invoice endpoint |
| `routes/products.js` | Product catalog and active coupon endpoints |
| `routes/orders.js` | Order listing, detail, placement, cancellation |
| `routes/customers.js` | Customer list and Khata settlement |
| `routes/reports.js` | Dashboard, GST reconciliation, pricing preview, admin export |
| `lib/pricing.js`, `lib/tax.js`, `lib/coupons.js` | Checkout subtotal, proportional coupon allocation, HSN slab tax, coupon policy |
| `lib/invoice.js` | Printable invoice HTML and invoice figures; current figures delegate to `lib/pricing.js` |
| `lib/orders.js`, `lib/inventory.js`, `lib/ledger.js` | Order lifecycle, stock, customer credit ledger |
| `lib/reports.js` | Dashboard summaries and invoice-to-ledger reconciliation |
| `lib/store.js`, `lib/dates.js` | JSON persistence and date helpers |
| `config.js` | Port, shop metadata, default GST, HSN-to-GST map, coupons, inventory settings |
| `public/` | POS, order history, invoices, customer ledger, and audit UI |

## End-to-end order lifecycle

1. `public/js/app.js` loads products/customers and calls `/api/pricing/preview` as the cart changes.
2. `routes/reports.js` resolves product IDs to stored catalog items and calls `pricing.computeTotals`.
3. On submission, `routes/orders.js` reads the store, resolves submitted product IDs, validates stock and coupon eligibility, computes totals, charges Khata when selected, reserves stock, adds the order, records an audit entry, and writes the JSON store.
4. `/api/orders` returns the order register; `/orders/:id/invoice` reads the order and calls `invoice.render`.
5. The dashboard reconciliation in `lib/reports.js` compares stored ledger totals with `invoice.computeInvoiceFigures`.

## GST and invoice flow

Checkout gets rates from `lib/tax.js`: numeric `gstRate`, otherwise exact configured HSN match, otherwise the configured 18% fallback. `lib/pricing.js` calculates the subtotal, obtains a coupon discount on the subtotal, apportions that discount to lines, computes tax on each rounded post-discount taxable amount, rounds each line's tax to two decimals, sums tax, and returns total as taxable amount plus tax. Coupon minimums and caps live in `lib/coupons.js`.

At the CP1 baseline, the invoice recalculated line tax from `it.gstRate` or the 18% default, without calling `lib/tax.js`; order lines contain HSN but not `gstRate`. It computed percentage discounts on subtotal plus tax and ignored coupon minimums, active status, and maximum discount. This diverged from checkout for seeded orders with 5%/12% HSNs and coupon discounts. The current invoice delegates to `pricing.computeTotals`, so it shares the checkout GST, coupon, and rounding policy.

## Verified technical risks

- `lib/store.js` synchronously writes the complete JSON store; request handlers mutate this shared file without transactional or concurrent-write protection.
- `/api/admin/export` uses a hard-coded admin key in `config.js` and a query-string credential, making it a security concern if exposed beyond a trusted local environment.
- `npm test` is not configured as a real test command; there was no baseline test infrastructure.
- No README or repository license file is present in the upstream root. `package.json` declares ISC, but that does not substitute for a repository license file.

### Resolved in CP4

- The baseline invoice/checkout divergence on GST slabs, coupon base, caps, and rounding was fixed by routing invoice figures through `lib/pricing.js` (see `docs/CP4_FIX_AND_REVIEW.md`).

## Suspected risks requiring validation

- Monetary rounding around proportional discount allocation may leave line-level discounts a cent away from the order-level discount in some multi-line totals; regression tests should characterize edge cases before altering the allocation policy.
- File-backed read/modify/write may lose updates under concurrent requests; this workshop does not address that unrelated concern.
- The current sample database's strings contain mojibake currency characters in several rendered locations; this workshop does not change presentation text.

## Relevant sources

`server.js`; `config.js`; `routes/orders.js`; `routes/reports.js`; `routes/products.js`; `routes/customers.js`; `lib/pricing.js`; `lib/tax.js`; `lib/coupons.js`; `lib/invoice.js`; `lib/reports.js`; `lib/store.js`; `lib/orders.js`; `lib/inventory.js`; `lib/ledger.js`; `public/index.html`; `public/js/app.js`; `data/db.json`; `package.json`.
