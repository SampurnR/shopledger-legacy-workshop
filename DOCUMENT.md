# ShopLedger project documentation

ShopLedger is a wholesale and retail point of sale, customer Khata credit ledger, and printable GST invoicing app for a Pune kirana and wholesale shop. The application uses Node.js, Express, CommonJS, and a plain HTML, CSS, and JavaScript browser UI. It persists data in a local JSON file.

## Run locally

Use a Node.js version that supports `node --test`. From the repository root, install the existing dependencies with `npm install`, run `npm start`, and open `http://localhost:3000`. Set `PORT` to use a different port. Orders, cancellations, and settlements made through the running app write to `data/db.json`.

## Operator workflows

| Screen | Workflow |
| --- | --- |
| POS | Search the 12-SKU seed catalog by name, SKU, or HSN, or filter by category. The catalog displays GST slabs and stock available after wholesale holds. Select quantities, choose a promo chip or enter a coupon, and review the live subtotal, discount, GST, and total. Bill a walk-in or select a registered customer, choose cash, UPI, or Khata, and place a completed or pending-dispatch order. |
| Order History | Search by order ID, customer, or coupon. Filter by status and date range, open a printable GST invoice, or cancel an order. Pending orders already deduct stock and, if applicable, charge Khata. |
| Khata | Review customer balances, credit limits, and recent receipts. Record a settlement by UPI, cash, or bank transfer. The balance is opening balance plus total billed minus total settled. |
| GST Audit | Compare recomputed Accountant Invoice figures with the saved Order Ledger. The warehouse matrix displays physical, reserved, and sellable quantities alongside reorder thresholds. The dashboard summarizes non-cancelled order totals, GST, discounts, pending orders, Khata receivables, and inventory. |

The checked-in fixture contains 12 products across four categories, five customers, four settlements, and orders #1001–#1008 dated December 2021 through March 2022. Order #1007 is pending. All eight orders match on GST and total in the current reconciliation report.

## Code and data flow

| Path | Responsibility |
| --- | --- |
| `server.js` | Sets up JSON request parsing, serves static browser assets, mounts API routers, and serves printable invoice HTML. Exports the Express app and starts listening when run directly. |
| `config.js` | Holds shop identity, port, HSN GST mapping and fallback, inventory defaults, coupon definitions, and export key configuration. |
| `public/index.html`, `public/js/app.js`, `public/css/style.css` | Define the screens and styles. Browser JavaScript holds the cart in memory, calls the server, and renders responses. |
| `routes/*.js` | Translate requests into catalog, order, settlement, pricing-preview, and reporting operations. |
| `lib/pricing.js`, `lib/tax.js`, `lib/coupons.js` | Calculate subtotals, normalize and validate coupons, apportion discounts, resolve GST, and round line and order amounts. |
| `lib/inventory.js`, `lib/orders.js`, `lib/ledger.js` | Calculate stock availability, apply stock changes, add and cancel orders, and manage customer credit and settlements. |
| `lib/invoice.js`, `lib/reports.js`, `lib/dates.js` | Render invoice HTML, build dashboard and reconciliation summaries, and handle date formatting and normalization. |
| `lib/store.js`, `data/db.json` | Synchronously read and rewrite the entire JSON store. The store contains products, customers, orders, settlements, audit log, and next-ID counters. Audit entries are newest-first and capped at 100. |

At checkout, `routes/orders.js` resolves item IDs against the catalog and builds order lines with SKU, name, HSN, unit price, and quantity. It checks sellable stock, validates the coupon, computes totals, checks and charges Khata when selected, deducts physical stock, creates the order, and saves it with an audit entry. The stock check uses sellable quantity, calculated as physical stock minus reserved stock, floored at zero. The held quantity represents wholesale quote reservations.

Pricing starts with quantity × unit price. It apportions the cart coupon across lines by their share of the subtotal and applies GST to each discounted line. The tax resolver uses a numeric line rate when present, then the configured HSN lookup, then the 18% fallback. The seed catalog spans 5%, 12%, and 18%. GST splits into CGST and SGST with rounding, and the payable total is subtotal minus discount plus GST. Active coupons are WELCOME (5%, up to ₹100), FLAT50 (₹50 from ₹300), SAVE10 (10% from ₹500, up to ₹150), and WHOLESALE15 (15% from ₹2,000, up to ₹400).

