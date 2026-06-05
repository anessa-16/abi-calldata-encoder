import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { encodeCalldata, parseAbi, type Abi } from './abi.ts';

const USAGE = 'Usage: abienc <abi.json> <function> [--args list] [--selector 0x12345678] [--json]';

export type CliOptions = {
  abiPath: string;
  fn: string;
  args: string[];
  selector?: string;
  json: boolean;
};

export type CliResult = { kind: 'help' } | { kind: 'run'; options: CliOptions };

export function splitArgs(value: string): string[] {
  if (value.trim() === '') {
    return [];
  }
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '[') {
      depth += 1;
    }
    if (char === ']') {
      depth -= 1;
    }
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current.trim());
  return parts;
}

export function parseArgv(argv: string[]): CliResult {
  const positional: string[] = [];
  let args: string[] = [];
  let selector: string | undefined;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--help' || token === '-h') {
      return { kind: 'help' };
    }
    if (token === '--json') {
      json = true;
      continue;
    }
    if (token === '--args' || token === '--selector') {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new Error(`${token} needs a value`);
      }
      if (token === '--args') {
        args = splitArgs(value);
      } else {
        selector = value;
      }
      index += 1;
      continue;
    }
    if (token.startsWith('-')) {
      throw new Error(`unknown flag: ${token}`);
    }
    positional.push(token);
  }
  if (positional.length < 2) {
    throw new Error('expected an ABI file and a function name');
  }
  return {
    kind: 'run',
    options: { abiPath: positional[0], fn: positional[1], args, selector, json },
  };
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function main(argv: string[]): number {
  let parsed: CliResult;
  try {
    parsed = parseArgv(argv);
  } catch (error) {
    console.error(`error: ${message(error)}`);
    console.error(USAGE);
    return 2;
  }
  if (parsed.kind === 'help') {
    console.log(USAGE);
    return 0;
  }
  const { abiPath, fn, args, selector, json } = parsed.options;
  try {
    const abi: Abi = parseAbi(readFileSync(resolve(abiPath), 'utf8'));
    const result = encodeCalldata(abi, fn, args, selector);
    console.log(json ? JSON.stringify(result, null, 2) : result.calldata);
    return 0;
  } catch (error) {
    console.error(`error: ${message(error)}`);
    return 1;
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = main(process.argv.slice(2));
}
