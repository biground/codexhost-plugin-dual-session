import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { deflateSync } from "node:zlib";

const ROOT = path.resolve(import.meta.dirname, "..");

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([len, typeBytes, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x >= rx + rw || y < ry || y >= ry + rh) return false;
  const cx =
    x < rx + radius ? rx + radius : x > rx + rw - radius - 1 ? rx + rw - radius - 1 : x;
  const cy =
    y < ry + radius ? ry + radius : y > ry + rh - radius - 1 ? ry + rh - radius - 1 : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function blendPixel(buf, idx, r, g, b, a) {
  const alpha = a / 255;
  const inv = 1 - alpha;
  buf[idx] = Math.round(r * alpha + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
  buf[idx + 3] = Math.min(255, Math.round(a + buf[idx + 3] * inv));
}

function renderIcon(size = 128) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      if (!inRoundedRect(x, y, 6, 6, size - 12, size - 12, 26)) continue;

      const t = (x + y) / (size * 2);
      const r = Math.round(37 + (99 - 37) * t);
      const g = Math.round(99 + (102 - 99) * t);
      const b = Math.round(235 + (241 - 235) * t);
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;

      // Subtle inner frame
      const inOuter = inRoundedRect(x, y, 22, 26, 84, 76, 12);
      const inInner = inRoundedRect(x, y, 26, 30, 76, 68, 9);
      if (inOuter && !inInner) {
        blendPixel(rgba, idx, 255, 255, 255, 235);
      }

      // Left main pane card
      if (inRoundedRect(x, y, 30, 34, 34, 60, 6)) {
        blendPixel(rgba, idx, 255, 255, 255, 42);
      }

      // Right side pane card (brighter to highlight dual pane)
      if (inRoundedRect(x, y, 68, 34, 30, 60, 6)) {
        blendPixel(rgba, idx, 255, 255, 255, 235);
      }

      // Chat lines inside left pane
      if (
        inRoundedRect(x, y, 35, 44, 22, 4, 2) ||
        inRoundedRect(x, y, 35, 54, 16, 4, 2) ||
        inRoundedRect(x, y, 35, 64, 24, 4, 2)
      ) {
        blendPixel(rgba, idx, 255, 255, 255, 210);
      }

      // Chat lines inside right pane
      if (
        inRoundedRect(x, y, 73, 44, 18, 4, 2) ||
        inRoundedRect(x, y, 73, 54, 20, 4, 2) ||
        inRoundedRect(x, y, 73, 64, 14, 4, 2)
      ) {
        blendPixel(rgba, idx, 59, 130, 246, 220);
      }
    }
  }
  return encodeRgbaPng(size, size, rgba);
}

const assetsDir = path.join(ROOT, "assets");
await mkdir(assetsDir, { recursive: true });
const png = renderIcon(128);
const outPath = path.join(assetsDir, "icon.png");
await writeFile(outPath, png);
console.log(`Generated ${outPath} (${png.length} bytes)`);
