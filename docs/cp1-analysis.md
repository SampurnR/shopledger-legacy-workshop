# CP1 — ShopLedger, explained (read-only analysis)

> Written 29 Nov 2026 as Checkpoint 1 of the Build with Codex workshop.
> Ticket in scope: **Ticket 1 — GST invoice totals do not match what the customer was billed.**
> No files were changed to produce this analysis. "I am sure" = verified by reading
> the code and running the numbers; "I suspect" = plausible, not verified.

## What the app does

ShopLedger is a small wholesale & retail billing app for "Corner Shop Kirana &
Wholesale" (Pune, Maharashtra). One Express server serves a single-page UI and a
JSON API. The whole "database" is one JSON file, `data/db.json` (12 products,
5 customers, 8 seeded orders, settlements, audit log).

Four tabs in the UI (`public/js/app.js`, tabs `new` / `orders` / `khata` / `audit`):

- **New Order (POS)** — 12-SKU catalog in 4 categories, live cart tax preview,
  promo coupons, Khata (credit) billing.
- **Order History** — 8 past orders (#1001–#1008), search/status/date filters,
  order cancellation, printable GST tax invoice per order.
- **Customer Khata** — 5 customer credit accounts, balances, settlements.
- **GST Audit** — dashboard KPIs plus an Accountant Invoice vs. Ledger
  reconciliation table. It flags **7 of 8 orders as mismatched** — that is
  Ticket 1.

## Module map

```
server.js            Express bootstrap; static public/; mounts /api routers;
                     GET /orders/:id/invoice -> invoice.render()
config.js            shop details, GST HSN slabs, coupon definitions,
                     hardcoded adminKey
data/db.json         the database (products, customers, orders, settlements,
                     auditLog, nextOrderId, nextSettlementId)
public/              index.html + css/style.css + js/app.js (SPA, 4 tabs)
routes/
  products.js        GET  /api/products, GET /api/coupons
  orders.js          GET  /api/orders, GET /api/orders/:id,
                     POST /api/orders, POST /api/orders/:id/cancel
  customers.js       GET  /api/customers, POST /api/customers/:id/settle
  reports.js         GET  /api/reports/dashboard,
                     GET  /api/reports/gst-reconciliation,
                     POST /api/pricing/preview,
                     GET  /api/admin/export (key-gated)
lib/
  store.js           read()/write() the JSON file (sync); appendAudit()
  pricing.js         computeTotals() — the CHECKOUT math (source of truth)
  tax.js             getRateForItem() — HSN slab -> rate; splitCgstSgst()
  coupons.js         validate()/calculateDiscount() — caps enforced here
  invoice.js         computeInvoiceFigures() + render() — the INVOICE math
                     (Ticket 1 lives here; it does NOT reuse pricing.js)
  inventory.js       getSellableStock()/check()/reserve()/release()/summarize()
  orders.js          add()/get()/cancel()/list()
  ledger.js          Khata balances, chargeOrderToKhata(),
                     reverseOrderDebit(), recordSettlement()
  reports.js         getDashboardSummary(), getGstReconciliation()
  dates.js           DD/MM/YYYY helpers, normalizeDateKey()
```

## Walkthrough: what happens when an order is placed

`POST /api/orders` (`routes/orders.js`):

1. Items are resolved against `db.products` by id; each line stores
   `id, sku, name, hsn, price, qty` (note: **no `gstRate` on the line** —
   the HSN code is the only tax signal).
2. `inventory.check()` verifies sellable stock (`stock - reserved`).
3. Coupon is normalized + validated (`coupons.validate()`; min-order enforced).
4. `pricing.computeTotals(items, coupon)` computes the money:
   - subtotal → discount via `coupons.calculateDiscount()` (percent caps
     enforced, e.g. SAVE10 max ₹150) → discount apportioned across lines
     proportionally → per-line GST from `tax.getRateForItem()` (HSN slab:
     5% / 12% / 18%) applied to the **post-discount** taxable value.
5. `paymentMode === 'khata'` → `ledger.chargeOrderToKhata()` checks the
   customer's credit limit and debits the account.
6. `inventory.reserve()` deducts quantities from physical stock.
7. `orders.add()` stores the order **with the computed figures frozen on it**
   (`subtotal, discount, tax, total`).
8. Audit entry appended; whole `db.json` rewritten (`store.write()`).

The invoice is a *separate* computation: `GET /orders/:id/invoice` calls
`invoice.computeInvoiceFigures(order)`, which re-derives subtotal, tax,
discount and total from the order's items — but with its own logic (see
Ticket 1). `reports.getGstReconciliation()` compares the two and flags any
order where invoice total/tax differs from the stored ledger figures.

