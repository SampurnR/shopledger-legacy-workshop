var fs = require('fs');
var path = require('path');

var DEFAULT_DB_FILE = path.join(__dirname, '..', 'data', 'db.json');

function getDbFile() {
  return process.env.SHOPLEDGER_DB_FILE || DEFAULT_DB_FILE;
}

function ensureStructure(db) {
  if (!db.products) db.products = [];
  if (!db.orders) db.orders = [];
  if (!db.customers) db.customers = [];
  if (!db.settlements) db.settlements = [];
  if (!db.auditLog) db.auditLog = [];
  if (!db.cartReservations || typeof db.cartReservations !== 'object') db.cartReservations = {};
  if (!db.nextOrderId) db.nextOrderId = 1001;
  if (!db.nextSettlementId) db.nextSettlementId = 501;
  return db;
}

exports.read = function () {
  var raw = fs.readFileSync(getDbFile(), 'utf8');
  var parsed = JSON.parse(raw);
  return ensureStructure(parsed);
};

exports.write = function (db) {
  ensureStructure(db);
  fs.writeFileSync(getDbFile(), JSON.stringify(db, null, 2));
};

exports.appendAudit = function (db, action, details) {
  if (!db.auditLog) db.auditLog = [];
  db.auditLog.unshift({
    ts: new Date().toISOString(),
    action: action,
    details: details || ''
  });
  if (db.auditLog.length > 100) {
    db.auditLog = db.auditLog.slice(0, 100);
  }
};
