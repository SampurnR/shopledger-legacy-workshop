# AGENTS.md

## Stack
- Node.js CommonJS application using Express 4 and body-parser.
- Browser UI uses HTML, CSS and plain JavaScript in `public/`.
- State is stored in `data/db.json`; `lib/store.js` reads and writes it synchronously.

## Module map
- `routes/customers.js`: customer listing and Khata settlement endpoints.
- `routes/orders.js`: order listing, creation and cancellation endpoints.
- `routes/products.js`: product listing and active coupon listing.
- `routes/reports.js`: dashboard, GST reconciliation and pricing preview endpoints.
- `lib/coupons.js`: coupon normalization, validation and discount calculation.
- `lib/dates.js`: DD/MM/YYYY date and fiscal-year helpers.
- `lib/inventory.js`: product lookup, sellable stock, reservation and stock summary.
- `lib/invoice.js`: invoice figures and printable HTML rendering.
- `lib/ledger.js`: customer balances, Khata charges and settlements.
- `lib/orders.js`: order creation, lookup, cancellation and listing.
- `lib/pricing.js`: line subtotals, coupon discounts and checkout totals.
- `lib/reports.js`: dashboard totals and GST reconciliation comparisons.
- `lib/store.js`: synchronous JSON database read/write and audit entries.
- `lib/tax.js`: HSN GST rate resolution and CGST/SGST splitting.

## Commands
- Start the app: `node server.js` (or `npm start`).
- Run tests: `node --test`

## Rules
1. Write characterization tests before changing behaviour.
2. Change only the module(s) the ticket is about.
3. Tests never read or write `data/db.json`; use in-memory data.
4. Add no dependencies.
5. Make the smallest fix that works.

## Current ticket
- Bug: Invoice total and GST breakdown do not match what the customer was billed.
- Allowed files: `lib/invoice.js`; `lib/tax.js` only if truly needed.
