# AGENTS.md

## Stack
- **Runtime:** Node.js (CommonJS)
- **Web framework:** Express `^4.17.1` with `body-parser` `^1.19.0`
- **Frontend:** Vanilla HTML, CSS, and browser JavaScript served statically from `public/`
- **Storage:** Local JSON file (`data/db.json`) accessed via `lib/store.js`
- **Tests:** Built-in Node.js test runner (`node --test`, `node:test` + `node:assert/strict`) — zero external test dependencies

## Module Map
- `server.js` — Express app entry point; mounts `/api` routers, static `public/`, and `GET /orders/:id/invoice`
- `config.js` — Port, admin key, shop metadata, HSN GST slab mappings (`5%`, `12%`, `18%`), inventory defaults, and coupon definitions
- `routes/products.js` — `GET /api/products`, `GET /api/coupons`
- `routes/orders.js` — `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders`, `POST /api/orders/:id/cancel`
- `routes/customers.js` — `GET /api/customers`, `POST /api/customers/:id/settle`
- `routes/reports.js` — `GET /api/reports/dashboard`, `GET /api/reports/gst-reconciliation`, `POST /api/pricing/preview`, `GET /api/admin/export`
- `lib/store.js` — Reads/writes `data/db.json` and appends `auditLog` entries
- `lib/inventory.js` — Sellable stock calculation (`stock - reserved`), stock checks, reservation, release, and summary
- `lib/coupons.js` — Coupon normalization, validation, and capped discount calculation
- `lib/tax.js` — HSN GST rate resolution and CGST/SGST split
- `lib/pricing.js` — Cart subtotal, proportional coupon discount apportionment, and post-discount per-line GST calculation
- `lib/orders.js` — Order creation, lookup, date/status/search listing, and cancellation
- `lib/ledger.js` — Customer Khata balances, credit-limit checks, debits, reversals, and settlements
- `lib/invoice.js` — Printable HTML tax invoice calculation and rendering
- `lib/reports.js` — Dashboard summary and Invoice-vs-Ledger GST reconciliation
- `lib/dates.js` — `DD/MM/YYYY` formatting, date-picker normalization, and fiscal year helper

## Commands
- Install dependencies: `npm install` (do not commit `package-lock.json`)
- Start app: `npm start` (serves on `http://localhost:3000`)
- Run tests: `node --test`

## Rules
- Write characterization tests before changing behaviour.
- Change only the module(s) the ticket is about.
- Tests must never touch `data/db.json` (use in-memory fixtures or temporary copies only).
- Add no new dependencies (`package.json` stays unchanged).
