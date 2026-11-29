# AGENTS.md — ShopLedger

Standing instructions for working on this codebase. Only what is true today
(29 Nov 2026).

## Stack

- Node.js (v24 verified) + Express 4.17.1 + body-parser 1.19.0. No other
  dependencies. No build step, no TypeScript, no test framework installed.
- Tests use the built-in `node:test` runner (Node >= 18). No new dependencies.
- Data store: a single JSON file, `data/db.json` (products, customers,
  orders, settlements, audit log). Read/write is synchronous whole-file
  (`lib/store.js`), no locking.

## Module map (short)

- `server.js` — Express bootstrap; serves `public/`; mounts `/api` routers;
  `GET /orders/:id/invoice` renders the printable tax invoice.
- `config.js` — shop details, GST HSN slabs (5/12/18%), coupon definitions,
  hardcoded `adminKey`.
- `routes/` — `products.js` (products, coupons), `orders.js` (orders, cancel),
  `customers.js` (customers, Khata settlements), `reports.js` (dashboard,
  GST reconciliation, pricing preview, key-gated admin export).
- `lib/` — `pricing.js` (checkout totals — the source of truth for money),
  `tax.js` (HSN slab rates, CGST/SGST split), `coupons.js` (validation,
  discount incl. caps), `invoice.js` (invoice figures + HTML render),
  `inventory.js` (sellable stock, check/reserve/release), `orders.js`
  (order CRUD/list), `ledger.js` (Khata balances), `reports.js`
  (dashboard summary, GST reconciliation), `dates.js` (DD/MM/YYYY helpers),
  `store.js` (JSON file read/write, audit log).
- `public/` — single-page UI, 4 tabs: New Order (POS), Order History,
  Customer Khata, GST Audit.
- `docs/` — `cp1-analysis.md` (read-only codebase analysis),
  `architecture.svg` (architecture diagram).

## Commands

- `npm install` — install dependencies (creates `package-lock.json`;
  do not commit it).
- `npm start` — serve on http://localhost:3000.
- `node --test` — run the test suite (`test/`). There is no `npm test`
  script; the `test` script in package.json is a stub that errors.
- `git checkout data/db.json` — restore the seeded database after any demo
  order mutated it.

## Rules

1. **Write characterization tests before changing behaviour.** Pin what the
   code does today first (including wrong behaviour, named
   "CURRENT BEHAVIOUR"), then fix.
2. **Change only the module the ticket is about.** Ticket 1 is the invoice
   engine (`lib/invoice.js`). Do not fix other tickets' modules in the same
   change.
3. **Tests never touch `data/db.json`.** Use in-memory data only. The
   seeded file is both the demo data and the only copy — never mutate it
   in tests; restore it with `git checkout data/db.json` if a demo run
   touched it.
4. **Add no dependencies.** Use Node built-ins only (`node:test`,
   `node:assert`).

## Known facts (verified, not folklore)

- Checkout math (`lib/pricing.js` `computeTotals`) is the source of truth:
  discount apportioned across lines, GST per HSN slab on the post-discount
  taxable value, percent-coupon caps enforced via `lib/coupons.js`.
- Invoice math (`lib/invoice.js` `computeInvoiceFigures`) historically
  diverged from checkout (Ticket 1: 18% default rate, discount on
  subtotal+tax, cap ignored, tax on gross). Fixed on branch `fix/shop` by
  delegating to `pricing.computeTotals()`; see the PR for details.
- Order line items carry `hsn` but no `gstRate` field.
- `config.adminKey` is hardcoded in the repo; treat the admin export as
  public. There is no authentication on any route.
