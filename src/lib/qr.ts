/**
 * A QR code for a short text, drawn as rows of booleans. Only what an invite
 * needs: up to 53 bytes, version 2 or 3, error correction L, one mask.
 */
const VERSIONS = [
  { SIZE: 25, DATA: 34, ECC: 10 },
  { SIZE: 29, DATA: 55, ECC: 15 },
];
export const QR_MAX_BYTES = 53;

/** Reed-Solomon remainder over GF(256), the 0x11d polynomial QR uses. */
function errorCorrection(data: number[], ECC: number): number[] {
  const mul = (a: number, b: number): number => {
    let r = 0;
    for (let i = 7; i >= 0; i--) r = ((r << 1) ^ ((r >> 7) * 0x11d)) ^ (((b >> i) & 1) * a);
    return r;
  };
  const gen = Array<number>(ECC).fill(0);
  gen[ECC - 1] = 1;
  let root = 1;
  for (let i = 0; i < ECC; i++) {
    for (let j = 0; j < ECC; j++) gen[j] = mul(gen[j], root) ^ (gen[j + 1] ?? 0);
    root = mul(root, 2);
  }
  const rem = Array<number>(ECC).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift()!;
    rem.push(0);
    for (let j = 0; j < ECC; j++) rem[j] ^= mul(gen[j], factor);
  }
  return rem;
}

/** Null when the text does not fit. ASCII only, which a link is. */
export function qrRows(text: string): boolean[][] | null {
  const bytes = [...text].map((c) => c.charCodeAt(0));
  if (bytes.length > QR_MAX_BYTES || bytes.some((b) => b > 127)) return null;
  // Two bytes go on saying what follows.
  const { SIZE, DATA, ECC } = VERSIONS.find((v) => bytes.length <= v.DATA - 2)!;

  const bits: number[] = [];
  const put = (value: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, DATA * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < DATA; pad ^= 0xec ^ 0x11) data.push(pad);
  const words = [...data, ...errorCorrection(data, ECC)];

  const dark = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  const fixed = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  const set = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    dark[y][x] = on;
    fixed[y][x] = true;
  };
  for (let i = 0; i < SIZE; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) set(SIZE - 7 + dx, SIZE - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // Level L with mask 0, its check bits and the pattern the standard adds.
  const format = 0b111011111000100;
  const bit = (i: number) => ((format >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(SIZE - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, SIZE - 15 + i, bit(i));
  set(8, SIZE - 8, true);

  let n = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < SIZE; v++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? SIZE - 1 - v : v;
        if (fixed[y][x]) continue;
        const on = n < words.length * 8 && ((words[n >> 3] >> (7 - (n & 7))) & 1) === 1;
        n++;
        dark[y][x] = on !== ((x + y) % 2 === 0);
      }
    }
  }
  return dark;
}
