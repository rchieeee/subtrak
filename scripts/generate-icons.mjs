import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sdRoundedBox(px, py, hw, hh, r) {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax;
  const e0y = by - ay;
  const e1x = cx - bx;
  const e1y = cy - by;
  const e2x = ax - cx;
  const e2y = ay - cy;

  const v0x = px - ax;
  const v0y = py - ay;
  const v1x = px - bx;
  const v1y = py - by;
  const v2x = px - cx;
  const v2y = py - cy;

  const t0 = Math.max(0, Math.min(1, (v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y)));
  const t1 = Math.max(0, Math.min(1, (v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y)));
  const t2 = Math.max(0, Math.min(1, (v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y)));

  const pq0x = v0x - e0x * t0;
  const pq0y = v0y - e0y * t0;
  const pq1x = v1x - e1x * t1;
  const pq1y = v1y - e1y * t1;
  const pq2x = v2x - e2x * t2;
  const pq2y = v2y - e2y * t2;

  const s = Math.sign(e0x * e2y - e0y * e2x);
  const d0x = pq0x * pq0x + pq0y * pq0y;
  const d0y = s * (v0x * e0y - v0y * e0x);
  const d1x = pq1x * pq1x + pq1y * pq1y;
  const d1y = s * (v1x * e1y - v1y * e1x);
  const d2x = pq2x * pq2x + pq2y * pq2y;
  const d2y = s * (v2x * e2y - v2y * e2x);

  const minD = Math.min(d0x, d1x, d2x);
  const minW = Math.min(d0y, d1y, d2y);
  return -Math.sqrt(minD) * Math.sign(minW);
}

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sampleTrakPixel(nx, ny, transparentOutsideRoundRect) {
  // Background squircle clipping (for transparent favicon)
  if (transparentOutsideRoundRect) {
    const outsideDist = sdRoundedBox(nx - 0.5, ny - 0.5, 0.5, 0.5, 0.22);
    if (outsideDist > 0) {
      return [0, 0, 0, 0];
    }
  }

  // Solid matte #111110 background
  let red = 17;
  let green = 17;
  let blue = 16;

  // Fold horizontally around x = 0.5 for exact symmetry
  const ax = Math.abs(nx - 0.5);

  // Chubby squircle Trak 2.0 cat cranium & cheeks
  const dHead = sdRoundedBox(ax, ny - 0.52, 0.258, 0.175, 0.166);

  // Softer rounded triangular ear tucked cleanly inside outer cheek contour
  const dEar =
    sdTriangle(ax, ny, 0.062, 0.38, 0.222, 0.505, 0.212, 0.232) - 0.03;

  const dCatHead = smin(dHead, dEar, 0.048);

  // Expressive crisp eyes punched inside white head
  const dEye = Math.hypot(ax - 0.092, ny - 0.515) - 0.042;

  // Vault Emerald #10C97E collar charm below chin
  const dCollar = Math.hypot(ax, ny - 0.762) - 0.042;

  if (dCatHead <= 0 && dEye > 0) {
    red = 255;
    green = 255;
    blue = 255;
  } else if (dCollar <= 0) {
    red = 16;
    green = 201;
    blue = 126;
  }

  return [red, green, blue, 255];
}

function renderIcon(size, { transparentCorners = true } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  // 4x4 supersampling for clean, sharp edges across 64px..512px
  const offsets = [0.125, 0.375, 0.625, 0.875];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const [r, g, b, a] = sampleTrakPixel(
            (x + ox) / size,
            (y + oy) / size,
            transparentCorners
          );
          rSum += r;
          gSum += g;
          bSum += b;
          aSum += a;
        }
      }
      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(rSum / 16);
      rgba[idx + 1] = Math.round(gSum / 16);
      rgba[idx + 2] = Math.round(bSum / 16);
      rgba[idx + 3] = Math.round(aSum / 16);
    }
  }
  return encodePNG(size, size, rgba);
}

const root = process.cwd();
const publicDir = path.join(root, 'public');
const assetsDir = path.join(root, 'assets');
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(assetsDir, { recursive: true });

const outputs = [
  { file: path.join(publicDir, 'icon-192.png'), size: 192, transparentCorners: false },
  { file: path.join(publicDir, 'icon-512.png'), size: 512, transparentCorners: false },
  { file: path.join(publicDir, 'apple-touch-icon.png'), size: 180, transparentCorners: false },
  { file: path.join(publicDir, 'favicon.png'), size: 64, transparentCorners: true },
  { file: path.join(assetsDir, 'icon.png'), size: 512, transparentCorners: false },
  { file: path.join(assetsDir, 'favicon.png'), size: 64, transparentCorners: true },
];

for (const out of outputs) {
  const buf = renderIcon(out.size, { transparentCorners: out.transparentCorners });
  fs.writeFileSync(out.file, buf);
  console.log(`Generated ${path.relative(root, out.file)} (${out.size}x${out.size}, ${buf.length} bytes)`);
}
