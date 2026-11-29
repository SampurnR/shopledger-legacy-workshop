const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../public/js/app.js'), 'utf8');

function loadHelper(name) {
  const match = source.match(new RegExp('function ' + name + '\\([\\s\\S]*?\\n}'));
  assert.ok(match, name + ' helper exists');
  return vm.runInNewContext('(' + match[0] + ')');
}

test('frontend escapes hostile displayed text and rejects hostile backend identifiers', function () {
  const escapeHtml = loadHelper('escapeHtml');
  const validBackendId = loadHelper('validBackendId');

  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(validBackendId('12'), true);
  assert.equal(validBackendId('12" onclick="alert(1)'), false);
  assert.equal(validBackendId('javascript:alert(1)'), false);
  assert.doesNotMatch(source, /onclick="[^"]*\+\s*(?:p|o|c)\.id/);
  assert.doesNotMatch(source, /onchange="[^"]*\+\s*p\.id/);
  assert.match(source, /data-action="cancel-order"/);
});
