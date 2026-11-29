# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is a Node.js/Express billing, inventory, and customer-ledger application. `server.js` wires middleware and route modules. Keep HTTP concerns in `routes/` (`products.js`, `orders.js`, `customers.js`, `reports.js`) and business rules in `lib/` (pricing, inventory, tax, ledger, invoices, and date helpers). Runtime data lives in `data/db.json`; treat it as development seed/state, not a source for secrets. The browser UI is plain HTML, CSS, and JavaScript under `public/`. `config.js` holds shop, tax, and inventory defaults, and `docs/architecture.svg` contains the architecture reference.

## Build, Test, and Development Commands

- `npm install` installs the Express and body-parser dependencies.
- `npm start` runs `node server.js`; visit `http://localhost:3000`.
- `node --test` runs the repository's Node.js characterization tests.
- `node --check server.js` (or replace with any changed `.js` file) catches JavaScript syntax errors.

`npm test` currently exits with an error; use `node --test` until the package script is updated. Exercise affected API flows locally and verify the corresponding UI path before submitting changes.

## Coding Style & Naming Conventions

Match the existing ES5 CommonJS style: use `var`, `require`, `module.exports`, and `function` callbacks rather than introducing a new module system or transpilation. Use two-space indentation, single quotes, semicolons, and descriptive camelCase names such as `paymentMode` and `customerId`. Name route files after their resource and keep route handlers thin; put reusable domain behavior in a focused `lib/<domain>.js` module. Preserve user-facing API error shapes, for example `{ error: 'Order not found' }`.

## Testing Guidelines

For backend changes, start the app and test the changed endpoint with valid and invalid input (including stock, coupon, and khata edge cases where relevant). Check that writes leave `data/db.json` consistent and that cancelling an order restores inventory. For UI changes, verify the affected tab in `public/index.html` and use the browser network panel to confirm API responses. Add a test command and focused tests when introducing a test framework.

## Commit & Pull Request Guidelines

Recent commits use short, imperative, lowercase summaries, such as `erp dashboard redesign, date range filter, and reports`. Keep commits scoped to one behavior and describe the user-visible change. Pull requests should explain the affected workflow, note data/configuration changes, link the relevant issue when available, and include screenshots for UI changes. Call out manual verification performed and avoid committing local runtime-data changes unless they are intentional seed updates.
