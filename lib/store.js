var fs = require('fs');
var path = require('path');

var DB_FILE = path.join(__dirname, '..', 'data', 'db.json');

function ensureStructure(db) {
  if (!db.products) db.products = [];
  if (!db.orders) db.orders = [];
  if (!db.customers) db.customers = [];
  if (!db.settlements) db.settlements = [];
  if (!db.auditLog) db.auditLog = [];
  if (!db.idempotencyKeys) db.idempotencyKeys = {};
  if (!db.nextOrderId) db.nextOrderId = 1001;
  if (!db.nextSettlementId) db.nextSettlementId = 501;
  return db;

}

exports.read = function () {
  var raw = fs.readFileSync(DB_FILE, 'utf8');
  var parsed = JSON.parse(raw);
  return ensureStructure(parsed);
};

exports.write = function (db) {
  ensureStructure(db);

  var tmpFile = DB_FILE + '.tmp.' +
    process.pid + '.' + Date.now();

  var payload = JSON.stringify(db, null, 2);

  try {
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    } catch (cleanupErr) {
      // Ignore cleanup error
    }

    throw err;
  }
}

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
exports.getIdempotency = function (db, key) {
  if (!key || !db.idempotencyKeys) return null;
  return db.idempotencyKeys[key] || null;
};

exports.setIdempotency = function (db, key, response) {
  if (!key) return;
  if (!db.idempotencyKeys) db.idempotencyKeys = {};
  var keys = Object.keys(db.idempotencyKeys);
  if (keys.length >= 200) {
    delete db.idempotencyKeys[keys[0]];
  }
  db.idempotencyKeys[key] = response;
};