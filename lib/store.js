var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var DB_FILE = fs.realpathSync(process.env.SHOPLEDGER_DB_FILE || path.join(__dirname, '..', 'data', 'db.json'));
var lockFile = DB_FILE + '.lock';

exports.lock = function () {
  var fd;
  try {
    fd = fs.openSync(lockFile, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error('Database is already locked: ' + lockFile);
  }
  function release() {
    fs.closeSync(fd);
    fs.unlinkSync(lockFile);
  }
  try {
    fs.writeFileSync(fd, String(process.pid));
  } catch (error) {
    release();
    throw error;
  }
  process.once('exit', release);
};

function ensureStructure(db) {
  if (!db.products) db.products = [];
  if (!db.orders) db.orders = [];
  if (!db.customers) db.customers = [];
  if (!db.settlements) db.settlements = [];
  if (!db.auditLog) db.auditLog = [];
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
  var contents = JSON.stringify(db, null, 2);
  var temp = DB_FILE + '.' + crypto.randomUUID() + '.tmp.json';
  var fd = fs.openSync(temp, 'wx', fs.statSync(DB_FILE).mode & 0o777);
  try {
    try {
      fs.writeFileSync(fd, contents);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, DB_FILE);
  } catch (error) {
    try {
      fs.unlinkSync(temp);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') error.cleanupError = cleanupError;
    }
    throw error;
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
