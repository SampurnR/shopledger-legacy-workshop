var inventory = require('./inventory');
var tax = require('./tax');

exports.resolve = function (products, lines) {
  if (!Array.isArray(lines) || !lines.length) {
    return { error: 'Pick at least one item' };
  }
  var items = [];
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i] || {};
    var qty = typeof line.qty === 'number' || (typeof line.qty === 'string' && /^\d+$/.test(line.qty))
      ? Number(line.qty) : NaN;
    if (!Number.isSafeInteger(qty) || qty < 1) {
      return { error: 'Quantity must be a positive integer' };
    }
    var product = inventory.find(products, line.id);
    if (!product) return { error: 'Unknown product ID ' + line.id };
    items.push({
      id: product.id,
      sku: product.sku,
      name: product.name,
      hsn: product.hsn,
      gstRate: tax.getRateForItem(product),
      price: product.price,
      qty: qty
    });
  }
  return { items: items };
};
