'use strict';

// Generates crisp pixel-art yellow rubber duck icons (icon.png, tray-icon.png, icon.ico)
// using only built-in Node.js modules (zlib + fs).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// 16x16 pixel art of the cute small yellow rubber duck (transparent background)
// Palette:
// . = transparent
// O = warm dark outline (#5C3608)
// Y = bright sunny yellow (#FFE02E)
// L = glossy yellow highlight (#FFF7A8)
// W = pure white glint (#FFFFFF)
// S = warm golden shade (#F2A918)
// D = deep amber shadow (#D47B0A)
// B = bright orange beak (#FF7A14)
// R = darker orange beak shade (#D95308)
// E = dark glossy eye (#1B1410)
// T = turquoise water ripple (#2CCCE4)
// C = light turquoise sparkle (#8FF0FF)
const DUCK_16 = [
  '.....OOOOO......',
  '....OLLLLYO.....',
  '...OLWYYYYYO....',
  '...OYYYYYEYOBB..',
  '...OYYYYYYYBBBB.',
  '....OYYYYYOBRR..',
  '.OO..OYYSSO.....',
  'OYYO.OYYYYYOO...',
  'OYYYOYYYYLLYYO..',
  'OYYYYYYYLYYYYYO.',
  '.OYYSSYYYYYSSYO.',
  '.OSSSSYYYYSSSSO.',
  '..ODDDDDDDDDDO..',
  '...OOOOOOOOOO...',
  '..TTTCCCCCCCTTT.',
  '....TTTTTTTTT...'
];

const PALETTE = {
  '.': [0, 0, 0, 0],
  'O': [92, 54, 8, 255],
  'Y': [255, 224, 46, 255],
  'L': [255, 247, 168, 255],
  'W': [255, 255, 255, 255],
  'S': [242, 169, 24, 255],
  'D': [212, 123, 10, 255],
  'B': [255, 122, 20, 255],
  'R': [217, 83, 8, 255],
  'E': [27, 20, 16, 255],
  'T': [44, 204, 228, 235],
  'C': [143, 240, 255, 255]
};

function renderGrid(grid, size) {
  const srcH = grid.length;
  const srcW = grid[0].length;
  const scale = Math.max(1, Math.floor(size / srcW));
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const sy = Math.min(srcH - 1, Math.floor(y / scale));
    const row = grid[sy];
    for (let x = 0; x < size; x++) {
      const sx = Math.min(srcW - 1, Math.floor(x / scale));
      const ch = row[sx] || '.';
      const rgba = PALETTE[ch] || PALETTE['.'];
      const idx = (y * size + x) * 4;
      out[idx] = rgba[0];
      out[idx + 1] = rgba[1];
      out[idx + 2] = rgba[2];
      out[idx + 3] = rgba[3];
    }
  }
  return out;
}

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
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
    raw[y * (stride + 1)] = 0; // no filter
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeICO(pngEntries) {
  // Modern Windows ICO format supports embedded PNG frames directly.
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);     // reserved
  header.writeUInt16LE(1, 2);     // type = 1 (icon)
  header.writeUInt16LE(count, 4); // image count

  const dirEntries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette colors
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4);  // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngEntries.map(e => e.png)]);
}

const outDir = path.join(__dirname, '..');
const png16 = encodePNG(16, 16, renderGrid(DUCK_16, 16));
const png32 = encodePNG(32, 32, renderGrid(DUCK_16, 32));
const png48 = encodePNG(48, 48, renderGrid(DUCK_16, 48));
const png256 = encodePNG(256, 256, renderGrid(DUCK_16, 256));

fs.writeFileSync(path.join(outDir, 'tray-icon.png'), png32);
fs.writeFileSync(path.join(outDir, 'icon.png'), png256);
fs.writeFileSync(path.join(outDir, 'icon.ico'), encodeICO([
  { size: 16, png: png16 },
  { size: 32, png: png32 },
  { size: 48, png: png48 },
  { size: 256, png: png256 }
]));

console.log('Generated icon.png, tray-icon.png, and icon.ico');
