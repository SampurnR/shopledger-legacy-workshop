# ShopLedger

## Stack

- Node.js using CommonJS modules.
- Express 4 with `body-parser` for JSON request bodies.
- Browser UI built with plain HTML, CSS, and JavaScript.
- JSON-file persistence in `data/db.json`.

## Module map

- `server.js`: creates the Express app, serves `public/`, mounts API routers, and serves printable invoice HTML.
- `routes/`: `orders.js` handles orders; `products.js` handles products and coupons; `customers.js` handles customers and settlements; `reports.js` handles dashboard, pricing preview, GST reconciliation, and export endpoints.
- `lib/`: `orders.js` order operations; `inventory.js` stock calculations; `pricing.js`, `tax.js`, and `coupons.js` checkout calculations; `ledger.js` customer credit and settlements; `store.js` JSON persistence and audit entries; `reports.js` summaries; `invoice.js` invoice rendering; `dates.js` date helpers.
- `config.js`: shop details, tax slabs, coupons, and other defaults.
- `public/`: browser UI (`index.html`, `js/app.js`, `css/style.css`).
- `data/db.json`: application records and ID counters.

## Commands

- `npm start` — runs `node server.js`.
- `npm test` — currently only prints `Error: no test specified` and exits with an error; no test suite is configured.

## Rules

1. Write characterization tests before changing behaviour.
2. Change only the module the ticket is about.
3. Tests must never touch `data/db.json`.
4. Add no dependencies.
