const fs = require('fs');
const path = require('path');
const { snapshots } = require('../db/client');
const { fetchSnapshot } = require('./camera');

const STORAGE_PATH = process.env.STORAGE_PATH || path.join(__dirname, '../../storage');

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/**
 * Busca o frame atual via HTTP e salva no armazenamento local.
 */
async function capture(device) {
  const { buffer, contentType } = await fetchSnapshot(device);

  const dir = path.join(STORAGE_PATH, 'snapshots', device.id);
  fs.mkdirSync(dir, { recursive: true });

  const ext = EXT[contentType.split(';')[0].trim()] || 'jpg';
  const filename = `${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, buffer);

  return snapshots.create({
    device_id: device.id,
    file_path: filePath,
    file_size_bytes: buffer.length,
  });
}

module.exports = { capture };
