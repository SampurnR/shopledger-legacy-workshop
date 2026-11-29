# Repository Guidelines

## Project Structure & Module Organization

This is a small Express application. `server.js` wires the app and serves `public/` (HTML, browser JavaScript, and CSS). HTTP handlers live in `routes/`; business logic is in `lib/` (orders, inventory, pricing, tax, coupons, ledger, reports, dates, invoices, and JSON storage). `config.js` contains shop, tax, inventory, and coupon settings. `data/db.json` is the local application data store. `docs/` contains repository documentation. There is no separate test directory in the current tree.

## Build, Test, and Development Commands

- `npm start` — start the Express app locally at the configured port (defaults to 3000).
- `npm test` — currently a placeholder that exits with “no test specified”; it does not run a test suite.

There is no build script or configured linter/formatter. Do not assume generated assets or compiled output.

## Coding Style & Naming Conventions

Follow the existing CommonJS JavaScript style: `require`/`module.exports`, semicolons, single-quoted strings, and two-space indentation. Use lower camel case for variables and functions; route and module filenames are lowercase and descriptive (for example, `routes/orders.js`, `lib/inventory.js`). Keep HTTP parsing in route handlers and reusable business rules in `lib/`. Preserve the app’s existing API and JSON data shapes unless a change intentionally updates their callers and stored data.

## Testing Guidelines

No test framework, test files, or coverage requirement is configured. For changes, manually verify the affected flow and document what you checked. If adding tests, introduce a test framework and runnable package script as part of that change; use clear names describing the behavior under test.

## Commit & Pull Request Guidelines

Recent history uses short, lowercase, descriptive commit subjects (for example, `invoice page for accountant`). Keep commits focused and use a concise imperative or feature summary. Pull requests should explain the behavior changed, list validation performed, and include screenshots for visible UI changes. Link related issues when available; no repository-specific PR template or mandatory issue convention is present.

## Security & Data Handling

`data/db.json` is live local application state and is rewritten by the storage module. Avoid committing incidental data changes; use a disposable copy when exercising write flows. Keep secrets out of source control: configuration currently includes a hard-coded admin key, so do not copy it into new integrations or documentation intended for public distribution.
