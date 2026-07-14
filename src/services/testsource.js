const zlib = require('zlib');

/**
 * Fonte de video sintetica para testes sem camera fisica.
 * Gera um PNG valido em Node puro (sem dependencias nativas):
 * padrao de barras coloridas com bloco que se move a cada segundo.
 */

const W = 640;
const H = 360;

// tabela CRC32 (exigida pelo formato PNG)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const BARS = [
  [235, 235, 235], [235, 235, 60], [60, 220, 220], [70, 200, 80],
  [220, 70, 200], [220, 60, 60], [60, 80, 220], [30, 30, 30],
];

/**
 * Renderiza o frame atual como Buffer PNG.
 */
function renderFrame(now = Date.now()) {
  // raster RGB com byte de filtro 0 no inicio de cada linha
  const stride = 1 + W * 3;
  const raw = Buffer.alloc(stride * H);
  const barW = Math.ceil(W / BARS.length);
  const t = Math.floor(now / 1000);
  const markerX = (t * 40) % (W - 40); // bloco que anda a cada segundo

  for (let y = 0; y < H; y++) {
    const row = y * stride;
    raw[row] = 0; // filtro: none
    for (let x = 0; x < W; x++) {
      let [r, g, b] = BARS[Math.min(Math.floor(x / barW), BARS.length - 1)];
      // faixa inferior: gradiente que varia com o tempo
      if (y > H - 60) {
        const p = (x / W + (now % 5000) / 5000) % 1;
        r = Math.floor(40 + 180 * p);
        g = 40;
        b = Math.floor(220 - 180 * p);
      }
      // bloco marcador de movimento
      if (y > 40 && y < 90 && x > markerX && x < markerX + 40) {
        r = 255; g = 255; b = 255;
      }
      const o = row + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 2;  // color type: truecolor RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

module.exports = { renderFrame };
