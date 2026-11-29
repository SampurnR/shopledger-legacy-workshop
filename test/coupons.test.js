const test = require('node:test');
const assert = require('node:assert/strict');
const coupons = require('../lib/coupons');

test('coupon lookup is case insensitive and enforces active, minimum, and maximum rules', function () {
  assert.equal(coupons.validate(' save10 ', 1000).discount, 100);
  assert.equal(coupons.validate('SAVE10', 3000).discount, 150);
  assert.equal(coupons.validate('SAVE10', 499).valid, false);
  assert.equal(coupons.validate('DIWALI20', 2000).valid, false);
  assert.equal(coupons.validate('NOT-A-COUPON', 2000).valid, false);
  assert.equal(coupons.validate('', 0).valid, true);
});
