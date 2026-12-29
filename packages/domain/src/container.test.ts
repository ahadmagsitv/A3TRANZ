import assert from 'node:assert/strict';
import { checkContainerNo, containerCheckDigit, normalizeContainerNo } from './container.ts';

assert.equal(containerCheckDigit('CSQU-305438-3'), 3);
assert.equal(containerCheckDigit('MSKU-907032-3'), 3);
assert.equal(normalizeContainerNo(' csqu 305438 3 '), 'CSQU-305438-3');
assert.equal(normalizeContainerNo('CSQU3054383'), 'CSQU-305438-3');
for (const bad of ['TGHU-88213-1', 'CSQA3054383', '', '=1+1']) {
  assert.equal(normalizeContainerNo(bad), null, bad);
}

const taken = new Map([['MSKU-907032-3', 'CN-0031']]);
assert.deepEqual(checkContainerNo('  ', taken), { containerNo: '', error: null, warning: null });
assert.deepEqual(checkContainerNo('csqu3054383', taken), { containerNo: 'CSQU-305438-3', error: null, warning: null });
assert.equal(checkContainerNo('MSKU9070323', taken).error, 'MSKU-907032-3 is already on CN-0031');
assert.equal(checkContainerNo('TGHU-88213-1').error, 'Must be 4 letters + 6 digits + check digit');
assert.match(checkContainerNo('MSCU5523106').warning ?? '', /Check digit should be \d/);
console.log('container ok');
