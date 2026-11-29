# AGENTS.md

## Stack

- Node.js, CommonJS JavaScript, Express, and `body-parser`.
- The browser UI uses HTML, CSS, and JavaScript.
- Application data is stored in `data/db.json`.

## Module map

- `server.js`: creates the Express app, serves the UI, mounts routes, and serves invoices.
- `routes/`: product, order, customer, and report/pricing endpoints.
- `lib/`: business logic for orders, inventory, pricing, tax, coupons, customer ledger, reports, invoices, dates, and JSON storage.
- `config.js`: shop, tax, inventory, and coupon settings.
- `public/`: browser UI assets.

## Commands

- `npm start`: start the server on port 3000, or the port set by `PORT`.
- `npm test`: currently a placeholder that exits with an error; no automated test suite is configured.

## Rules

1. Write characterization tests before changing behaviour.
2. Change only the module the ticket is about.
3. Tests must never read or write `data/db.json`; use isolated test data.
4. Add no dependencies.
