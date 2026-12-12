# ShopLedger repository notes

## Stack and commands
- Node.js with Express; the browser UI is plain HTML, CSS and JavaScript.
- JSON persistence lives in `data/db.json` through `lib/store.js`.
- Run the app with `npm start` and open `http://localhost:3000`.
- Run the built-in tests with `node --test`.

## Module map
- `server.js` wires the UI, API routes and printable invoice route.
- `routes/` contains product, order, customer and report endpoints.
- `lib/pricing.js`, `coupons.js` and `tax.js` calculate checkout totals.
- `lib/invoice.js` renders invoice figures and HTML.
- `lib/inventory.js`, `orders.js`, `ledger.js`, `reports.js`, `dates.js` and `store.js` implement business operations and persistence.
- `config.js` holds shop, tax and inventory settings.

## Working rules
- Write characterization tests before changing behaviour.
- Change only the module(s) the selected ticket concerns.
- Tests must use in-memory data and must never touch `data/db.json`.
- Add no dependencies.
