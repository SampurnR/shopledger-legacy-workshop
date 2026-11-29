# ShopLedger

## Stack

- Node.js with CommonJS, Express 4, and `body-parser` for JSON requests.
- `server.js` serves plain HTML, CSS, and JavaScript from `public/`, mounts routers under `/api`, and serves printable HTML invoices.
- `config.js` holds app settings. `lib/store.js` persists app data in `data/db.json`.

## Module map

- `routes/customers.js` lists Khata accounts and recent settlements and records settlements.
- `routes/orders.js` lists, retrieves, places, and cancels orders.
- `routes/products.js` lists and filters products, includes GST and stock figures, and lists active coupons.
- `routes/reports.js` serves dashboard figures, GST reconciliation, cart pricing previews, and a key-protected JSON export.
- `lib/coupons.js` normalizes and validates coupon codes, calculates discounts, and lists active coupons.
- `lib/dates.js` formats local dates, normalizes date keys, and derives fiscal years.
- `lib/inventory.js` calculates and checks sellable stock, deducts physical stock, releases reserved quantities, and summarizes inventory.
- `lib/invoice.js` computes invoice figures and renders printable HTML.
- `lib/ledger.js` manages Khata balances, credit-limit checks, order debits and reversals, and settlements.
- `lib/orders.js` adds, retrieves, filters, and cancels orders.
- `lib/pricing.js` computes checkout subtotal, coupon discount, line-level GST, and order total.
- `lib/reports.js` summarizes dashboard metrics and compares invoice figures with stored order totals and tax.
- `lib/store.js` reads and writes the JSON datastore synchronously and maintains the audit log.
- `lib/tax.js` resolves GST rates and splits GST into CGST and SGST.

## Commands

- Start the app with `npm start` from the repo root. This runs `node server.js`.
- Run tests with `node --test`. The `npm test` script is a placeholder that exits with an error.

## Rules

1. Write characterization tests before changing behaviour.
2. Change only the module(s) the ticket is about.
3. Use in-memory test data. Tests must never read or write `data/db.json`.
4. Add no dependencies.
5. Make the smallest fix that works.

## Current ticket

Invoice total and GST breakdown do not match what the customer was billed.
Checkout applies HSN GST rates to discounted line amounts and saves the aggregates. Invoice rendering recalculates tax on undiscounted lines and falls back to the default rate when the line has no `gstRate`.
Allowed files are `lib/invoice.js` and, only if truly needed, `lib/tax.js`.
