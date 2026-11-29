var assert = require('node:assert/strict');
var fs = require('node:fs');
var test = require('node:test');
var vm = require('node:vm');
var script = fs.readFileSync(require.resolve('../public/js/app.js'), 'utf8');

function openPage(storage) {
  var elements = new Map();
  var requests = [];
  function element(id) {
    if (!elements.has(id)) {
      elements.set(id, { textContent: id, value: '', disabled: false, dataset: {}, style: {} });
    }
    return elements.get(id);
  }
  function Request() { this.headers = {}; }
  Request.prototype.open = function (method, url) { this.url = url; };
  Request.prototype.setRequestHeader = function (name, value) { this.headers[name] = value; };
  Request.prototype.send = function (body) { this.body = body; requests.push(this); };
  Request.prototype.respond = function (status, body) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload();
  };
  var context = vm.createContext({
    document: { getElementById: element, querySelectorAll: function () { return []; } },
    XMLHttpRequest: Request,
    crypto: require('node:crypto').webcrypto,
    window: {},
    sessionStorage: {
      getItem: function (key) { return storage.get(key) || null; },
      setItem: function (key, value) { storage.set(key, value); },
      removeItem: function (key) { storage.delete(key); }
    }
  });
  vm.runInContext(script, context);
  context.allProducts = [{ id: 1, name: 'Rice', price: 100 }];
  return { element, requests, context };
}

test('stale previews cannot replace current totals or restore a cleared cart', function () {
  var page = openPage(new Map());
  page.context.cartQuantities[1] = 1;
  page.context.updateCartPreview();
  page.context.cartQuantities[1] = 2;
  page.context.updateCartPreview();
  var previews = page.requests.filter(function (request) { return request.url === '/api/pricing/preview'; });
  previews[1].respond(200, { totals: { total: 210 } });
  previews[0].respond(200, { totals: { total: 105 } });
  assert.equal(page.element('preview-total').textContent, '₹210.00');
  page.element('coupon').value = 'WELCOME';
  page.context.updateCartPreview();
  page.context.cartQuantities = {};
  page.context.updateCartPreview();
  page.requests.at(-1).respond(200, { totals: { total: 200 } });
  assert.equal(page.element('preview-total').textContent, '₹0.00');
});

['place', 'btn-record-settlement'].forEach(function (id) {
  test(id + ' suppresses a duplicate click and retries the same request after reload', function () {
    var storage = new Map();
    var page = openPage(storage);
    page.context.cartQuantities[1] = 1;
    page.element('settle-customer').value = '1';
    page.element('settle-amount').value = '500';
    var button = page.element(id);
    var initial = page.requests.length;
    button.onclick();
    button.onclick();
    assert.equal(page.requests.length, initial + 1);
    assert.equal(button.disabled, true);
    var original = page.requests.at(-1);
    assert.ok(original.headers['Idempotency-Key']);
    original.ontimeout();
    assert.equal(button.disabled, false);
    assert.match(button.textContent, /Retry original submission/);
    var reopened = openPage(storage);
    reopened.element(id).onclick();
    var retry = reopened.requests.at(-1);
    assert.equal(retry.url, original.url);
    assert.equal(retry.body, original.body);
    assert.equal(retry.headers['Idempotency-Key'], original.headers['Idempotency-Key']);
    retry.respond(400, { error: 'Rejected' });
    assert.equal(reopened.element(id).disabled, false);
    assert.equal(storage.size, 0);
  });
});

test('coupon shortcuts are native buttons', function () {
  var html = fs.readFileSync(require.resolve('../public/index.html'), 'utf8');
  assert.equal([...html.matchAll(/<button type="button" class="promo-chip" data-code="/g)].length, 4);
});
