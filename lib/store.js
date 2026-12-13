var fs = require('fs');
var path = require('path');

var DB_FILE = path.join(__dirname, '..', 'data', 'db.json');
var LOCK_FILE = DB_FILE + '.lock';
var lockWait = new Int32Array(new SharedArrayBuffer(4));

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
  var tempFile = DB_FILE + '.tmp-' + process.pid + '-' + Date.now();
  try {
    fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), { flag: 'wx' });
    fs.renameSync(tempFile, DB_FILE);
  } finally {
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
};

exports.withLock = function (callback) {
  var lockFd;
  var deadline = Date.now() + 10000;

  while (!lockFd) {
    try {
      var candidateFd = fs.openSync(LOCK_FILE, 'wx');
      try {
        fs.writeFileSync(candidateFd, String(process.pid));
        lockFd = candidateFd;
      } catch (writeError) {
        fs.closeSync(candidateFd);
        try { fs.unlinkSync(LOCK_FILE); } catch (unlinkError) {}
        throw writeError;
      }
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;

      var stale = false;
      try {
        var lockPid = Number(fs.readFileSync(LOCK_FILE, 'utf8'));
        if (!lockPid || !isFinite(lockPid)) {
          stale = Date.now() - fs.statSync(LOCK_FILE).mtimeMs > 30000;
        } else {
          try {
            process.kill(lockPid, 0);
          } catch (processError) {
            stale = processError.code === 'ESRCH';
          }
        }
      } catch (lockError) {
        stale = lockError.code === 'ENOENT';
      }

      if (stale) {
        try { fs.unlinkSync(LOCK_FILE); } catch (unlinkError) {
          if (unlinkError.code !== 'ENOENT') throw unlinkError;
        }
      } else if (Date.now() >= deadline) {
        throw new Error('Timed out waiting for the ShopLedger data lock');
      } else {
        Atomics.wait(lockWait, 0, 0, 10);
      }
    }
  }

  try {
    return callback();
  } finally {
    fs.closeSync(lockFd);
    try { fs.unlinkSync(LOCK_FILE); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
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
