import test from 'node:test';
import assert from 'node:assert/strict';

import {
  encodeCalldata,
  encodeInt,
  encodeParameters,
  encodeValue,
  isDynamic,
  parseType,
  word,
  type Abi,
} from '../src/abi.ts';
import { parseArgv, splitArgs } from '../src/cli.ts';

const ERC20: Abi = [
  {
    type: 'function',
    name: 'transfer',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
  },
];

test('parseType splits array suffixes', () => {
  assert.deepEqual(parseType('uint256[3]'), { base: 'uint256', array: 'fixed', length: 3 });
  assert.deepEqual(parseType('bytes32[]'), { base: 'bytes32', array: 'dynamic', length: 0 });
  assert.equal(isDynamic('string'), true);
  assert.equal(isDynamic('uint256'), false);
});

test('static words are padded', () => {
  assert.equal(word(1n), '0'.repeat(63) + '1');
  assert.equal(encodeInt(8, -1n), 'f'.repeat(64));
});

test('a lone string gets an offset head', () => {
  const encoded = encodeParameters([{ name: 'label', type: 'string' }], ['hi']);
  assert.equal(encoded, word(32n) + word(2n) + '6869'.padEnd(64, '0'));
});

test('transfer calldata has a selector and two words', () => {
  const result = encodeCalldata(ERC20, 'transfer', [
    '0x9f8c1d2a3b4c5d6e7f8091a2b3c4d5e6f7081920',
    '100',
  ]);
  assert.equal(result.signature, 'transfer(address,uint256)');
  assert.match(result.calldata, /^0x[0-9a-f]{8}([0-9a-f]{64}){2}$/);
  assert.equal(result.calldata.endsWith(word(100n)), true);
});

test('array arguments survive the comma split', () => {
  assert.deepEqual(splitArgs('[1,2],7'), ['[1,2]', '7']);
  assert.equal(encodeValue('uint256[]', '[1,2]'), word(2n) + word(1n) + word(2n));
});

test('flags are read before positional arguments', () => {
  const parsed = parseArgv(['erc20.json', 'transfer', '--args', '0xabc,5', '--json']);
  assert.equal(parsed.kind, 'run');
  if (parsed.kind === 'run') {
    assert.deepEqual(parsed.options.args, ['0xabc', '5']);
    assert.equal(parsed.options.json, true);
  }
});
