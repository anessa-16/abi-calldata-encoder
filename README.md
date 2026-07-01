# abi-calldata-encoder

Encode EVM calldata from a JSON ABI and a short argument list. Node 22 built-ins only, so there is nothing to install.

## Quick start

```sh
git clone https://github.com/anessa-16/abi-calldata-encoder
cd abi-calldata-encoder
node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x9f8c1d2a3b4c5d6e7f8091a2b3c4d5e6f7081920,100
```

## Flags

| Flag | Value | Default | Notes |
| --- | --- | --- | --- |
| `abi.json` | path | required | JSON array exported by solc or a block explorer |
| `function` | name | required | must be a `function` entry in that ABI |
| `--args` | comma list | empty | brackets are respected, so `--args [1,2],7` stays two values |
| `--selector` | `0x` + 8 hex | derived | overrides the computed selector |
| `--json` | none | off | prints signature, selector and calldata |
| `--help` | none | off | prints the usage line |

## Sample run

```sh
$ node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x9f8c1d2a3b4c5d6e7f8091a2b3c4d5e6f7081920,100
0x40c10f190000000000000000000000009f8c1d2a3b4c5d6e7f8091a2b3c4d5e6f70819200000000000000000000000000000000000000000000000000000000000000064
```

```sh
$ node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x9f8c1d2a3b4c5d6e7f8091a2b3c4d5e6f7081920,100 --json
{
  "signature": "transfer(address,uint256)",
  "selector": "0x40c10f19",
  "calldata": "0x40c10f19..."
}
```

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | calldata printed |
| 1 | ABI or encoding error |
| 2 | bad flags or missing arguments |

## What is supported

- static: `uint<M>`, `int<M>`, `address`, `bool`, `bytes<M>`
- dynamic: `string`, `bytes`, `T[]`, `T[N]`
- arrays of dynamic types use the same offset layout solc produces

## Known limits

- Node has no keccak-256, so the default selector is the first four bytes of sha3-256. Pass `--selector` with a real value before you send a transaction.
- tuples and `function` types are rejected with an error instead of being guessed.

## Tests

```sh
node --experimental-strip-types --test tests/
```
