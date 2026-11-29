# Repository Guidelines

## Project Structure

ShopLedger is a small Node.js and Express billing app. `server.js` starts the web server and mounts the API routes in `routes/`. Business rules live in `lib/` (orders, pricing, tax, inventory, coupons, ledger, invoices, and reports). The browser UI is plain HTML, CSS, and JavaScript in `public/`. `config.js` contains shop and tax settings. The JSON data store is `data/db.json`; the current automated regression test is `test/invoice.test.js`.

## Run and Test

- `npm start` — start the app at `http://localhost:3000` (or the port set by `PORT`).
- `npm test` — run the invoice and pricing regression checks.

There is no separate build or lint command configured. Tests use Node's built-in `assert` module and can be run directly with `node test/invoice.test.js`.

## Coding Style

Follow the existing CommonJS JavaScript style: use `require`/`module.exports`, two-space indentation, semicolons, and single-quoted strings. Existing code favors `var` and function expressions; match nearby code when making focused changes. Use descriptive, lower camelCase names for functions and variables. Keep HTTP handling in route files and reusable business logic in `lib/`.

## Testing Guidelines

Add regression cases to `test/invoice.test.js` for pricing, tax, and invoice behavior, or create a focused `*.test.js` file under `test/` for other modules. Use clear test descriptions and assertions for expected values and error cases. Run `npm test` after changes that affect calculations, invoices, or reports. Tests read the sample JSON store, so avoid adding tests that mutate and persist `data/db.json`.

## Commits and Pull Requests

Recent commits use short, imperative summaries, often with a conventional prefix such as `fix:` (for example, `fix: align invoice calculations with order pricing`). Follow that pattern. A pull request should explain the user-visible change, note relevant API or data changes, and include test results. Include a screenshot when changing the browser UI.

## Configuration and Data

Keep shop-specific values and GST slabs in `config.js`, not duplicated in route or UI logic. The app writes directly to `data/db.json`; preserve existing data shape and consider historical orders when changing billing calculations. Do not commit credentials or real customer information.
