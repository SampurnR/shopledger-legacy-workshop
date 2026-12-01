# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is a Node.js/Express POS, Khata credit ledger, and GST invoicing app.

- `server.js` configures Express, serves `public/`, mounts `/api` routers, and handles `/orders/:id/invoice`.
- `routes/` contains product, order, customer, and report HTTP handlers.
- `lib/` contains pricing, tax, coupons, inventory, orders, ledger, invoice, reporting, date, and storage logic. Keep business calculations here rather than in routers or browser code.
- `public/` contains `index.html`, `js/app.js`, and `css/style.css`; there is no frontend build pipeline.
- `config.js` holds shop details and business settings. `data/db.json` stores all records and ID counters. See `docs/architecture.svg` for the module map and order flow.
- No test directory or automated test framework currently exists.

## Build, Test, and Development Commands

Run commands from this directory:

- `npm install`: install dependencies declared in `package.json`.
- `npm start`: run `node server.js`; the default URL is `http://localhost:3000`. Override the port with `PORT`, for example `$env:PORT=3001` in PowerShell.
- `npm test`: currently prints “Error: no test specified” and exits unsuccessfully; it is not a working test suite.

No build, lint, or formatting scripts are configured.

## Coding Style & Naming Conventions

Follow existing JavaScript: two-space indentation, semicolons, single-quoted strings, CommonJS `require()`/`exports`, and camelCase functions and variables. Use lowercase module filenames such as `pricing.js`. Avoid unrelated style rewrites. Resolve product prices server-side; preserve item snapshots when creating orders.

## Testing Guidelines

There is no coverage threshold. For new tests, prefer Node's built-in `node:test`, use `test/*.test.js`, and run `node --test`. Cover mixed GST slabs, coupon thresholds/caps, rounding, stock depletion/cancellation, Khata limits, and numeric settlements. Compare checkout totals with `invoice.computeInvoiceFigures()`; these currently use separate calculations. Exercise write paths only in an isolated checkout with disposable `data/db.json`.

## Commit & Pull Request Guidelines

History uses short, lowercase descriptive subjects, such as `invoice page for accountant`; no Conventional Commits pattern is established. Keep commits focused. PRs should explain behavior changes, link relevant tickets, record validation and known gaps, and include screenshots for UI/invoice changes. These are contributor recommendations; no PR template exists.

## Data & Configuration Safety

Storage synchronously rewrites the entire JSON database. Do not commit incidental transaction changes, customer information, or credentials. Never treat the hardcoded admin key as production authentication. Identify configuration or data migration requirements explicitly.
