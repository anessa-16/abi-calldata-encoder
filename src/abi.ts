import { createHash } from 'node:crypto';

export type AbiParameter = {
  name: string;
  type: string;
};

export type AbiEntry = {
  type: string;
  name?: string;
  inputs?: AbiParameter[];
};

export type Abi = AbiEntry[];

const HEX_VALUE = /^0x[0-9a-fA-F]*$/;

export function parseType(type: string): { base: string; array: 'none' | 'fixed' | 'dynamic'; length: number } {
  const match = /^(.*)\[(\d*)\]$/.exec(type);
  if (!match) {
    return { base: type, array: 'none', length: 0 };
  }
  return {
    base: match[1],
    array: match[2] === '' ? 'dynamic' : 'fixed',
    length: match[2] === '' ? 0 : Number(match[2]),
  };
}

export function isDynamic(type: string): boolean {
  const parsed = parseType(type);
  if (parsed.array === 'dynamic') {
    return true;
  }
  if (parsed.array === 'fixed') {
    return isDynamic(parsed.base);
  }
  return parsed.base === 'string' || parsed.base === 'bytes';
}

export function word(value: bigint): string {
  if (value < 0n) {
    throw new Error('cannot encode a negative value as an unsigned word');
  }
  const hex = value.toString(16);
  if (hex.length > 64) {
    throw new Error('value does not fit into 32 bytes');
  }
  return hex.padStart(64, '0');
}

export function padRight(hex: string): string {
  const clean = (hex.startsWith('0x') ? hex.slice(2) : hex).toLowerCase();
  const remainder = clean.length % 64;
  return remainder === 0 ? clean : clean + '0'.repeat(64 - remainder);
}

export function encodeUint(bits: number, value: bigint): string {
  if (bits <= 0 || bits > 256 || bits % 8 !== 0) {
    throw new Error(`unsupported integer width: uint${bits}`);
  }
  if (value < 0n) {
    throw new Error('unsigned integer cannot be negative');
  }
  if (value >= 1n << BigInt(bits)) {
    throw new Error(`value is too large for uint${bits}`);
  }
  return word(value);
}

export function encodeInt(bits: number, value: bigint): string {
  if (bits <= 0 || bits > 256 || bits % 8 !== 0) {
    throw new Error(`unsupported integer width: int${bits}`);
  }
  const bound = 1n << BigInt(bits - 1);
  if (value >= bound || value < -bound) {
    throw new Error(`value is out of range for int${bits}`);
  }
  return value < 0n ? word((1n << 256n) + value) : word(value);
}

export function encodeAddress(value: string): string {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new Error(`invalid address: ${value}`);
  }
  return value.slice(2).toLowerCase().padStart(64, '0');
}

export function encodeBool(value: string | boolean): string {
  if (value === true || value === 'true') {
    return word(1n);
  }
  if (value === false || value === 'false') {
    return word(0n);
  }
  throw new Error(`invalid boolean: ${String(value)}`);
}

export function encodeFixedBytes(size: number, value: string): string {
  if (!HEX_VALUE.test(value)) {
    throw new Error(`invalid hex value: ${value}`);
  }
  const clean = value.slice(2);
  if (clean.length % 2 !== 0) {
    throw new Error('hex value must contain whole bytes');
  }
  if (clean.length > size * 2) {
    throw new Error(`bytes${size} received ${clean.length / 2} bytes`);
  }
  return padRight(clean);
}

export function encodeBytes(data: Uint8Array): string {
  return word(BigInt(data.length)) + padRight(Buffer.from(data).toString('hex'));
}

export function encodeStatic(type: string, value: string): string {
  const uint = /^uint(\d+)$/.exec(type);
  if (uint) {
    return encodeUint(Number(uint[1]), toBigInt(value));
  }
  const int = /^int(\d+)$/.exec(type);
  if (int) {
    return encodeInt(Number(int[1]), toBigInt(value));
  }
  const fixed = /^bytes(\d+)$/.exec(type);
  if (fixed) {
    return encodeFixedBytes(Number(fixed[1]), value);
  }
  if (type === 'address') {
    return encodeAddress(value);
  }
  if (type === 'bool') {
    return encodeBool(value);
  }
  throw new Error(`unsupported static type: ${type}`);
}

