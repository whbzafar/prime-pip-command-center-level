import { describe, it, expect } from 'vitest';
import { keccak256, toChecksumEvm, checkAddress, looksSecret } from './walletAddress';
const hx = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
describe('wallet address tools', () => {
  it('keccak256 matches known vectors', () => {
    expect(hx(keccak256(new Uint8Array()))).toBe('c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
    expect(hx(keccak256(new TextEncoder().encode('abc')))).toBe('4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
  });
  it('EIP-55 checksum matches the spec examples', () => {
    for (const a of ['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359', '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB']) expect(toChecksumEvm(a.toLowerCase())).toBe(a);
  });
  it('accepts a good EVM address and rejects a tampered one', async () => {
    expect((await checkAddress('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed')).kind).toBe('evm');
    expect((await checkAddress('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAEd')).kind).toBe('invalid');
  });
  it('validates TRON checksum (USDT contract address) and rejects a changed character', async () => {
    expect((await checkAddress('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')).kind).toBe('tron');
    expect((await checkAddress('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6u')).kind).toBe('invalid');
  });
  it('blocks seed phrases and private keys', async () => {
    expect(looksSecret('abandon ability able about above absent absorb abstract absurd abuse access accident')).toBeTruthy();
    expect(looksSecret('0x' + 'a'.repeat(64))).toBeTruthy();
    expect((await checkAddress('0x' + 'a'.repeat(64))).kind).toBe('secret');
  });
  it('accepts a Solana address', async () => { expect((await checkAddress('So11111111111111111111111111111111111111112')).kind).toBe('solana'); });
});
