# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is a small Node.js/Express POS, Khata ledger, inventory, and GST invoicing app. `server.js` configures Express and mounts routers. HTTP handlers live in `routes/`; business logic is separated into `lib/` modules for orders, inventory, pricing, tax, coupons, ledger, invoices, reports, dates, and JSON storage. The browser interface and assets are in `public/`. Shop and tax settings are in `config.js`, and the application data is stored in `data/db.json`. Tests live in `test/`; architecture reference: `docs/architecture.svg`.

## Build, Test, and Development Commands

- `npm start` starts the Express server using `node server.js` (default port 3000; override with `PORT`).
- `npm test` is currently a placeholder that exits with “no test specified”; it does not run tests.

There is no build, lint, or formatter command configured in `package.json`. Do not treat a successful `npm test` as validation until a real test suite is added.

## Coding Style & Naming Conventions

Follow the existing CommonJS style (`require`, `module.exports`), two-space indentation, single-quoted strings, and semicolons. Use lower camelCase for functions and variables, descriptive filenames such as `inventory.js`, and route modules named for their resource (for example, `routes/orders.js`). Keep HTTP parsing and responses in routes; put reusable domain behavior in `lib/`. Preserve the existing data field names (`id`, `qty`, `stock`, `reserved`) when changing order and inventory behavior.

## Testing Guidelines

Tests use Node's built-in `node:test` and live in `test/*.test.js`; run the suite with `node --test`. No coverage target, lint tool, or formatter is configured. `npm test` remains a placeholder and does not run the suite.

## Commit & Pull Request Guidelines

Recent history uses short, imperative feature summaries (for example, “support hsn gst slabs and coupon maxDiscount caps”); no formal prefix convention is evident. Use a concise subject describing the change. Pull requests should explain user-visible behavior, note data/schema implications, and include screenshots for UI changes. Call out inventory, tax, ledger, and cancellation effects explicitly, and describe manual or automated validation performed.

## Security & Data Handling

`data/db.json` is the application’s persistent business data. Avoid committing real customer/payment data or overwriting local records during development. Configuration currently contains shop details and a hard-coded admin key; do not add secrets to source control, and flag authentication or data-integrity implications when modifying admin or persistence code.