function toBigInt(value: string): bigint {
  try {
    return BigInt(value);
  } catch {
    throw new Error(`invalid integer value: ${value}`);
  }
}

function toItems(type: string, value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      throw new Error(`${type} expects a JSON array`);
    }
  }
  throw new Error(`${type} expects a JSON array`);
}

function encodeTuple(base: string, items: unknown[]): string {
  const headSize = items.length * 32;
  const heads: string[] = [];
  const tails: string[] = [];
  let tailSize = 0;
  for (const item of items) {
    const encoded = encodeValue(base, item);
    heads.push(word(BigInt(headSize + tailSize)));
    tails.push(encoded);
    tailSize += encoded.length / 2;
  }
  return heads.join('') + tails.join('');
}

export function encodeValue(type: string, value: unknown): string {
  const parsed = parseType(type);
  if (parsed.array === 'dynamic') {
    const items = toItems(type, value);
    const body = isDynamic(parsed.base)
      ? encodeTuple(parsed.base, items)
      : items.map((item) => encodeValue(parsed.base, item)).join('');
    return word(BigInt(items.length)) + body;
  }
  if (parsed.array === 'fixed') {
    const items = toItems(type, value);
    if (items.length !== parsed.length) {
      throw new Error(`${type} expects ${parsed.length} items`);
    }
    return isDynamic(parsed.base)
      ? encodeTuple(parsed.base, items)
      : items.map((item) => encodeValue(parsed.base, item)).join('');
  }
  if (parsed.base === 'string') {
    if (typeof value !== 'string') {
      throw new Error('string parameter expects text');
    }
    return encodeBytes(Buffer.from(value, 'utf8'));
  }
  if (parsed.base === 'bytes') {
    if (typeof value !== 'string' || !HEX_VALUE.test(value)) {
      throw new Error('bytes parameter expects a 0x hex string');
    }
    return encodeBytes(Buffer.from(value.slice(2), 'hex'));
  }
  return encodeStatic(parsed.base, String(value));
}

export function encodeParameters(params: AbiParameter[], values: unknown[]): string {
  if (params.length !== values.length) {
    throw new Error(`expected ${params.length} arguments, received ${values.length}`);
  }
  const headSize = params.length * 32;
  const heads: string[] = [];
  const tails: string[] = [];
  let tailSize = 0;
  params.forEach((param, index) => {
    const encoded = encodeValue(param.type, values[index]);
    if (isDynamic(param.type)) {
      heads.push(word(BigInt(headSize + tailSize)));
      tails.push(encoded);
      tailSize += encoded.length / 2;
    } else {
      heads.push(encoded);
    }
  });
  return heads.join('') + tails.join('');
}

export function canonicalSignature(entry: AbiEntry): string {
  if (!entry.name) {
    throw new Error('ABI entry has no name');
  }
  const inputs = (entry.inputs ?? []).map((input) => input.type).join(',');
  return `${entry.name}(${inputs})`;
}

export function selectorFor(signature: string): string {
  const digest = createHash('sha3-256').update(signature, 'utf8').digest('hex');
  return '0x' + digest.slice(0, 8);
}

export function findFunction(abi: Abi, name: string): AbiEntry {
  const entry = abi.find((item) => item.type === 'function' && item.name === name);
  if (!entry) {
    throw new Error(`function not found in ABI: ${name}`);
  }
  return entry;
}

export function parseAbi(source: string): Abi {
  const parsed: unknown = JSON.parse(source);
  if (!Array.isArray(parsed)) {
    throw new Error('ABI file must contain a JSON array');
  }
  return parsed as Abi;
}

export function encodeCalldata(
  abi: Abi,
  name: string,
  values: unknown[],
  selector?: string,
): { signature: string; selector: string; calldata: string } {
  const entry = findFunction(abi, name);
  const signature = canonicalSignature(entry);
  const chosen = (selector ?? selectorFor(signature)).toLowerCase();
  if (!/^0x[0-9a-f]{8}$/.test(chosen)) {
    throw new Error(`invalid selector: ${chosen}`);
  }
  const body = encodeParameters(entry.inputs ?? [], values);
  return { signature, selector: chosen, calldata: chosen + body };
}
