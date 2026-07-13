const { spawn } = require('child_process');

/**
 * Monta a URL RTSP completa a partir dos dados do dispositivo.
 * Suporta URLs de teste locais (para desenvolvimento sem camera fisica):
 * se rtspPath comecar com "test://", usa uma fonte sintetica do FFmpeg.
 */
function buildRtspUrl(device) {
  if (device.rtsp_path.startsWith('test://')) {
    return device.rtsp_path; // tratado pelos servicos como fonte sintetica
  }
  const auth = device.username
    ? `${encodeURIComponent(device.username)}:${encodeURIComponent(device.password || '')}@`
    : '';
  const path = device.rtsp_path.startsWith('/') ? device.rtsp_path : `/${device.rtsp_path}`;
  return `rtsp://${auth}${device.ip_address}:${device.port}${path}`;
}

/**
 * Retorna os argumentos de input do FFmpeg para o dispositivo.
 * Fonte sintetica (test://) permite validar snapshot/gravacao sem camera real.
 */
function inputArgs(device) {
  const url = buildRtspUrl(device);
  if (url.startsWith('test://')) {
    return ['-re', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=15'];
  }
  return ['-rtsp_transport', 'tcp', '-i', url];
}

/**
 * Testa a conexao com a camera usando ffprobe (timeout de 10s).
 */
function testConnection(device) {
  return new Promise((resolve) => {
    const url = buildRtspUrl(device);

    if (url.startsWith('test://')) {
      return resolve({ ok: true });
    }

    const probe = spawn('ffprobe', [
      '-v', 'error',
      '-rtsp_transport', 'tcp',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=codec_name,width,height',
      '-of', 'json',
      url,
    ]);

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      probe.kill('SIGKILL');
      resolve({ ok: false, error: 'Connection timeout (10s)' });
    }, 10000);

    probe.stdout.on('data', (d) => { stdout += d; });
    probe.stderr.on('data', (d) => { stderr += d; });
    probe.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        try {
          const info = JSON.parse(stdout);
          resolve({ ok: true, stream: info.streams && info.streams[0] });
        } catch {
          resolve({ ok: true });
        }
      } else {
        resolve({ ok: false, error: stderr.trim().split('\n').pop() || 'Unknown error' });
      }
    });
    probe.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, error: err.message });
    });
  });
}

module.exports = { buildRtspUrl, inputArgs, testConnection };
