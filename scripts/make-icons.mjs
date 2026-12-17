// Generates the app icons (SVG + PNGs) with no dependencies: node scripts/make-icons.mjs
// The mark is an interval, "[ • ]", on a teal-to-indigo gradient.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(out, { recursive: true });

const C1 = [15, 157, 143]; // teal
const C2 = [91, 76, 230]; // indigo

// Shapes in a 64-unit design space.
const RECTS = [
  [15, 17, 20, 47], [15, 17, 26, 22], [15, 42, 26, 47], // [
  [44, 17, 49, 47], [38, 17, 49, 22], [38, 42, 49, 47], // ]
];
const DOT = [32, 32, 5.5];

writeFileSync(
  path.join(out, 'icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgb(${C1})"/><stop offset="1" stop-color="rgb(${C2})"/></linearGradient></defs>
  <rect width="64" height="64" rx="14" fill="url(#g)"/>
  <g fill="#fff">${RECTS.map(([x0, y0, x1, y1]) => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/>`).join('')}<circle cx="${DOT[0]}" cy="${DOT[1]}" r="${DOT[2]}"/></g>
</svg>
`,
);

// ---- minimal PNG encoder (RGBA, no filtering)
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(size, pixel) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(size * stride);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = y * stride + 1 + x * 4;
      const [r, g, b, a] = pixel(x, y);
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function draw(size, { radius = 14, scale = 1 } = {}) {
  const s = 64 / size;
  const inBg = (u, v) => {
    if (!radius) return true;
    const cx = Math.min(Math.max(u, radius), 64 - radius);
    const cy = Math.min(Math.max(v, radius), 64 - radius);
    return (u - cx) ** 2 + (v - cy) ** 2 <= radius * radius;
  };
  const inMark = (u, v) => {
    const x = 32 + (u - 32) / scale;
    const y = 32 + (v - 32) / scale;
    if (RECTS.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) return true;
    return (x - DOT[0]) ** 2 + (y - DOT[1]) ** 2 <= DOT[2] ** 2;
  };
  const N = 4; // supersampling
  return png(size, (x, y) => {
    let bg = 0;
    let fg = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const u = (x + (i + 0.5) / N) * s;
      const v = (y + (j + 0.5) / N) * s;
      if (inBg(u, v)) { bg++; if (inMark(u, v)) fg++; }
    }
    const t = (x + y) / (2 * size);
    const base = C1.map((c, k) => c + (C2[k] - c) * t);
    const f = bg ? fg / bg : 0;
    return [...base.map((c) => Math.round(c * (1 - f) + 255 * f)), Math.round((bg / (N * N)) * 255)];
  });
}

writeFileSync(path.join(out, 'icon-192.png'), draw(192));
writeFileSync(path.join(out, 'icon-512.png'), draw(512));
writeFileSync(path.join(out, 'icon-maskable-512.png'), draw(512, { radius: 0, scale: 0.72 }));
writeFileSync(path.join(out, 'apple-touch-icon.png'), draw(180, { radius: 0, scale: 0.86 }));
console.log(`Icons written to ${out}`);
