// Date utilities for ShopLedger (Indian DD/MM/YYYY format)

function pad2(n) {
  return ('0' + n).slice(-2);
}

exports.today = function () {
  var d = new Date();
  return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
};

// Added for date-picker filtering (Vikram, Oct 2021)
// Accepts either DD/MM/YYYY or YYYY-MM-DD and normalizes to DD/MM/YYYY
exports.normalizeDateKey = function (str) {
  if (!str) return '';
  var s = String(str).trim();
  if (s.indexOf('-') !== -1) {
    var p = s.split('-');
    if (p.length === 3) {
      return pad2(parseInt(p[2], 10)) + '/' + pad2(parseInt(p[1], 10)) + '/' + p[0];
    }
  }
  return s;
};

// Converts DD/MM/YYYY, YYYY-MM-DD, ISO timestamps, numeric epoch ms, or Date objects to YYYY-MM-DD without timezone shifts
exports.toComparableDate = function (val) {
  if (val === null || val === undefined || val === '') return '';

  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    return val.getFullYear() + '-' + pad2(val.getMonth() + 1) + '-' + pad2(val.getDate());
  }

  if (typeof val === 'number') {
    if (!isFinite(val)) return '';
    var dn = new Date(val);
    if (isNaN(dn.getTime())) return '';
    return dn.getFullYear() + '-' + pad2(dn.getMonth() + 1) + '-' + pad2(dn.getDate());
  }

  var s = String(val).trim();
  if (!s) return '';

  if (/^\d{10,13}$/.test(s)) {
    var epoch = Number(s);
    if (s.length === 10) epoch *= 1000;
    var de = new Date(epoch);
    if (!isNaN(de.getTime())) {
      return de.getFullYear() + '-' + pad2(de.getMonth() + 1) + '-' + pad2(de.getDate());
    }
  }

  var isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/);
  if (isoMatch) {
    return isoMatch[1] + '-' + pad2(parseInt(isoMatch[2], 10)) + '-' + pad2(parseInt(isoMatch[3], 10));
  }

  var dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    return dmyMatch[3] + '-' + pad2(parseInt(dmyMatch[2], 10)) + '-' + pad2(parseInt(dmyMatch[1], 10));
  }

  var parsed = Date.parse(s);
  if (!isNaN(parsed)) {
    var dp = new Date(parsed);
    return dp.getFullYear() + '-' + pad2(dp.getMonth() + 1) + '-' + pad2(dp.getDate());
  }

  return '';
};

exports.toTimestamp = function (val) {
  if (val === null || val === undefined || val === '') return 0;
  if (val instanceof Date) return isNaN(val.getTime()) ? 0 : val.getTime();
  if (typeof val === 'number') return isFinite(val) ? val : 0;

  var s = String(val).trim();
  if (/^\d{10,13}$/.test(s)) {
    var n = Number(s);
    return s.length === 10 ? n * 1000 : n;
  }

  // Date-only strings normalize to UTC midnight of that calendar date
  var isoOnly = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoOnly) {
    return Date.UTC(parseInt(isoOnly[1], 10), parseInt(isoOnly[2], 10) - 1, parseInt(isoOnly[3], 10));
  }
  var dmyOnly = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyOnly) {
    return Date.UTC(parseInt(dmyOnly[3], 10), parseInt(dmyOnly[2], 10) - 1, parseInt(dmyOnly[1], 10));
  }

  var parsed = Date.parse(s);
  return isNaN(parsed) ? 0 : parsed;
};

exports.getFiscalYear = function (dateStr) {
  var s = exports.normalizeDateKey(dateStr);
  var parts = s.split('/');
  if (parts.length !== 3) return 'FY21-22';
  var month = parseInt(parts[1], 10);
  var year = parseInt(parts[2], 10);
  if (month >= 4) {
    return 'FY' + String(year).slice(-2) + '-' + String(year + 1).slice(-2);
  }
  return 'FY' + String(year - 1).slice(-2) + '-' + String(year).slice(-2);
};
