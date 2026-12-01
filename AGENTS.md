# Repository Guidelines

## Project Structure & Module Organization

- `server.js` serves the browser UI, mounts the Express routers under `/api`, and serves printable invoices. `config.js` defines the port, shop details, GST rates, and coupons.
- `routes/` handles HTTP requests. Put reusable business logic in `lib/`, which contains pricing, tax, inventory, Khata, invoicing, reporting, and persistence.
- `public/` contains the browser HTML, CSS, and JavaScript. `data/db.json` is the writable datastore for products, orders, customer balances, settlements, and audit entries. See `docs/architecture.svg` for the order flow.

## Development Commands

- `npm install` installs the dependencies from `package.json`.
- `npm start` runs `node server.js`. Open `http://localhost:3000` by default. Set `PORT` to use another port.
- `npm test` runs a placeholder that exits with an error. There is no build script. Express serves the assets directly.

## Coding Style & Naming

Match the surrounding JavaScript. Use two-space indentation, single quotes, semicolons, camelCase function names, and CommonJS modules (`require` and `exports`). Keep module filenames lowercase, as in `lib/pricing.js`. Follow the existing styles in `public/css/style.css` for UI changes. There is no configured formatter or linter.

## Testing Guidelines

The repository has no test suite, test naming convention, or coverage threshold. For changes that write data, verify behavior in a disposable checkout because placing orders and recording settlements rewrite `data/db.json`. For pricing changes, check a mixed-GST cart with and without a coupon, inspect the saved order totals, and compare them with the printable invoice and GST reconciliation report. For Khata or inventory changes, check credit limits, stock changes, and cancellation.

## Commits & Pull Requests

Recent commits use short, lowercase summaries such as `support hsn gst slabs and coupon maxDiscount caps`. In your PR, describe the behavior change and how you verified it. Link the relevant issue when one exists. Include screenshots for browser or print layout changes, and call out changes to saved order fields or calculations.
