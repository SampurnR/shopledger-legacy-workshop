const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
test('HSN 5% GST and SAVE10 are applied before tax', () => {
 const x = invoice.computeInvoiceFigures({items:[{name:'Rice',hsn:'1006',price:1020,qty:1}],coupon:'SAVE10'});
 assert.equal(x.discount,102); assert.equal(x.tax,45.9); assert.equal(x.total,963.9);
});
test('SAVE10 cap applies to invoice', () => {
 const x = invoice.computeInvoiceFigures({items:[{name:'Rice',hsn:'1006',price:2240,qty:1}],coupon:'SAVE10'});
 assert.equal(x.discount,150); assert.equal(x.total,2194.5);
});
test('explicit decimal GST rate and zero rate are preserved', () => {
 const x = invoice.computeInvoiceFigures({items:[{price:100,qty:1,gstRate:0.12},{price:100,qty:1,gstRate:0}]});
 assert.equal(x.tax,12); assert.equal(x.total,212); assert.equal(x.rows[1].gstPercent,0);
});
test('mixed HSN slabs split GST and render consistent figures', () => {
 const order={id:42,items:[{name:'Rice',hsn:'1006',price:100,qty:1},{name:'Ghee',hsn:'0405',price:100,qty:1},{name:'Tea',hsn:'0902',price:100,qty:1}],total:335};
 const x=invoice.computeInvoiceFigures(order);
 assert.equal(x.tax,35); assert.equal(x.cgst+x.sgst,35);
 assert.deepEqual(x.rows.map(r=>r.gstPercent),[5,12,18]);
 assert.ok(!invoice.render(order).includes('Reconciliation Notice'));
});
