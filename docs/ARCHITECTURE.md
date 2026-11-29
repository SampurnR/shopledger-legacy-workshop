# ShopLedger architecture

```mermaid
flowchart LR
  Browser[Browser UI<br/>public/index.html + app.js + style.css]
  Server[Express app<br/>server.js]
  Config[config.js<br/>port, shop, GST slabs, coupons]
  Store[(JSON store<br/>data/db.json)]

  subgraph Routes[Express routers mounted at /api]
    Products[routes/products.js]
    Orders[routes/orders.js]
    Customers[routes/customers.js]
    Reports[routes/reports.js]
  end

  subgraph Logic[Business logic under lib/]
    Pricing[pricing.js]
    Tax[tax.js]
    Coupons[coupons.js]
    OrderLogic[orders.js]
    Inventory[inventory.js]
    Ledger[ledger.js]
    ReportLogic[reports.js]
    Invoice[invoice.js]
    FileStore[store.js]
  end

  Browser -->|catalog, preview, order, report requests| Server
  Server --> Products
  Server --> Orders
  Server --> Customers
  Server --> Reports
  Server -->|GET /orders/:id/invoice| Invoice
  Server --> Config
  Products --> FileStore
  Products --> Tax
  Products --> Coupons
  Orders --> FileStore
  Orders --> Inventory
  Orders --> Pricing
  Orders --> Coupons
  Orders --> OrderLogic
  Orders --> Ledger
  Reports --> FileStore
  Reports --> Pricing
  Reports --> Coupons
  Reports --> ReportLogic
  Pricing --> Tax
  Pricing --> Coupons
  Tax --> Config
  Coupons --> Config
  Invoice --> Config
  ReportLogic --> Invoice
  OrderLogic --> Inventory
  OrderLogic --> Ledger
  FileStore <--> Store
  Invoice -->|printable invoice HTML| Browser
```

Order placement and preview share `pricing.computeTotals`. The invoice endpoint currently uses a separate calculation in `invoice.computeInvoiceFigures`; that divergence is the focus of Ticket 1.
