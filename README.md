# ShopLedger

ShopLedger is a small Express application for a single shop. It provides a point-of-sale screen, product stock view, order history and cancellation, customer Khata balances and settlements, GST reconciliation, and printable invoices.

## Run locally

Requires Node.js 18 or newer and npm.

In PowerShell, set a private password for the current terminal and start the app:

```powershell
$env:SHOPLEDGER_PASSWORD = 'replace-with-a-long-random-password'
$env:SHOPLEDGER_USER = 'admin' # optional; defaults to admin
npm ci
npm start
```

Open `http://127.0.0.1:3000`. The browser will ask for the configured username and password. The server binds to loopback by default. `HOST` and `PORT` can override the bind address and port. Do not bind this plain-HTTP app to a LAN or public interface; it has no TLS support. Put it behind an HTTPS reverse proxy and a suitable access-control layer before making it remotely reachable.

## Project map

- `server.js` wires authentication, JSON parsing, static assets, API routers, and the printable invoice route.
- `public/index.html`, `public/js/app.js`, and `public/css/style.css` implement the browser UI.
- `routes/products.js` reads catalog and coupon data; `routes/orders.js` handles order creation, listing, and cancellation; `routes/customers.js` handles Khata balances and settlements; `routes/reports.js` serves dashboard, pricing-preview, GST-reconciliation, and export endpoints.
- `lib/inventory.js`, `lib/pricing.js`, `lib/tax.js`, `lib/coupons.js`, `lib/ledger.js`, and `lib/orders.js` contain the main business rules.
- `lib/reports.js`, `lib/invoice.js`, and `lib/dates.js` build summaries, invoices, and date keys.
- `lib/store.js` reads and writes `data/db.json`, which is the entire persistence layer.

## Order flow

1. The POS loads products and customers from the API. It posts cart contents to `/api/pricing/preview` for a server-side price preview.
2. On submit, `routes/orders.js` reloads product records from `data/db.json`; it takes prices and tax rates from the server-side catalog, validates item IDs and integer quantities, checks combined stock demand, validates coupons, and computes tax and totals.
3. Khata orders check the customer's credit limit and update their billed total. Inventory is decremented, an order and audit event are added, and the JSON database is atomically replaced.
4. The browser refreshes the catalog and dashboard and provides a link to the invoice route. Cancellation restores the sold quantities and reverses a Khata debit.

## API outline

All routes require HTTP Basic authentication using `SHOPLEDGER_USER` and `SHOPLEDGER_PASSWORD` (user defaults to `admin`).

- `GET /api/products`, `GET /api/coupons`
- `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders`, `POST /api/orders/:id/cancel`
- `GET /api/customers`, `POST /api/customers/:id/settle`
- `GET /api/reports/dashboard`, `GET /api/reports/gst-reconciliation`, `POST /api/pricing/preview`, `GET /api/admin/export`
- `GET /orders/:id/invoice`

## Data and operational limits

- `data/db.json` is tracked in Git and contains the current catalog, orders, customer ledger, settlements, and audit log. Keep real business data out of commits and shared repositories.
- Writes use a temporary file followed by a rename to avoid readers seeing a partially written JSON document. This is still a single-process, small-installation store; it does not provide database transactions, concurrent multi-process coordination, backups, or recovery tooling.
- `npm test` checks every order in `data/db.json` against the invoice calculation and verifies the rendered invoice has no reconciliation warning. This is a focused invoice check, not a full route or browser test suite.
- New orders save their line GST rates and applied discount. Invoice calculations use those saved values, so later coupon or tax configuration changes do not alter new invoices. Older orders without a saved line GST rate still use the current HSN tax table.
