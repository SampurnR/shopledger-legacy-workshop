# Repository Guidelines

## Project Structure

- `server.js` serves the browser UI, mounts the Express API under `/api`, and handles printable invoices at `/orders/:id/invoice`.
- `routes/` contains the product, order, customer, and report endpoints. `lib/` contains pricing, GST, coupons, inventory, orders, dates, khata (customer credit), invoices, reporting, and JSON persistence.
- `public/` contains the HTML, CSS, and browser JavaScript. `config.js` holds shop, GST, coupon, and inventory settings. `data/db.json` stores products, orders, customer balances, settlements, and audit entries. See `docs/shopledger-architecture.png` for the module map.

## Development Commands

- `npm install` installs the dependencies declared in `package.json`.
- `npm start` runs `node server.js`. Open `http://localhost:3000` or set `PORT` to use another port. The browser assets are served directly and require no build step.
- `node --check routes/orders.js` checks JavaScript syntax. Substitute the path of each changed JavaScript file.

## Coding Style

Match nearby code. Use two-space indentation, single quotes, semicolons, and camelCase names. Server modules use CommonJS (`require` and `exports`), and the browser code uses plain JavaScript. Keep HTTP request and response handling in `routes/` and reusable business rules in `lib/`. The repo has no configured linter or formatter.

## Testing and Local Data

`npm test` is a placeholder that exits with an error. There is no test directory, framework, naming convention, or coverage threshold. For manual checks, use a disposable checkout or back up `data/db.json` first because order placement, cancellation, and settlement rewrite it. For billing changes, compare the cart preview, saved order, printable invoice, and GST reconciliation. For inventory or khata changes, verify both the original transaction and its reversal when applicable.

## Commits and Pull Requests

Recent commits use short, lowercase, feature-focused subjects such as `invoice page for accountant`. Follow that pattern. In the PR description, explain the behavior change and how you verified it. Link the related issue when one exists and include screenshots for visible UI changes. Call out changes to stored records or billing calculations so reviewers can reproduce the impact.
