const crypto = require('crypto');

/**
 * Cliente HTTP para cameras IP.
 * Suporta autenticacao Basic e Digest (MD5), as duas mais comuns em cameras.
 * Dispositivos com snapshot_path "test://demo" usam a fonte sintetica local.
 */

function isTest(device) {
  return device.snapshot_path.startsWith('test://');
}

function buildUrl(device, targetPath) {
  const path = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  return `http://${device.ip_address}:${device.port}${path}`;
}

function basicHeader(device) {
  const token = Buffer.from(`${device.username}:${device.password || ''}`).toString('base64');
  return `Basic ${token}`;
}

function md5(s) {
  return crypto.createHash('md5').update(s).digest('hex');
}

/**
 * Monta o header Authorization: Digest a partir do desafio WWW-Authenticate.
 */
function digestHeader(device, method, url, challenge) {
  const params = {};
  for (const m of challenge.matchAll(/(\w+)=(?:"([^"]*)"|([^\s,]+))/g)) {
    params[m[1]] = m[2] !== undefined ? m[2] : m[3];
  }
  const uri = new URL(url).pathname + (new URL(url).search || '');
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');
  const ha1 = md5(`${device.username}:${params.realm}:${device.password || ''}`);
  const ha2 = md5(`${method}:${uri}`);
  const qop = params.qop ? params.qop.split(',')[0].trim() : null;
  const response = qop
    ? md5(`${ha1}:${params.nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
    : md5(`${ha1}:${params.nonce}:${ha2}`);

  let header = `Digest username="${device.username}", realm="${params.realm}", nonce="${params.nonce}", uri="${uri}", response="${response}"`;
  if (params.opaque) header += `, opaque="${params.opaque}"`;
  if (qop) header += `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"`;
  return header;
}

/**
 * GET autenticado na camera. Tenta sem auth; em caso de 401,
 * responde ao desafio (Digest ou Basic) e tenta novamente.
 */
async function cameraFetch(device, targetPath, { timeoutMs = 10000 } = {}) {
  const url = buildUrl(device, targetPath);
  const options = {};
  if (timeoutMs > 0) options.signal = AbortSignal.timeout(timeoutMs);

  let res = await fetch(url, options);
  if (res.status === 401 && device.username) {
    const challenge = res.headers.get('www-authenticate') || '';
    const auth = /^digest/i.test(challenge)
      ? digestHeader(device, 'GET', url, challenge)
      : basicHeader(device);
    res.body?.cancel();
    options.headers = { Authorization: auth };
    res = await fetch(url, options);
  }
  return res;
}

/**
 * Testa a conexao buscando o snapshot da camera.
 */
async function testConnection(device) {
  if (isTest(device)) return { ok: true, contentType: 'image/png' };
  try {
    const res = await cameraFetch(device, device.snapshot_path, { timeoutMs: 8000 });
    if (!res.ok) {
      res.body?.cancel();
      return { ok: false, error: `HTTP ${res.status} ${res.statusText}` };
    }
    const type = res.headers.get('content-type') || '';
    res.body?.cancel();
    if (!type.startsWith('image/')) {
      return { ok: false, error: `Resposta nao e imagem (content-type: ${type || 'desconhecido'})` };
    }
    return { ok: true, contentType: type };
  } catch (err) {
    return { ok: false, error: err.name === 'TimeoutError' ? 'Connection timeout (8s)' : err.message };
  }
}

/**
 * Busca um snapshot e retorna { buffer, contentType }.
 */
async function fetchSnapshot(device) {
  if (isTest(device)) {
    const { renderFrame } = require('./testsource');
    return { buffer: renderFrame(), contentType: 'image/png' };
  }
  const res = await cameraFetch(device, device.snapshot_path, { timeoutMs: 10000 });
  if (!res.ok) throw new Error(`Camera respondeu HTTP ${res.status}`);
  const contentType = res.headers.get('content-type') || 'image/jpeg';
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length === 0) throw new Error('Camera retornou imagem vazia');
  return { buffer, contentType };
}

module.exports = { isTest, buildUrl, cameraFetch, testConnection, fetchSnapshot };
