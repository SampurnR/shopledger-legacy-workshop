# ShopLedger

## Stack

- Node.js, CommonJS, Express 4, and `body-parser`; plain HTML, CSS, and browser JavaScript in `public/`.
- `lib/store.js` reads and rewrites the JSON database at `data/db.json` synchronously.

## Module map

- `routes/products.js` — product catalog and active coupon endpoints.
- `routes/orders.js` — order listing, lookup, placement, and cancellation endpoints.
- `routes/customers.js` — customer listing and Khata settlement endpoints.
- `routes/reports.js` — dashboard, GST reconciliation, pricing preview, and export endpoints.
- `lib/coupons.js` — coupon normalization, validation, discounts, and listing.
- `lib/dates.js` — current date, date-key normalization, and fiscal year.
- `lib/inventory.js` — product lookup, sellable stock, checks, stock changes, and summary.
- `lib/invoice.js` — invoice figures and printable HTML.
- `lib/ledger.js` — customer balances, Khata charges, reversals, and settlements.
- `lib/orders.js` — add, get, cancel, filter, and sort orders.
- `lib/pricing.js` — cart subtotal, discounts, GST, and totals.
- `lib/reports.js` — dashboard summary and GST reconciliation.
- `lib/store.js` — JSON database read/write, defaults, and audit entries.
- `lib/tax.js` — GST rate lookup and CGST/SGST split.

## Commands

- Start the app: `node server.js` (`npm start` runs the same command).
- Run tests: `node --test`. There are no test files today; `npm test` is a placeholder that exits with an error.

## Rules

1. Write characterization tests before changing behaviour.
2. Change only the module(s) the ticket is about.
3. Tests never read or write `data/db.json`; use in-memory data.
4. Add no dependencies.
5. Make the smallest fix that works.

## Current ticket

- Order history sorting and date filtering are broken, and Khata settlements corrupt customer balances.
- Allowed files: `lib/orders.js` (`list` only), `lib/dates.js`, `lib/ledger.js`, `routes/customers.js`.
