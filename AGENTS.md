# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is a Node.js/Express point-of-sale application. `server.js` configures the HTTP app; `routes/` contains product, order, customer, and report endpoints; `lib/` holds pricing, tax, inventory, coupon, ledger, invoice, report, date, order, and JSON-store logic. The browser interface is in `public/` (`index.html`, `js/app.js`, `css/style.css`). `config.js` contains shop and business settings. `data/db.json` is the local application database; do not use it as a fixture for changes that mutate live data.

## Build, Test, and Development Commands

- `npm start` starts the server on port 3000 by default. Set `PORT` to use another port.
- `npm test` is currently a placeholder that exits with an error; it does not run tests.
- No build, lint, or formatting scripts are configured. The project uses CommonJS JavaScript and has no declared development dependencies.

When adding tests, use Node's built-in `node:test` runner unless the project adopts another framework, and document the command that runs them.

## Coding Style & Naming Conventions

Match the existing style: two-space indentation, semicolons, single-quoted strings, CommonJS `require`/`module.exports`, and callback-based Express handlers. Use lowercase descriptive filenames such as `pricing.js`; exported functions use camelCase. Keep route handlers focused on request validation and orchestration, with reusable business rules in `lib/`. No formatter or linter is configured, so keep diffs consistent with adjacent code.

## Testing Guidelines

There is no existing test suite or coverage requirement. Add focused tests for changes to totals, GST slabs, coupon limits, stock reservation, order cancellation, and Khata balances. Prefer `*.test.js` names and deterministic in-memory fixtures or copied data; tests should not modify `data/db.json`. Run the documented test command before submitting changes.

## Commit & Pull Request Guidelines

Git history is not present in this checkout, so no repository-specific commit convention can be confirmed. Use a short imperative subject, for example `Fix invoice GST slab calculation`. Pull requests should explain the behavior changed, list verification performed, link the relevant ticket, and include UI screenshots when browser-visible behavior changes.

## Security & Data Handling

Do not commit real customer or shop data, credentials, or production admin keys. The app stores data in `data/db.json` and currently has no database transaction layer; preserve existing records when making local changes and avoid running mutation flows against valuable data.
