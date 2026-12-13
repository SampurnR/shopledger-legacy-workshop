# Repository Guidelines

## Project Structure & Module Organization

The application is a small Node.js/Express POS. `server.js` wires middleware, serves `public/`, and mounts the API routers in `routes/`. Business logic lives in `lib/` (orders, inventory, pricing, tax, coupons, ledger, reports, invoices, dates, and JSON storage). `config.js` contains shop and application settings. `data/db.json` is the local sample database; `docs/architecture.svg` diagrams the app. There is currently no test directory.

## Build, Test, and Development Commands

- `npm install` installs dependencies from `package.json`.
- `npm start` runs `node server.js` on port 3000 by default; set `PORT` to override it.
- `npm test` is a placeholder that exits with an error because no test suite is configured.

There is no separate build step. Treat `data/db.json` as mutable application data; avoid using it for experiments.

## Coding Style & Naming Conventions

Match the existing CommonJS JavaScript style: two-space indentation, semicolons, single quotes, `var`, and camelCase for functions and variables. Use lowercase filenames such as `inventory.js`; name route modules by resource, such as `orders.js`. Keep HTTP coordination in `routes/` and reusable business rules in `lib/`. No formatter or linter is configured.

## Testing Guidelines

No test framework, test files, or coverage threshold is currently present. For behavior changes, add focused tests when introducing a test framework, and use temporary database copies for write-path checks. Never use the checked-in `data/db.json` as a test fixture that can be modified.

## Commit & Pull Request Guidelines

Recent commits use short, lowercase, descriptive summaries (for example, `invoice page for accountant`); no stricter convention is evident. Use a concise imperative summary. Pull requests should explain the behavior change, list relevant routes or modules, describe manual or automated checks, and include screenshots for UI changes. Call out any data-format or migration impact.

## Security & Configuration

Do not commit real customer data, secrets, or credentials. Review `config.js` before deployment: it currently contains an embedded admin key and shop details. Validate request data at the route boundary, and preserve database data when testing or changing persistence logic.
