/**
 * Wallet address tools. Everything runs in the browser: nothing typed here is ever sent to our server.
 * Checks the checksum of TRON (TRC20), EVM (ERC20 / BEP20, EIP-55) and Solana addresses, and refuses anything that looks
 * like a seed phrase or a private key, because those must never be pasted into any website.
 */
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Decode(s: string): Uint8Array | null {
  if (!s) return null;
  let n = 0n;
  for (const ch of s) { const v = B58.indexOf(ch); if (v < 0) return null; n = n * 58n + BigInt(v); }
  const bytes: number[] = [];
  while (n > 0n) { bytes.push(Number(n & 0xffn)); n >>= 8n; }
  for (const ch of s) { if (ch === '1') bytes.push(0); else break; }
  return Uint8Array.from(bytes.reverse());
}

async function sha256(b: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', b as unknown as BufferSource));
}

// ───────── Keccak-256 (the Ethereum hash, NOT NIST SHA3), compact BigInt version
const M64 = (1n << 64n) - 1n;
const rotl = (x: bigint, n: number) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64);
const RC: bigint[] = (() => {
  const out: bigint[] = []; let lfsr = 1;
  for (let r = 0; r < 24; r++) {
    let rc = 0n;
    for (let j = 0; j < 7; j++) {
      const bit = lfsr & 1; lfsr = lfsr & 0x80 ? ((lfsr << 1) ^ 0x71) & 0xff : (lfsr << 1) & 0xff;
      if (bit) rc ^= 1n << BigInt((1 << j) - 1);
    }
    out.push(rc);
  }
  return out;
})();
function keccakF(A: bigint[]) {
  for (let round = 0; round < 24; round++) {
    const C = new Array<bigint>(5), D = new Array<bigint>(5);
    for (let x = 0; x < 5; x++) C[x] = A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20];
    for (let x = 0; x < 5; x++) D[x] = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1);
    for (let i = 0; i < 25; i++) A[i] ^= D[i % 5];
    let x = 1, y = 0, cur = A[1];
    for (let t = 0; t < 24; t++) {
      [x, y] = [y, (2 * x + 3 * y) % 5];
      const nxt = A[x + 5 * y]; A[x + 5 * y] = rotl(cur, (((t + 1) * (t + 2)) / 2) % 64); cur = nxt;
    }
    for (let yy = 0; yy < 5; yy++) {
      const T = A.slice(5 * yy, 5 * yy + 5);
      for (let xx = 0; xx < 5; xx++) A[xx + 5 * yy] = T[xx] ^ (~T[(xx + 1) % 5] & M64 & T[(xx + 2) % 5]);
    }
    A[0] ^= RC[round];
  }
}
export function keccak256(data: Uint8Array): Uint8Array {
  const rate = 136; const A = new Array<bigint>(25).fill(0n);
  const padded = new Uint8Array(Math.ceil((data.length + 1) / rate) * rate); padded.set(data); padded[data.length] ^= 0x01; padded[padded.length - 1] ^= 0x80;
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) { let lane = 0n; for (let b = 7; b >= 0; b--) lane = (lane << 8n) | BigInt(padded[off + i * 8 + b]); A[i] ^= lane; }
    keccakF(A);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i++) { let lane = A[i]; for (let b = 0; b < 8; b++) { out[i * 8 + b] = Number(lane & 0xffn); lane >>= 8n; } }
  return out;
}
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const utf8 = (s: string) => new TextEncoder().encode(s);

/** EIP-55 mixed-case checksum form of an EVM address. */
export function toChecksumEvm(addr: string): string {
  const a = addr.replace(/^0x/i, '').toLowerCase(); const h = hex(keccak256(utf8(a)));
  return '0x' + [...a].map((c, i) => (/[a-f]/.test(c) && parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c)).join('');
}

export type AddrResult =
  | { kind: 'secret'; why: string }
  | { kind: 'empty' }
  | { kind: 'invalid'; why: string }
  | { kind: 'tron'; address: string; note: string }
  | { kind: 'evm'; address: string; checksum: 'valid' | 'none' | 'bad'; note: string }
  | { kind: 'solana'; address: string; note: string };

/** Things that must never be pasted into a website: seed phrases, private keys. */
export function looksSecret(raw: string): string | null {
  const s = raw.trim();
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length >= 12 && words.length <= 24 && words.every((w) => /^[a-z]{3,8}$/.test(w))) return 'This looks like a wallet seed phrase (recovery words).';
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(s)) return 'This looks like a private key (or a transaction hash).';
  if (/^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(s)) return 'This looks like a private key.';
  if (/^[xyz]prv[1-9A-HJ-NP-Za-km-z]{100,112}$/.test(s)) return 'This looks like an extended private key.';
  return null;
}

export async function checkAddress(raw: string): Promise<AddrResult> {
  const s = raw.trim(); if (!s) return { kind: 'empty' };
  const secret = looksSecret(s); if (secret) return { kind: 'secret', why: secret };
  if (/^0x/i.test(s)) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(s)) return { kind: 'invalid', why: 'An EVM address is 0x followed by exactly 40 letters/digits (0-9, a-f).' };
    const body = s.slice(2); const mixed = /[a-f]/.test(body) && /[A-F]/.test(body);
    const proper = toChecksumEvm(s);
    const checksum = mixed ? (proper === '0x' + body ? 'valid' : 'bad') : 'none';
    if (checksum === 'bad') return { kind: 'invalid', why: 'The upper/lower-case pattern does not match this address: one character was probably mistyped or changed. Do not send.' };
    return { kind: 'evm', address: proper, checksum, note: checksum === 'valid' ? 'Checksum verified.' : 'All one case, so there is no checksum to verify. Copy it again from the source and compare the first and last 6 characters.' };
  }
  const dec = base58Decode(s);
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(s)) {
    if (!dec || dec.length !== 25 || dec[0] !== 0x41) return { kind: 'invalid', why: 'Not a valid TRON address.' };
    const sum = (await sha256(await sha256(dec.slice(0, 21)))).slice(0, 4);
    if (!sum.every((b, i) => b === dec[21 + i])) return { kind: 'invalid', why: 'TRON checksum failed: a character is wrong. Do not send.' };
    return { kind: 'tron', address: s, note: 'Checksum verified. This is a TRON address (TRC20 network).' };
  }
  if (dec && dec.length === 32 && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return { kind: 'solana', address: s, note: 'Valid Solana address format. Solana addresses have no checksum, so compare it carefully.' };
  return { kind: 'invalid', why: 'Not recognised. Supported: TRON (starts with T), Ethereum / BNB Smart Chain (starts with 0x), Solana.' };
}
