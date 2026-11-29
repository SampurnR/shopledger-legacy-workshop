# ShopLedger

## Stack

- Node.js CommonJS application using Express and `body-parser`.
- Static browser UI in `public/`.
- JSON-file persistence in `data/db.json`.
- No test dependency or configured passing `npm test` command today.

## Module map

- `server.js`: Express setup, static files, route registration, and invoice page.
- `routes/`: HTTP endpoints for products, orders, customers, and reports.
- `lib/`: pricing, GST, coupons, inventory, orders, ledger, invoice, reporting, dates, and JSON storage logic.
- `config.js`: shop, GST, inventory, coupon, port, and admin-key configuration.
- `data/db.json`: products, orders, customers, settlements, and audit log.
- `public/`: POS and reporting UI.

## Commands

- `npm start` — starts the Express server on `PORT` or port 3000.
- `npm test` — currently exits with "Error: no test specified".
- `node --test test/invoice.test.js` — runs the invoice tests.

## Change rules

- Write characterization tests before changing behaviour.
- Change only the module the ticket is about.
- Tests must never read or write `data/db.json`.
- Add no dependencies.
