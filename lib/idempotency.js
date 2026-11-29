var crypto = require('crypto');

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(function (key) {
      return [key, canonical(value[key])];
    }));
  }
  return value;
}

exports.lookup = function (db, req, operation) {
  var key = req.get('Idempotency-Key');
  if (key === undefined) return {};
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(key)) {
    return { status: 400, error: 'Invalid Idempotency-Key' };
  }
  var fingerprint = crypto.createHash('sha256')
    .update(JSON.stringify(canonical(req.body || {}))).digest('hex');
  var previous = (db.idempotency || []).find(function (entry) {
    return entry.operation === operation && entry.key === key;
  });
  if (previous && previous.fingerprint !== fingerprint) {
    return { status: 409, error: 'Idempotency key already used for a different request' };
  }
  return previous ? { replay: previous.response } : { operation, key, fingerprint };
};

exports.record = function (db, attempt, response) {
  if (!attempt.key) return;
  if (!db.idempotency) db.idempotency = [];
  db.idempotency.push({ operation: attempt.operation, key: attempt.key,
    fingerprint: attempt.fingerprint, response: structuredClone(response) });
};
