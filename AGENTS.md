# ShopLedger

## Stack

- Node.js application using Express 4 and `body-parser` for JSON request bodies.
- Browser UI is plain HTML, CSS, and JavaScript under `public/`.
- Application records are stored in `data/db.json` through `lib/store.js`.
- No database server or frontend build system is configured.

## Module map

- `server.js`: configures Express, serves the UI, mounts API routes, and serves printable invoices.
- `routes/`: `orders.js` handles order operations; `products.js` serves products and coupons; `customers.js` handles Khata customers and settlements; `reports.js` serves dashboard, pricing preview, GST reconciliation, and export endpoints.
- `lib/`: `store.js` reads/writes JSON and audit events; `orders.js` manages orders; `inventory.js` handles stock; `pricing.js`, `tax.js`, and `coupons.js` calculate order amounts; `ledger.js` handles customer credit and settlements; `invoice.js` renders printable invoices; `reports.js` builds summaries and reconciliation; `dates.js` provides date helpers.
- `config.js`: port, shop details, tax slabs, inventory defaults, coupons, and admin export key.
- `data/db.json`: current product, customer, order, settlement, and audit data.

## Commands

- `npm start`: runs `node server.js`.
- `npm test`: currently exits with “Error: no test specified”; no test suite is configured.

## Working rules

- Write characterization tests before changing behaviour.
- Change only the module the ticket is about.
- Tests never touch `data/db.json`.
- Add no dependencies.
