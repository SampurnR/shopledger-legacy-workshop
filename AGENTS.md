# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is a Node.js and Express point-of-sale app with a Khata credit ledger and printable GST invoices.

- `server.js` serves the UI, mounts the JSON routers under `/api`, and handles `GET /orders/:id/invoice`.
- `routes/` contains the product, order, customer, and report routers. Put request parsing and HTTP responses here.
- `lib/` contains business logic and persistence. Start with `pricing.js`, `tax.js`, and `coupons.js` for checkout, and `invoice.js` and `reports.js` for printing and reconciliation.
- `public/` contains the browser UI and assets in `index.html`, `js/app.js`, and `css/style.css`.
- `config.js` holds shop details, GST slabs, coupon rules, and defaults. `lib/store.js` manages records in `data/db.json`.
- `test/` contains Node.js tests, including `invoice.test.js`. See `docs/architecture.svg` for the module map and order flow.

## Build, Run, and Test

- Run `npm install` to install the declared dependencies and `npm start` to start the app. The default port is 3000. Set `PORT` to override it.
- Run `node --test` for the test suite or `node --test test/invoice.test.js` for invoice tests. The `npm test` script is a placeholder that exits with an error.
- Use `node --check lib/invoice.js` for a syntax check. Follow the existing CommonJS module conventions and use `node:test` and `node:assert/strict` for tests.

## Invoice Characterization Tests

`test/invoice.test.js` compares `pricing.computeTotals()` and `invoice.computeInvoiceFigures()` using four in-memory orders. These tests require neither Express nor `data/db.json`. Names beginning with `CURRENT BEHAVIOUR:` pin observed results and can pass while a billing defect is present.

| Fixture | What it pins |
| --- | --- |
| #1001 | The invoice uses the 5% and 12% HSN slabs. |
| #1002 | The invoice applies `SAVE10` before GST. |
| #1004 | On an INR 2,240 subtotal, checkout and the invoice cap `SAVE10` at INR 150. |
| #1008 | Checkout and invoice agree on the all-18% cart without a coupon. |

For an invoice fix, first add a regression that expects invoice totals and per-line GST to match checkout. Verify it fails against the current code, then revise the characterization expectations affected by the fix.

## Billing and Data Changes

- For pricing changes, check cart preview, order placement, printable invoices, and GST reconciliation. Cover mixed HSN slabs, capped percentage coupons, and flat discounts with in-memory fixtures.
- Checkout saves aggregate totals and omits per-line tax and discount amounts. Check historical orders when changing how invoices derive their figures.
- Use an isolated copy of `data/db.json` for manual checks that place or cancel orders or settle Khata balances. Keep customer and transaction records out of test fixtures, logs, and examples.
