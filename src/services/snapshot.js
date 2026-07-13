const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { snapshots } = require('../db/client');
const { inputArgs } = require('./camera');

const STORAGE_PATH = process.env.STORAGE_PATH || path.join(__dirname, '../../storage');

/**
 * Captura um frame unico da camera e salva como JPEG.
 */
function capture(device) {
  return new Promise((resolve, reject) => {
    const dir = path.join(STORAGE_PATH, 'snapshots', device.id);
    fs.mkdirSync(dir, { recursive: true });

    const filename = `${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`;
    const filePath = path.join(dir, filename);

    const args = [...inputArgs(device), '-vframes', '1', '-q:v', '2', '-y', filePath];
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });

    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('Snapshot timeout (15s)'));
    }, 15000);

    proc.stderr.on('data', (d) => { stderr += d; });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !fs.existsSync(filePath)) {
        return reject(new Error(stderr.trim().split('\n').pop() || 'Snapshot failed'));
      }
      const stat = fs.statSync(filePath);
      const snapshot = snapshots.create({
        device_id: device.id,
        file_path: filePath,
        file_size_bytes: stat.size,
      });
      resolve(snapshot);
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

module.exports = { capture };
