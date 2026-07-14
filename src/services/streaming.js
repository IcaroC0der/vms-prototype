const { isTest, cameraFetch, fetchSnapshot } = require('./camera');

/**
 * Live view sem FFmpeg, com endpoint unico para o frontend:
 * - Se a camera tem mjpeg_path: faz proxy direto do stream MJPEG dela.
 * - Se nao tem (ou e fonte de teste): sintetiza um multipart buscando
 *   snapshots em loop (~2 fps), suficiente para monitoramento.
 */

const BOUNDARY = 'vmsframe';
const POLL_INTERVAL_MS = 33;

function writeHead(res, contentType) {
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-cache, no-store',
    Connection: 'close',
    Pragma: 'no-cache',
  });
}

/**
 * Proxy do MJPEG nativo da camera para o cliente.
 */
async function proxyMjpeg(device, res) {
  const upstream = await cameraFetch(device, device.mjpeg_path, { timeoutMs: 0 });
  if (!upstream.ok || !upstream.body) {
    res.status(502).json({ error: `Camera respondeu HTTP ${upstream.status} no stream MJPEG` });
    upstream.body?.cancel();
    return;
  }
  writeHead(res, upstream.headers.get('content-type') || `multipart/x-mixed-replace; boundary=${BOUNDARY}`);

  const { Readable } = require('stream');
  const nodeStream = Readable.fromWeb(upstream.body);
  res.on('close', () => nodeStream.destroy());
  nodeStream.pipe(res);
}

/**
 * Multipart sintetizado por polling de snapshots.
 */
function pollSnapshots(device, res) {
  writeHead(res, `multipart/x-mixed-replace; boundary=${BOUNDARY}`);
  let closed = false;
  res.on('close', () => { closed = true; });

  (async () => {
    while (!closed) {
      const started = Date.now();
      try {
        const { buffer, contentType } = await fetchSnapshot(device);
        if (closed) break;
        res.write(`--${BOUNDARY}\r\nContent-Type: ${contentType}\r\nContent-Length: ${buffer.length}\r\n\r\n`);
        res.write(buffer);
        res.write('\r\n');
      } catch {
        // camera indisponivel no momento: aguarda e tenta de novo
      }
      const wait = Math.max(0, POLL_INTERVAL_MS - (Date.now() - started));
      await new Promise((r) => setTimeout(r, wait));
    }
    res.end();
  })();
}

function attachClient(device, res) {
  if (!isTest(device) && device.mjpeg_path) {
    proxyMjpeg(device, res).catch((err) => {
      if (!res.headersSent) res.status(502).json({ error: err.message });
      else res.end();
    });
  } else {
    pollSnapshots(device, res);
  }
}

module.exports = { attachClient };
