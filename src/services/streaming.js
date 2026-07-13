const { spawn } = require('child_process');
const { inputArgs } = require('./camera');

/**
 * Streaming MJPEG sob demanda.
 * Mantem um processo FFmpeg por camera, compartilhado entre todos os
 * clientes conectados. Quando o ultimo cliente desconecta, o processo
 * e encerrado apos um curto periodo de tolerancia.
 */

const BOUNDARY = 'vmsframe';
const streams = new Map(); // deviceId -> { proc, clients: Set<res>, buffer, killTimer }

function startFfmpeg(device) {
  const args = [
    ...inputArgs(device),
    '-f', 'mjpeg',
    '-q:v', '7',
    '-r', '10',
    '-an',
    'pipe:1',
  ];
  return spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
}

function broadcastFrame(entry, frame) {
  const head = Buffer.from(
    `--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`
  );
  const tail = Buffer.from('\r\n');
  for (const res of entry.clients) {
    res.write(head);
    res.write(frame);
    res.write(tail);
  }
}

/**
 * Extrai frames JPEG completos (SOI 0xFFD8 ... EOI 0xFFD9) do buffer.
 */
function extractFrames(entry, chunk) {
  entry.buffer = Buffer.concat([entry.buffer, chunk]);
  let start;
  while ((start = entry.buffer.indexOf(Buffer.from([0xff, 0xd8]))) !== -1) {
    const end = entry.buffer.indexOf(Buffer.from([0xff, 0xd9]), start + 2);
    if (end === -1) break;
    const frame = entry.buffer.subarray(start, end + 2);
    entry.buffer = entry.buffer.subarray(end + 2);
    broadcastFrame(entry, frame);
  }
  // protecao contra buffer crescer sem achar frames validos
  if (entry.buffer.length > 5 * 1024 * 1024) entry.buffer = Buffer.alloc(0);
}

function ensureStream(device) {
  let entry = streams.get(device.id);
  if (entry) {
    if (entry.killTimer) {
      clearTimeout(entry.killTimer);
      entry.killTimer = null;
    }
    return entry;
  }

  const proc = startFfmpeg(device);
  entry = { proc, clients: new Set(), buffer: Buffer.alloc(0), killTimer: null };
  streams.set(device.id, entry);

  proc.stdout.on('data', (chunk) => extractFrames(entry, chunk));
  proc.on('close', () => {
    for (const res of entry.clients) res.end();
    streams.delete(device.id);
  });
  return entry;
}

function stopIfIdle(deviceId) {
  const entry = streams.get(deviceId);
  if (!entry || entry.clients.size > 0) return;
  entry.killTimer = setTimeout(() => {
    if (entry.clients.size === 0) entry.proc.kill('SIGKILL');
  }, 5000);
}

/**
 * Conecta um cliente HTTP ao stream MJPEG da camera.
 */
function attachClient(device, res) {
  const entry = ensureStream(device);
  res.writeHead(200, {
    'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
    'Cache-Control': 'no-cache, no-store',
    Connection: 'close',
    Pragma: 'no-cache',
  });
  entry.clients.add(res);
  res.on('close', () => {
    entry.clients.delete(res);
    stopIfIdle(device.id);
  });
}

function shutdownAll() {
  for (const entry of streams.values()) entry.proc.kill('SIGKILL');
  streams.clear();
}

module.exports = { attachClient, shutdownAll };
