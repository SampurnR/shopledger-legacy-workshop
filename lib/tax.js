var config = require('../config');

function round2(n) {
  return Math.round((Number(n) + 1e-9) * 100) / 100;
}

exports.round2 = round2;

// Resolves the GST rate (as a decimal, e.g. 0.05, 0.12, 0.18) for a product or order line item
exports.getRateForItem = function (item) {
  if (!item) return config.tax.defaultRate;

  if (item.gstRate !== undefined && item.gstRate !== null && item.gstRate !== '') {
    var explicitRate = Number(item.gstRate);
    if (Number.isFinite(explicitRate) && explicitRate >= 0 && explicitRate <= 100) {
      return explicitRate > 1 ? explicitRate / 100 : explicitRate;
    }
  }

  var hsn = String(item.hsn || '').replace(/\s/g, '');
  var prefix = hsn.slice(0, 4);
  if (/^\d{4}$/.test(prefix) && config.tax.hsnSlabs && config.tax.hsnSlabs[prefix] != null) {
    return config.tax.hsnSlabs[prefix] / 100;
  }

  return config.tax.defaultRate;
};

exports.getSlabPercent = function (item) {
  return Math.round(exports.getRateForItem(item) * 100);
};

// Intra-state Maharashtra supply splits GST equally into CGST + SGST
exports.splitCgstSgst = function (taxAmount) {
  var half = round2(taxAmount / 2);
  var remainder = round2(taxAmount - half);
  return {
    cgst: half,
    sgst: remainder
  };
};
