var crypto = require('crypto');
var store = require('../lib/store');

function fingerprint(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value, function (key, item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    var sorted = {};
    var keys = Object.keys(item).sort();
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === 'idempotencyKey') continue;
      sorted[keys[i]] = item[keys[i]];
    }
    return sorted;
  })).digest('hex');
}

module.exports = async function runTransaction(req, res, next, operation, update) {
  var body = req.body || {};
  var rawKey = (req.headers && req.headers['idempotency-key']) || body.idempotencyKey;
  var key = rawKey != null && rawKey !== '' ? String(rawKey).trim() : '';

  if (operation && key && !/^[A-Za-z0-9._:-]{1,128}$/.test(key)) {
    return res.status(400).json({ error: 'Invalid Idempotency-Key format' });
  }

  try {
    var outcome = await store.transaction(function (db, save) {
      if (operation && key) {
        if (!db.idempotencyRecords || typeof db.idempotencyRecords !== 'object') {
          db.idempotencyRecords = {};
        }
        var recordKey = operation + ':' + key;
        var hash = fingerprint(body);
        var existing = db.idempotencyRecords[recordKey];
        if (existing) {
          if (existing.hash !== hash) {
            return {
              status: 409,
              data: { error: 'Idempotency-Key was already used with a different request payload' },
              confirmedKey: false
            };
          }
          return {
            status: existing.status,
            data: existing.data,
            confirmedKey: true
          };
        }

        var resObj = update(db, body, key);
        if (resObj.status >= 200 && resObj.status < 300 && !resObj.unchanged) {
          db.idempotencyRecords[recordKey] = {
            hash: hash,
            status: resObj.status,
            data: resObj.data,
            createdAt: new Date().toISOString()
          };
          var keys = Object.keys(db.idempotencyRecords);
          if (keys.length > 500) {
            delete db.idempotencyRecords[keys[0]];
          }
          save();
        }
        resObj.confirmedKey = true;
        return resObj;
      }

      var plainRes = update(db, body, '');
      if (plainRes.status >= 200 && plainRes.status < 300 && !plainRes.unchanged) {
        save();
      }
      return plainRes;
    });

    if (key && outcome.confirmedKey) {
      res.set('Idempotency-Key', key);
    }
    return res.status(outcome.status).json(outcome.data);
  } catch (err) {
    if (err && err.code === 'STORE_BUSY') {
      return res.status(503).json({ error: err.message });
    }
    return next(err);
  }
};