The Order Ledger figures are the subtotal, discount, tax, and total saved on the order at checkout. Invoice rendering recomputes from the saved line items and coupon code through the same pricing module, using the current configuration. The GST reconciliation skips cancelled orders and flags a row when either tax or total differs by at least ₹0.01. Its aggregate delta sums absolute total differences. The printable invoice shows a reconciliation notice for differences in total.

## HTTP endpoints

| Method and path | Inputs and response |
| --- | --- |
| `GET /api/products` | Optional `category` and `search`. Returns catalog rows with GST percentage and sellable stock. |
| `GET /api/coupons` | Lists active coupons and their thresholds and caps. |
| `POST /api/pricing/preview` | Accepts `items` with `id` and `qty`, plus optional `coupon`. Returns `totals` and `couponStatus`. An invalid coupon produces an undiscounted preview and a validation message. |
| `GET /api/orders` | Accepts `status`, `search`, `from`, and `to`. Returns matching stored orders. |
| `GET /api/orders/:id` | Fetches one stored order. Returns 404 for a missing ID. |
| `POST /api/orders` | Accepts `items` with `id` and `qty`, plus optional `coupon`, `customerId`, `customer`, `paymentMode`, and `status`. Returns the stored order with 201. Stock conflicts and rejected Khata charges return 409. |
| `POST /api/orders/:id/cancel` | Accepts optional `reason`. Marks the order cancelled, restores physical stock, and reverses its Khata debit where applicable. Returns 400 for missing or already-cancelled orders. |
| `GET /orders/:id/invoice` | Returns print-ready HTML with shop identity, HSN and GST per line, payment mode, status, and totals. Missing orders return 404. |
| `GET /api/customers` | Returns customer balance summaries and up to 25 recent settlements. |
| `POST /api/customers/:id/settle` | Accepts `amount`, optional `mode`, and optional `note`. Returns the customer and settlement with 201. |
| `GET /api/reports/dashboard` | Returns shop details, metrics, and up to 12 recent audit entries. |
| `GET /api/reports/gst-reconciliation` | Returns per-order comparison rows, mismatch count, and aggregate delta. |
| `GET /api/admin/export` | Returns the full store when the query key matches config. |

## Known legacy behavior

- The JSON store rewrites one file per mutation, with no transaction or cross-process locking. The storefront routes have no authentication middleware. The admin export uses a configured query key.

## Tests and invoice characterization

The invoice path (`lib/invoice.js`) uses `lib/pricing.js` to compute figures from order line items, matching the calculation used when the order is created. Pricing gets GST rates from `lib/tax.js` and applies coupon discounts to the subtotal before calculating tax.

The Node tests under `test/` use in-memory order and item objects; they do not load or mutate `data/db.json`. They verify that invoice HSN GST, coupon discount, line tax, CGST/SGST split, and total match the pricing figures stored on orders. The correct-behavior regression test was first run against the old invoice logic and failed because it produced a ₹5.90 discount instead of the ₹5.00 order discount.

Run with `node --test` from the repository root. The `npm test` script is still a failing placeholder.

## Inventory fix

Checkout accepts a quantity equal to sellable stock and checks the combined quantity across lines for the same SKU. Cancellation uses the saved item `id` to return quantities to physical stock. Wholesale holds stay in place, and an already-cancelled order cannot restore stock a second time.

`test/inventory.test.js` covers the final sellable units of DRY-001 and SPC-001, overstock requests including repeated lines, and restocking on cancellation with an in-memory pending order using the line IDs and quantities from #1007. The checkout and cancellation cases reproduced both reported failures before the fix.

## Order History and Khata fixes

Order History uses sortable `YYYY-MM-DD` keys for both date bounds and sorting. Date bounds include both endpoints and accept stored `DD/MM/YYYY` dates or HTML date-input values. Orders placed on the same date appear in descending order ID. Stored dates and the April fiscal-year cutoff retain their existing behavior.

The Khata ledger converts positive settlement amounts to numbers and rounds to two decimal places before writing the receipt and updating the customer balance. Invalid amounts are rejected before a receipt or customer update is recorded. For Meera Joshi, a ₹500 settlement against ₹1,232.01 due brings total settled to ₹1,700 and balance due to ₹732.01. Historical totals corrupted by earlier settlements require separate reconciliation.

`test/orders.test.js` and `test/ledger.test.js` use in-memory fixtures for chronological sorting, inclusive bounds, fiscal-year compatibility, numeric settlement arithmetic, and rejection of invalid amounts.
