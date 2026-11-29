# ShopLedger

## Stack

- Node.js CommonJS server using Express 4 and `body-parser`.
- Browser UI built from static HTML, CSS, and JavaScript in `public/`.
- Data is stored in `data/db.json`; `lib/store.js` reads and writes it synchronously.
- The app has no configured test framework or test suite.

## Module map

- `server.js` creates the Express app, serves `public/`, mounts API routers, and serves printable invoices.
- `config.js` contains the port, shop details, tax slabs, inventory defaults, and coupons.
- `routes/`: `products.js` serves products and coupons; `orders.js` handles order creation, listing, and cancellation; `customers.js` handles customer reads and settlements; `reports.js` handles dashboard, pricing preview, GST reconciliation, and export endpoints.
- `lib/`: `orders.js` manages order records; `inventory.js` handles stock; `pricing.js`, `tax.js`, and `coupons.js` calculate totals; `ledger.js` manages Khata balances and settlements; `reports.js` builds report data; `invoice.js` calculates and renders invoices; `dates.js` provides date helpers; `store.js` handles JSON persistence and audit entries.
- `public/`: `index.html`, `js/app.js`, and `css/style.css` make up the browser UI.
- `data/db.json` holds the current app data.

## Commands

- `npm start` — runs `node server.js` and starts the server.
- `npm test` — currently runs a placeholder that prints `Error: no test specified` and exits with failure; no test suite is configured.

## Change rules

- Write characterization tests before changing behaviour.
- Change only the module the ticket is about.
- Tests must never touch `data/db.json`.
- Add no dependencies.
