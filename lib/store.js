var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var delay = require('timers/promises').setTimeout;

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
  if (!db.idempotencyRecords || typeof db.idempotencyRecords !== 'object') db.idempotencyRecords = {};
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
  var dbFile = getDbFile();
  var dir = path.dirname(dbFile);
  var contents = JSON.stringify(db, null, 2);
  var tmpFile = path.join(dir, 'db.' + crypto.randomBytes(8).toString('hex') + '.tmp.json');
  var existing = fs.statSync(dbFile, { throwIfNoEntry: false });
  var fd = fs.openSync(tmpFile, 'wx', existing ? (existing.mode & 0o777) : 0o600);
  try {
    try {
      fs.writeFileSync(fd, contents);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpFile, dbFile);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
};

exports.transaction = async function (update) {
  var lockFile = getDbFile() + '.lock';
  var deadline = Date.now() + 2000;
  var lockFd;

  for (;;) {
    try {
      lockFd = fs.openSync(lockFile, 'wx', 0o600);
      break;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      if (Date.now() >= deadline) {
        var busy = new Error('ShopLedger storage is busy. Retry the same operation.');
        busy.code = 'STORE_BUSY';
        throw busy;
      }
      await delay(20);
    }
  }

  try {
    fs.writeFileSync(lockFd, String(process.pid));
    var db = exports.read();
    return await update(db, function save() {
      exports.write(db);
    });
  } finally {
    try {
      fs.closeSync(lockFd);
    } finally {
      if (fs.existsSync(lockFile)) {
        fs.unlinkSync(lockFile);
      }
    }
  }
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
