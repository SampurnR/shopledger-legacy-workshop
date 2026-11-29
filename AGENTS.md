# ShopLedger

## Stack

Node.js, Express, `body-parser`, static browser JavaScript/CSS, and a local JSON data store.

## Module map

- `routes/products.js`: product catalogue and active coupon endpoints.
- `routes/orders.js`: order listing, placement, and cancellation endpoints.
- `routes/customers.js`: customer list and Khata settlement endpoint.
- `routes/reports.js`: dashboard, GST reconciliation, pricing preview, and admin export endpoints.
- `lib/coupons.js`: coupon normalization, validation, and discount calculation.
- `lib/dates.js`: DD/MM/YYYY date and fiscal-year helpers.
- `lib/inventory.js`: stock lookup, availability, reserve/release, and summary functions.
- `lib/invoice.js`: printable invoice figures and HTML rendering.
- `lib/ledger.js`: customer Khata balances, charges, reversals, and settlements.
- `lib/orders.js`: order creation, lookup, cancellation, and filtering.
- `lib/pricing.js`: subtotal, coupon discount, GST, and order-total calculation.
- `lib/reports.js`: dashboard metrics and GST reconciliation.
- `lib/store.js`: synchronous `data/db.json` read/write and audit-log append functions.
- `lib/tax.js`: GST rate lookup and CGST/SGST split helpers.

## Commands

- Start the app: `npm start`
- Run tests: `node --test`

## Rules

1. Write characterization tests before changing behaviour.
2. Change only the module(s) the ticket is about.
3. Tests never read or write `data/db.json`; use in-memory data.
4. Add no dependencies.
5. Make the smallest fix that works.

## Current ticket

Invoice total and GST breakdown do not match what the customer was billed. Allowed files: `lib/invoice.js` (`lib/tax.js` only if truly needed).
