/** Flat shapes over one color, as a PNG: what the app needs to hand the system a
 *  drawing, which it can only take as a file. No compression, so nothing native. */
import type { Shape } from './stationLook';

/** Steps between a shape's color and the body, for its round edges. */
const STEPS = 8;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let c = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  view.setUint32(data.length + 8, (c ^ 0xffffffff) >>> 0);
  return out;
}

/** A zlib stream of stored blocks. */
function stored(raw: Uint8Array): Uint8Array {
  const MAX = 65535;
  const blocks = Math.ceil(raw.length / MAX);
  const out = new Uint8Array(raw.length + blocks * 5 + 6);
  out[0] = 0x78;
  out[1] = 0x01;
  let o = 2;
  for (let b = 0; b < blocks; b++) {
    const part = raw.subarray(b * MAX, (b + 1) * MAX);
    const n = part.length;
    out.set([b === blocks - 1 ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255], o);
    out.set(part, o + 5);
    o += 5 + n;
  }
  let lo = 1;
  let hi = 0;
  for (let i = 0; i < raw.length; i++) {
    lo = (lo + raw[i]) % 65521;
    hi = (hi + lo) % 65521;
  }
  out.set([hi >> 8, hi & 255, lo >> 8, lo & 255], o);
  return out;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function flatPng(body: string, shapes: readonly Shape[], side: number): Uint8Array {
  const base = rgb(body);
  const colors = [...new Set(shapes.map((s) => s.color))];
  // The body, and then every color in STEPS shades that end in the color itself.
  const palette = [base, ...colors.flatMap((c) => {
    const to = rgb(c);
    return Array.from({ length: STEPS }, (_, k) => base.map((v, i) => Math.round(v + ((to[i] - v) * (k + 1)) / STEPS)));
  })].flat();

  // A byte ahead of each row says it is not filtered.
  const row = side + 1;
  const raw = new Uint8Array(row * side);
  const u = side / 100;
  for (const s of shapes) {
    const full = (colors.indexOf(s.color) + 1) * STEPS;
    const [x0, y0, x1, y1] = [s.x, s.y, s.x + s.w, s.y + s.h].map((v) => Math.round(v * u));
    const r = Math.min(s.round * u, (x1 - x0) / 2, (y1 - y0) / 2);
    for (let y = y0; y < y1; y++) {
      const start = y * row + 1;
      const dy = Math.max(y0 + r - y - 0.5, y + 0.5 - (y1 - r), 0);
      if (dy === 0) {
        raw.fill(full, start + x0, start + x1);
        continue;
      }
      for (let x = x0; x < x1; x++) {
        const dx = Math.max(x0 + r - x - 0.5, x + 0.5 - (x1 - r), 0);
        const step = Math.round(Math.min(1, r + 0.5 - Math.hypot(dx, dy)) * STEPS);
        if (step > 0) raw[start + x] = full - STEPS + step;
      }
    }
  }

  const head = new Uint8Array(13);
  const view = new DataView(head.buffer);
  view.setUint32(0, side);
  view.setUint32(4, side);
  head.set([8, 3], 8);
  const parts = [
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('PLTE', Uint8Array.from(palette)),
    chunk('IDAT', stored(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