## Ticket 1 — root cause (verified by running the numbers)

`lib/invoice.js` `computeInvoiceFigures()` diverges from the checkout math in
three ways:

1. **Wrong GST rate.** It uses `it.gstRate ? it.gstRate / 100 :
   config.tax.defaultRate`. Order lines carry no `gstRate` field, so every
   line falls back to the 18% default — 5% and 12% HSN items are taxed at
   18% on the invoice. It never consults `tax.getRateForItem()` / the HSN
   slabs. (Order #1001, #1007: no coupon, yet invoice tax is higher.)
2. **Discount cap ignored, wrong base.** Percent discount is computed as
   `(sub + tax) * value / 100` — on subtotal *plus tax*, with no
   `maxDiscount` cap. Checkout computes it on the subtotal only, capped
   (SAVE10: max ₹150). Order #1004 (SAVE10 on ₹2,240): ledger discount
   ₹150.00, invoice discount ₹264.32.
3. **Tax on gross, not on post-discount value.** The invoice taxes the full
   line gross and then subtracts the discount from the total. Checkout
   apportions the discount across lines first and taxes the discounted
   value. Order #1002: ledger ₹963.90 (tax ₹45.90) vs invoice ₹1,083.24
   (tax ₹183.60) — exactly the ticket's numbers.

Reproduction (run against the seeded data, read-only): 7 of 8 orders
mismatch; only #1008 matches (all 18% items, no coupon). `pricing.
computeTotals()` reproduces the stored ledger figures **exactly** for all
8 orders, so the checkout path is the source of truth and the invoice must
be brought in line with it — not the other way round.

## Risky / out of date — I am sure

- **`config.adminKey` is hardcoded in the repo** (`'shopledger-admin-2021'`)
  and `GET /api/admin/export?key=...` dumps the entire database to anyone
  who reads `config.js`. The key is not a secret.
- **No authentication anywhere.** Every `/api` route except the admin export
  is open; anyone on the network can create/cancel orders and settle Khata
  balances.
- **The JSON file is the database, with synchronous whole-file read/write
  and no locking** (`lib/store.js`). Two concurrent writes can clobber each
  other; a crash mid-write corrupts the only copy. There is no backup.
- **Invoice and checkout compute the same money twice, differently**
  (Ticket 1). Any future pricing change has to be made in two places.
- **No tests at all.** `npm test` is a stub that prints an error and exits 1.
- **Dependencies are 2021-era**: Express 4.17.1, body-parser 1.19.0. No
  lockfile is committed (`package-lock.json` is created by `npm install`
  and must not be committed per the workshop rules).
- **Dead code**: `server.js` has a commented-out `/api/orders/:id/pdf`
  route ("never finished").
- **Dates are DD/MM/YYYY strings** (`lib/dates.js`). `orders.list()` sorts
  them with plain string comparison, so cross-month ordering is wrong:
  "30/01/2022" compares greater than "15/03/2022", so the January order
  is listed above (as if newer than) the March order. That is part of
  Ticket 3, not Ticket 1.

## Risky / out of date — I suspect

- `inventory.release()` looks up `items[i].productId`, but order lines store
  the product under `id` — cancelling an order probably never returns stock.
  (Ticket 2's territory; not verified by running it.)
- `ledger.recordSettlement()` does `c.totalSettled + amount` where `amount`
  comes straight from the request body — a string amount would concatenate
  instead of adding. (Ticket 3's territory; not verified by running it.)
- `inventory.check()` rejects `qty >= sellable`, so buying exactly the last
  sellable unit fails. (Ticket 2's territory; visible in the code.)
- The seeded `data/db.json` doubles as the test fixture and the live demo
  data; placing orders in the demo mutates a tracked file, and the only
  recovery is `git checkout data/db.json`.
- `store.write()` rewrites the whole file on every order/cancel/settlement,
  so the audit log (capped at 100 entries) is the only change history.
