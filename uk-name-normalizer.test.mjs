import { normalizeName as n } from './uk-name-normalizer.js';
import assert from 'node:assert/strict';
const cases = [
  ['Acme Widgets Ltd.', 'ACME WIDGETS', 'LTD'],
  ['ACME WIDGETS LIMITED', 'ACME WIDGETS', 'LTD'],
  ['Acme Widgets L.T.D', 'ACME WIDGETS', 'LTD'],
  ['Smith & Sons (Holdings) PLC', 'SMITH AND SONS HOLDINGS', 'PLC'],
  ['Smith and Sons Holdings Public Limited Company', 'SMITH AND SONS HOLDINGS', 'PLC'],
  ['The Garden Room Co Ltd', 'GARDEN ROOM CO', 'LTD'],
  ['Baker Tilly LLP', 'BAKER TILLY', 'LLP'],
  ['Baker Tilly L.L.P.', 'BAKER TILLY', 'LLP'],
  ["O'Brien Café Limited", 'OBRIEN CAFE', 'LTD'],
  ['Cwmni Gwyrdd Cyfyngedig', 'CWMNI GWYRDD', 'CYF'],
  ['Hope Community Interest Company', 'HOPE', 'CIC'],
  ['LIMITED', 'LIMITED', null],
  ['Nova Group Holdings Ltd Ltd', 'NOVA GROUP HOLDINGS', 'LTD LTD'],
];
let pass = 0;
for (const [i, norm, suf] of cases) { const r = n(i); assert.equal(r.normalized, norm, i); assert.equal(r.legal_suffix, suf, i); pass++; }
assert.equal(n('Acme Widgets Ltd').canonical_key, n('ACME-WIDGETS LIMITED').canonical_key);
assert.ok(n('').error); assert.ok(n('x'.repeat(301)).error);
console.log('name-normalizer: ' + (pass + 3) + ' checks passed');
