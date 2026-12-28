import assert from 'node:assert/strict';
import {
  checkContainers,
  containerCheckDigit,
  normalizeContainerNo,
  parseContainerCsv,
  parseContainerPaste,
} from './container.ts';

assert.equal(containerCheckDigit('CSQU-305438-3'), 3);
assert.equal(containerCheckDigit('MSKU-907032-3'), 3);
assert.equal(normalizeContainerNo(' csqu 305438 3 '), 'CSQU-305438-3');
assert.equal(normalizeContainerNo('CSQU3054383'), 'CSQU-305438-3');
for (const bad of ['TGHU-88213-1', 'CSQA3054383', '', '=1+1']) {
  assert.equal(normalizeContainerNo(bad), null, bad);
}

assert.deepEqual(
  parseContainerPaste('CSQU3054383, MSKU9070323\n\nTGHU-88213-1').map(e => e.containerNo),
  ['CSQU3054383', 'MSKU9070323', 'TGHU-88213-1'],
);
assert.deepEqual(parseContainerCsv('Container,Size\r\n"CSQU3054383",20 STD\r\nMSKU9070323,40\' HC\r\n'), [
  { containerNo: 'CSQU3054383', size: '20STD' },
  { containerNo: 'MSKU9070323', size: '40HC' },
]);

const rows = checkContainers(
  parseContainerPaste('CSQU3054383,csqu-305438-3,TGHU-88213-1,MSKU9070323,MSCU5523106'),
  new Set(['MSKU-907032-3']),
);
assert.deepEqual(rows.map(r => r.error), [
  null,
  'Already on row 1',
  'Must be 4 letters + 6 digits + check digit',
  'Already on an open job',
  null,
]);
assert.equal(rows[0]!.warning, null);
assert.match(rows[4]!.warning ?? '', /Check digit should be \d/);
console.log('container ok');
