const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const pricing = require('../lib/pricing');
const tax = require('../lib/tax');
const coupons = require('../lib/coupons');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');
const ledger = require('../lib/ledger');
const invoice = require('../lib/invoice');

describe('Pricing and GST', () => {
  it('apportions a coupon across lines before applying their HSN rates', () => {
    const items = [
      { id: 1, name: 'Rice', price: 250, qty: 2, hsn: '1006' },
      { id: 2, name: 'Tea', price: 500, qty: 1, hsn: '0902' }
    ];
    const { lines, ...totals } = pricing.computeTotals(items, 'SAVE10');
    assert.deepEqual(totals, {
      subtotal: 1000, discount: 100, taxable: 900, tax: 103.5,
      cgst: 51.75, sgst: 51.75, total: 1003.5
    });
    assert.deepEqual(lines.map(({ discount, taxable, gstPercent, tax }) => ({
      discount, taxable, gstPercent, tax
    })), [
      { discount: 50, taxable: 450, gstPercent: 5, tax: 22.5 },
      { discount: 50, taxable: 450, gstPercent: 18, tax: 81 }
    ]);
  });

  it('prefers explicit numeric rates, then HSN, then the default rate', () => {
    assert.equal(tax.getRateForItem({ gstRate: 12, hsn: '1006' }), 0.12);
    assert.equal(tax.getRateForItem({ gstRate: 0.05 }), 0.05);
    assert.equal(tax.getRateForItem({ hsn: '1006' }), 0.05);
    assert.equal(tax.getRateForItem({ hsn: 'unknown' }), 0.18);
  });

  it('assigns the odd cent to CGST when splitting GST', () => {
    assert.deepEqual(tax.splitCgstSgst(0.05), { cgst: 0.03, sgst: 0.02 });
  });

  it('currently produces different invoice and order totals for the same discounted line', () => {
    const items = [{ id: 1, name: 'Rice', hsn: '1006', price: 500, qty: 1 }];
    const recorded = pricing.computeTotals(items, 'SAVE10');
    const printed = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });
    assert.deepEqual([recorded.discount, recorded.tax, recorded.total], [50, 22.5, 472.5]);
    assert.deepEqual([printed.discount, printed.tax, printed.total], [59, 90, 531]);
  });
});

describe('Coupons', () => {
  it('normalizes code and enforces the minimum and percentage discount cap', () => {
    assert.equal(coupons.validate('SAVE10', 499.99).valid, false);
    const minimum = coupons.validate(' save10 ', 500);
    assert.deepEqual([minimum.valid, minimum.code, minimum.discount], [true, 'SAVE10', 50]);
    assert.equal(coupons.validate('SAVE10', 2000).discount, 150);
  });

  it('accepts a blank coupon, rejects unknown and inactive coupons, and applies flat discounts', () => {
    assert.deepEqual(coupons.validate('', 500), { valid: true, code: '', discount: 0 });
    assert.equal(coupons.validate('UNKNOWN', 500).valid, false);
    assert.equal(coupons.validate('DIWALI20', 2000).valid, false);
    assert.equal(coupons.validate('FLAT50', 300).discount, 50);
  });
});

describe('Inventory', () => {
  it('subtracts reservations, rejects unknown products, and accepts a quantity below sellable stock', () => {
    const products = [{ id: 1, name: 'Rice', stock: 10, reserved: 2 }];
    assert.equal(inventory.getSellableStock(products[0]), 8);
    assert.deepEqual(inventory.check(products, [{ id: 2, qty: 1 }]), {
      ok: false, msg: 'Unknown product 2'
    });
    assert.deepEqual(inventory.check(products, [{ id: 1, qty: 7 }]), { ok: true });
  });

  for (const { sku, stock, reserved } of [
    { sku: 'DRY-001', stock: 1, reserved: 0 },
    { sku: 'SPC-001', stock: 4, reserved: 3 }
  ]) {
    it(`sells the exact remaining sellable unit for ${sku}`, () => {
      const product = { id: 1, sku, stock, reserved };
      const items = [{ id: 1, qty: 1 }];
      assert.deepEqual(inventory.check([product], items), { ok: true });
      inventory.reserve([product], items);
      assert.deepEqual([product.stock, product.reserved, inventory.getSellableStock(product)],
        [stock - 1, reserved, 0]);
    });
  }

  it('rejects a quantity above sellable stock without changing inventory', () => {
    const products = [{ id: 1, name: 'Rice', stock: 10, reserved: 2 }];
    assert.deepEqual(inventory.check(products, [{ id: 1, qty: 9 }]), {
      ok: false, msg: 'Rice is out of stock (8 sellable available)'
    });
    assert.deepEqual([products[0].stock, products[0].reserved], [10, 2]);
  });

  it('currently checks duplicate lines separately before deducting their combined quantity', () => {
    const products = [{ id: 1, stock: 10, reserved: 0 }];
    const items = [{ id: 1, qty: 6 }, { id: 1, qty: 6 }];
    assert.deepEqual(inventory.check(products, items), { ok: true });
    inventory.reserve(products, items);
    assert.equal(products[0].stock, -2);
  });
});

