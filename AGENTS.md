# ShopLedger

ShopLedger is a retail and wholesale point-of-sale app with inventory, Khata credit accounts, and GST invoicing. It uses Node.js and CommonJS, Express 4 with `body-parser`, and a browser UI written in HTML, CSS, and vanilla JavaScript. The app stores its data in a local JSON file. Use Node.js 22 or newer for the workshop.

## Module map

- `server.js` serves the UI from `public/`, mounts the API routers, and serves printable invoices.
- `routes/` handles products and coupons, orders, customers and settlements, and reports and pricing previews.
- `lib/pricing.js`, `lib/coupons.js`, and `lib/tax.js` calculate checkout totals. `lib/invoice.js` calculates and renders printable invoices. `lib/reports.js` compares invoice figures with recorded order totals.
- `lib/orders.js`, `lib/inventory.js`, `lib/ledger.js`, and `lib/dates.js` handle orders, stock, customer credit, and dates.
- `config.js` defines shop settings, GST slabs, and coupon rules. `lib/store.js` reads and writes `data/db.json` and adds audit entries.

## Commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install the existing dependencies. |
| `npm start` | Start ShopLedger at `http://localhost:3000` by default. |
| `node --test` | Run the tests with Node's built-in runner. |

In Windows PowerShell, `npm.cmd install` and `npm.cmd start` also work.

## Workshop rules

- Write characterization tests before changing behavior. Label tests that capture buggy behavior `CURRENT BEHAVIOUR`.
- Keep the fix as small as possible and limit it to the modules affected by the selected ticket.
- Use in-memory fixtures for unit tests. Tests must never read or write the repository's `data/db.json`. Use a temporary copy for manual reproduction that writes data.
- Add no dependencies.
