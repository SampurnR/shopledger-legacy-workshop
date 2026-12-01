# Repository Guidelines

ShopLedger is a Node.js and Express point-of-sale app for retail and wholesale orders, Khata customer credit, and GST invoices.

## Project Structure

- `server.js` serves the browser UI, mounts the routers under `/api`, and handles printable invoices. `config.js` holds the port, shop details, tax slabs, and coupon rules.
- `routes/` handles HTTP requests for products, orders, customers, and reports. Keep reusable stock, pricing, ledger, and persistence rules in `lib/`.
- `public/index.html`, `public/js/app.js`, and `public/css/style.css` contain the browser UI. `data/db.json` is the tracked seed and the live writable store.

## Local Development

- `npm install` installs the dependencies declared in `package.json`.
- `npm start` runs `node server.js`. Open `http://localhost:3000` or set `PORT` before starting to use a different port. Restart the server after editing server-side code.
- `node --check lib/inventory.js` checks JavaScript syntax without running the app. There is no build step or configured linter or formatter.

## Code Style

Match nearby JavaScript with two-space indentation, single-quoted strings, semicolons, and camelCase names such as `getSellableStock`. Use CommonJS (`require`, `exports`, and `module.exports`) on the server. Keep browser code compatible with the existing plain JavaScript and static assets. Preserve persisted field names when changing orders or inventory. Order lines use `id` and `qty`, and products use `stock` and `reserved` for separate counts.

## Testing and Data Safety

`npm test` is a placeholder that exits with status 1. The repository has no test framework, test naming convention, or coverage target. Use a disposable checkout for smoke tests because placing orders, cancelling orders, and settling Khata balances rewrite `data/db.json`. For related changes, check stock and customer balances before and after the operation. Check the printable invoice and GST reconciliation when changing pricing. Keep real customer data and credentials out of commits.

## Commits and Pull Requests

Follow the history’s short, lowercase, descriptive subjects, such as `support hsn gst slabs and coupon maxDiscount caps`. In the PR, explain what changed and why, link the issue when available, and record the checks you ran. Include screenshots for visible UI changes and call out any change to persisted fields or billing behavior.
