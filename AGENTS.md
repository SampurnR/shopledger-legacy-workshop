# ShopLedger

## Stack
- Node.js app using Express and body-parser (`server.js`, `package.json`).
- Plain HTML, CSS, and JavaScript browser UI in `public/`.
- `lib/store.js` reads and writes the JSON database at `data/db.json`.

## Module map
- `routes/products.js` — product catalog and active coupon endpoints.
- `routes/orders.js` — list, get, place, and cancel order endpoints.
- `routes/customers.js` — customer list and Khata settlement endpoints.
- `routes/reports.js` — dashboard, GST reconciliation, pricing preview, and admin export endpoints.
- `lib/coupons.js` — coupon lookup, validation, and discount calculation.
- `lib/dates.js` — current date, date-key normalization, and fiscal year helpers.
- `lib/inventory.js` — product lookup, sellable stock, checks, deduction, release, and summary.
- `lib/invoice.js` — invoice figures and printable HTML rendering.
- `lib/ledger.js` — customer lookup, Khata charges, reversals, and settlements.
- `lib/orders.js` — add, get, cancel, and list orders.
- `lib/pricing.js` — subtotal, discount, and order total calculations.
- `lib/reports.js` — dashboard summary and GST reconciliation.
- `lib/store.js` — JSON database read/write and audit entries.
- `lib/tax.js` — GST rate lookup and CGST/SGST split.

## Commands
- Start the app: `npm start` (runs `node server.js`).
- Run Node's test runner: `node --test`. No test files are present today; `npm test` is a placeholder that exits with an error.

## Rules
1. Write characterization tests before changing behavior.
2. Change only the module(s) the ticket is about.
3. Tests never read or write `data/db.json`; use in-memory data.
4. Add no dependencies.
5. Make the smallest fix that works.

## Current ticket
- Cannot sell the last sellable unit: `lib/inventory.js` rejects `qty >= sellable`.
- Cancelling an order does not restore sold stock: placement deducts `product.stock` using line-item `id`, while cancellation calls a release function that looks for `productId` and reduces `product.reserved`.
- Allowed code files: `lib/inventory.js` and `lib/orders.js` (`cancel` only).