function customerFixture() {
  return { id: 1, name: 'Sample customer', openingBalance: 20,
    totalBilled: 100, totalSettled: 30, creditLimit: 200 };
}

describe('Order cancellation', () => {
  it('restores both pending order lines to physical stock and reverses Khata once', () => {
    const customer = customerFixture();
    const products = [{ id: 6, stock: 3, reserved: 0 }, { id: 4, stock: 8, reserved: 3 }];
    const items = [{ id: 6, qty: 2 }, { id: 4, qty: 2 }];
    const db = { products, customers: [customer], orders: [], nextOrderId: 1007 };
    const stockLevels = () => products.map(product =>
      [product.stock, product.reserved, inventory.getSellableStock(product)]);
    inventory.reserve(db.products, items);
    assert.deepEqual(stockLevels(), [[1, 0, 1], [6, 3, 3]]);
    const order = orders.add(db, {
      customerId: 1, paymentMode: 'khata', status: 'pending', total: 40, items
    });
    assert.equal(orders.cancel(db, order.id, 'Workshop test').ok, true);
    assert.equal(order.status, 'cancelled');
    assert.equal(order.cancelReason, 'Workshop test');
    assert.match(order.cancelledAt, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.deepEqual([customer.totalBilled, customer.balance], [60, 50]);
    assert.deepEqual(stockLevels(), [[3, 0, 3], [8, 3, 5]]);
    assert.equal(orders.cancel(db, order.id).ok, false);
    assert.equal(customer.totalBilled, 60);
    assert.deepEqual(stockLevels(), [[3, 0, 3], [8, 3, 5]]);
  });

  it('restores physical stock for a legacy productId line and preserves reservations', () => {
    const product = { id: 1, stock: 4, reserved: 3 };
    const db = {
      products: [product],
      orders: [{ id: 1007, status: 'pending', items: [{ productId: '1', qty: 2 }] }]
    };
    assert.equal(orders.cancel(db, 1007).ok, true);
    assert.deepEqual([product.stock, product.reserved, inventory.getSellableStock(product)],
      [6, 3, 3]);
  });

  it('rejects cancellation for a missing order', () => {
    assert.deepEqual(orders.cancel({ orders: [] }, 999), { ok: false, error: 'Order not found' });
  });
});

describe('Khata', () => {
  it('allows a charge up to the exact credit limit and rejects an additional charge', () => {
    const customer = customerFixture();
    const db = { customers: [customer] };
    assert.equal(ledger.listCustomers(db)[0].balance, 90);
    assert.equal(ledger.chargeOrderToKhata(db, 1, 110).ok, true);
    assert.equal(ledger.chargeOrderToKhata(db, 1, 0.01).ok, false);
    assert.deepEqual([customer.totalBilled, customer.balance], [210, 200]);
  });

  it('rejects zero or negative repayments and records a positive numeric repayment', () => {
    const customer = customerFixture();
    const db = { customers: [customer], settlements: [], nextSettlementId: 501 };
    assert.equal(ledger.recordSettlement(db, 1, 0).ok, false);
    assert.equal(ledger.recordSettlement(db, 1, -1).ok, false);
    assert.deepEqual(db.settlements, []);
    const result = ledger.recordSettlement(db, 1, 15, 'cash', 'Sample repayment');
    assert.equal(result.ok, true);
    assert.deepEqual([customer.totalSettled, customer.balance], [45, 75]);
    assert.deepEqual(db.settlements, [result.settlement]);
    assert.deepEqual([result.settlement.id, result.settlement.amount, db.nextSettlementId], [501, 15, 502]);
  });

  it('currently concatenates a string repayment into totalSettled', () => {
    const customer = customerFixture();
    const db = { customers: [customer], settlements: [], nextSettlementId: 501 };
    const result = ledger.recordSettlement(db, 1, '15');
    assert.equal(result.ok, true);
    assert.equal(result.settlement.amount, 15);
    assert.equal(customer.totalSettled, '3015');
    assert.equal(customer.balance, -2895);
  });
});
