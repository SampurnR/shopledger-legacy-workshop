# Working on ShopLedger

ShopLedger is a Node.js and Express app for retail and wholesale billing, inventory and customer credit (khata). Use Node.js 22 or newer.

## Running the project

- Install the declared dependencies with `npm install`. Keep the locally generated `package-lock.json` out of this change.
- Start the server with `npm start`. It listens on port 3000 by default and accepts a `PORT` override.
- Run the suite with `node --test`. Tests use Node's built-in runner and strict assertions. The `npm test` script is still a placeholder.

## Code ownership by responsibility

| Location | Responsibility |
| --- | --- |
| `public/` | HTML, CSS and browser JavaScript for checkout, order history, credit accounts and audit screens. |
| `server.js`, `routes/` | Express entry point, printable invoice endpoint and API routers for products, orders, customers and reports. The reports router also serves the pricing preview. |
| `lib/pricing.js`, `lib/coupons.js`, `lib/tax.js` | Checkout arithmetic, coupon eligibility and caps, per-item GST and the CGST/SGST split. |
| `lib/invoice.js`, `lib/reports.js` | Adapt pricing results for print and compare invoice figures against the persisted order ledger. |
| `lib/orders.js`, `lib/dates.js` | Order lifecycle, dates and history filters. |
| `lib/inventory.js`, `lib/ledger.js` | Sellable stock and stock movements, customer charges, credit limits and settlements. |
| `config.js`, `lib/store.js`, `data/db.json` | Shop settings and pricing rules, file persistence, and tracked application records. |

## Making a change

1. Characterize the affected behaviour before editing it. For a bug, demonstrate the expected result with a failing regression test. Use explicit amounts in billing assertions so a shared calculation error cannot make both sides pass.
2. Limit implementation edits to the modules responsible for the ticket. Reuse the pricing calculation for previews, orders and invoice figures. Preserve the invoice row fields consumed by the renderer.
3. Build test fixtures in memory. Tests must never read or write `data/db.json`. For an end-to-end reproduction, run a temporary project copy with its own data file.
4. Add no dependencies. Run `node --test` and review the diff, including changes to tests that captured the old behaviour.
