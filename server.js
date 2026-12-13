var express = require('express');
var bodyParser = require('body-parser');
var path = require('path');
var crypto = require('crypto');

var config = require('./config');
var store = require('./lib/store');
var orders = require('./lib/orders');
var invoice = require('./lib/invoice');

var productRoutes = require('./routes/products');
var orderRoutes = require('./routes/orders');
var customerRoutes = require('./routes/customers');
var reportRoutes = require('./routes/reports');

var app = express();

function safeEqual(left, right) {
  var a = Buffer.from(String(left));
  var b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireCredentials(req, res, next) {
  if (!config.password) {
    return res.status(503).send('Set SHOPLEDGER_PASSWORD before using ShopLedger.');
  }

  var authorization = req.headers.authorization || '';
  var encoded = authorization.match(/^Basic\s+(.+)$/i);
  if (encoded) {
    var decoded;
    try {
      decoded = Buffer.from(encoded[1], 'base64').toString('utf8');
    } catch (err) {
      decoded = '';
    }
    var separator = decoded.indexOf(':');
    var username = separator === -1 ? '' : decoded.slice(0, separator);
    var password = separator === -1 ? '' : decoded.slice(separator + 1);
    if (safeEqual(username, config.username) && safeEqual(password, config.password)) {
      return next();
    }
  }

  res.set('WWW-Authenticate', 'Basic realm="ShopLedger", charset="UTF-8"');
  return res.status(401).send('ShopLedger credentials required.');
}

app.use(requireCredentials);
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', productRoutes);
app.use('/api', orderRoutes);
app.use('/api', customerRoutes);
app.use('/api', reportRoutes);

// Added Nov 2021 (Neha): Printable HTML invoice view for the accountant
app.get('/orders/:id/invoice', function (req, res) {
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).send('Order not found');
  res.send(invoice.render(o));
});

// app.get('/api/orders/:id/pdf', function (req, res) { ... });  // never finished

if (require.main === module) {
  app.listen(config.port, config.host, function () {
    console.log('ShopLedger listening on http://' + config.host + ':' + config.port);
    if (!config.password) {
      console.warn('Set SHOPLEDGER_PASSWORD before making requests.');
    }
  });
}

module.exports = app;
