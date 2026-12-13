# ShopLedger

## Stack

Node.js with CommonJS modules, Express 4, and body-parser 1. The browser UI uses plain HTML, CSS, and JavaScript. The app stores its data in `data/db.json`.

## Module map

- `server.js` serves the UI in `public/`, mounts the API routers, and serves printable HTML invoices.
- `routes/products.js` serves the catalog and active coupons. `routes/orders.js` handles order creation, lookup, listing, and cancellation.
- `routes/customers.js` serves Khata balances and records settlements. `routes/reports.js` serves dashboard, GST reconciliation, pricing preview, and admin export endpoints.
- `lib/orders.js`, `lib/inventory.js`, and `lib/ledger.js` handle order records, stock, and customer credit.
- `lib/pricing.js`, `lib/coupons.js`, and `lib/tax.js` calculate checkout totals. `lib/invoice.js` calculates and renders invoices separately. `lib/reports.js` builds dashboard and reconciliation figures.
- `lib/store.js` reads and writes the JSON store and keeps recent audit entries. `lib/dates.js` handles dates. `config.js` holds port, shop, tax, inventory, coupon, and export settings.

## Commands

- `npm start` runs `node server.js`. The server uses `PORT` or defaults to 3000.
- `npm test` is a placeholder that prints an error and exits with status 1. There is no configured test suite.

## Rules

- Write characterization tests that capture current behavior before changing it.
- Change only the module the ticket is about.
- Tests must never read or write `data/db.json`. Use test-owned data.
- Add no dependencies.
