import test from 'node:test';
import assert from 'node:assert/strict';

import { encodeParameters, encodeValue, word } from '../src/abi.ts';

test('dynamic arrays of strings use per item offsets', () => {
  const encoded = encodeValue('string[]', '["a","b"]');
  const expected =
    word(2n) +
    word(64n) +
    word(128n) +
    word(1n) + '61'.padEnd(64, '0') +
    word(1n) + '62'.padEnd(64, '0');
  assert.equal(encoded, expected);
});

test('fixed arrays stay inline when every item is static', () => {
  const encoded = encodeParameters([{ name: 'ids', type: 'uint256[2]' }], ['[3,4]']);
  assert.equal(encoded, word(3n) + word(4n));
});
