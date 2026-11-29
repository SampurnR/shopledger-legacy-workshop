# Repository Guidelines

## Project Structure & Module Organization

- `server.js` starts the Express app, serves `public/`, and mounts the API routers.
- `routes/` contains endpoint handlers for products, orders, customers, and reports.
- `lib/` contains domain logic: inventory, pricing, tax, coupons, orders, Khata ledger, invoices, reports, dates, and JSON storage.
- `public/` holds the browser UI (`index.html`, `js/app.js`, `css/style.css`). `data/db.json` stores products, orders, customers, settlements, and audit history. `config.js` contains shop and application settings.
- There is no test directory in the repository. `docs/architecture.svg` diagrams the current module layout.

## Build, Test, and Development Commands

- `npm start` runs `node server.js` and starts the local Express server (default port 3000; `PORT` can override it).
- `npm test` is currently a placeholder that exits with an error; no build, lint, or test framework is configured. Do not treat it as a passing test suite.

## Coding Style & Naming Conventions

Follow the existing CommonJS JavaScript style: two-space indentation, single-quoted strings, semicolons, and `camelCase` for functions and variables. Keep HTTP handling in the matching file under `routes/`; put reusable business logic in `lib/`. Use descriptive, lowercase filenames such as `inventory.js` and `orders.js`. No formatter or linter is configured, so match nearby code and keep changes focused.

## Testing Guidelines

No automated tests or coverage requirements are present. For behavior changes, describe the checks performed and include concrete manual steps where applicable. If adding a test framework, document its command and conventions in the same change.

## Commits and Pull Requests

Recent history uses short, lowercase, descriptive commit subjects (for example, `invoice page for accountant`), without a visible prefix convention. Keep commits similarly focused. Pull requests should explain the user-visible or data-flow change, list verification steps, link related work when available, and include a screenshot for UI changes.

## Security and Data Handling

Treat `data/db.json` as application data: avoid resetting or replacing it casually, and do not include real customer data in examples or screenshots. Shop details, tax slabs, coupon rules, and an admin key currently live in `config.js`; avoid exposing sensitive values in logs or new endpoints.
