# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is a Node.js/Express billing, inventory, and customer credit (Khata) application.

- `server.js` configures Express, serves `public/`, mounts routers under `/api`, and handles printable invoices.
- `routes/` contains products, orders, customers, and reports HTTP routers.
- `lib/` contains business logic for pricing, tax, coupons, inventory, orders, ledger, invoices, reports, dates, and JSON storage. Keep calculations here rather than duplicating them in routers or the UI.
- `public/index.html`, `public/js/app.js`, and `public/css/style.css` implement the browser UI without a frontend build step.
- `config.js` holds application settings; `data/db.json` stores persistent application data.
- `docs/architecture.svg` documents the architecture. No test directory currently exists.

## Build, Test, and Development Commands

- `npm install`: install dependencies.
- `npm start`: run `node server.js`; open `http://localhost:3000` by default.
- `PORT=3001 npm start`: run on another port.
- `node --check lib/invoice.js`: check JavaScript syntax; substitute each changed JavaScript file.
- `npm test`: currently runs a placeholder that exits with an error. It does not validate changes.

There are no build, watch, lint, or formatting scripts.

## Coding Style & Naming Conventions

Match the existing style: two-space indentation, semicolons, single-quoted JavaScript strings, `var` declarations, and CommonJS `require`/`exports`. Use camelCase for functions and variables and lowercase descriptive filenames such as `pricing.js`. Keep changes focused; avoid unrelated modernization. Preserve existing monetary rounding conventions when changing calculations.

## Testing Guidelines

No automated testing framework, coverage target, or test naming convention is configured. For business-logic fixes, add focused regression checks where practical and document how to run them. Suggested future test filenames are `test/<module>.test.js`.

Manually verify affected flows: order placement, coupons, GST totals, invoice reconciliation, stock changes, cancellation, and Khata settlements. Use a disposable checkout for write operations: requests can modify `data/db.json`.

## Commit & Pull Request Guidelines

History uses short, lowercase descriptive subjects, for example `invoice page for accountant`; no formal commit prefix convention is evident. Keep commits scoped to one change.

In pull requests, explain the problem and resulting behavior, link an issue when available, and record verification commands and results. Include screenshots for UI or invoice layout changes and representative expected totals for calculation changes.

## Configuration & Data Safety

Review `config.js` before deployment, especially its embedded admin key. Do not add real credentials or customer data. Avoid committing incidental changes to `data/db.json` from manual testing.
