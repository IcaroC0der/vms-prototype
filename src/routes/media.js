const express = require('express');
const fs = require('fs');
const path = require('path');
const { devices, recordings, snapshots } = require('../db/client');
const streaming = require('../services/streaming');
const snapshotService = require('../services/snapshot');

const STORAGE_PATH = process.env.STORAGE_PATH || path.join(__dirname, '../../storage');

const router = express.Router();

function loadDevice(req, res) {
  const device = devices.get(req.params.id);
  if (!device) {
    res.status(404).json({ error: 'Dispositivo nao encontrado' });
    return null;
  }
  return device;
}

// ---- Live view (MJPEG proxy ou polling de snapshots) ----
router.get('/devices/:id/stream', (req, res) => {
  const device = loadDevice(req, res);
  if (!device) return;
  streaming.attachClient(device, res);
});

// ---- Snapshot ----
router.post('/devices/:id/snapshot', async (req, res) => {
  const device = loadDevice(req, res);
  if (!device) return;
  try {
    const snap = await snapshotService.capture(device);
    res.status(201).json({
      id: snap.id,
      device_id: snap.device_id,
      captured_at: snap.captured_at,
      file_size_bytes: snap.file_size_bytes,
    });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

router.get('/snapshots', (req, res) => {
  const list = snapshots.list(req.query.device_id);
  res.json(list.map((s) => ({
    id: s.id,
    device_id: s.device_id,
    device_name: s.device_name,
    captured_at: s.captured_at,
    file_size_bytes: s.file_size_bytes,
  })));
});

router.get('/snapshots/:id/file', (req, res) => {
  const snap = snapshots.get(req.params.id);
  if (!snap || !fs.existsSync(snap.file_path)) {
    return res.status(404).json({ error: 'Snapshot nao encontrado' });
  }
  res.sendFile(snap.file_path);
});

router.delete('/snapshots/:id', (req, res) => {
  const snap = snapshots.get(req.params.id);
  if (!snap) return res.status(404).json({ error: 'Snapshot nao encontrado' });
  if (fs.existsSync(snap.file_path)) fs.unlinkSync(snap.file_path);
  snapshots.remove(snap.id);
  res.status(204).end();
});

// ---- Recordings (gravadas no navegador via MediaRecorder e enviadas como WebM) ----
router.post(
  '/devices/:id/recordings',
  express.raw({ type: ['video/webm', 'video/mp4', 'application/octet-stream'], limit: '500mb' }),
  (req, res) => {
    const device = loadDevice(req, res);
    if (!device) return;
    if (!req.body || !req.body.length) {
      return res.status(400).json({ error: 'Corpo vazio: envie o video gravado no corpo da requisicao' });
    }

    const durationSeconds = req.query.duration_seconds ? Number(req.query.duration_seconds) : null;
    const endedAt = new Date();
    const startedAt = durationSeconds
      ? new Date(endedAt.getTime() - durationSeconds * 1000)
      : endedAt;

    const day = startedAt.toISOString().slice(0, 10);
    const dir = path.join(STORAGE_PATH, 'recordings', device.id, day);
    fs.mkdirSync(dir, { recursive: true });

    const ext = (req.headers['content-type'] || '').includes('mp4') ? 'mp4' : 'webm';
    const filePath = path.join(dir, `${startedAt.toISOString().replace(/[:.]/g, '-')}.${ext}`);
    fs.writeFileSync(filePath, req.body);

    const rec = recordings.create({
      device_id: device.id,
      file_path: filePath,
      started_at: startedAt.toISOString(),
      ended_at: endedAt.toISOString(),
      duration_seconds: durationSeconds,
      file_size_bytes: req.body.length,
    });

    res.status(201).json({
      recording_id: rec.id,
      device_id: rec.device_id,
      started_at: rec.started_at,
      duration_seconds: rec.duration_seconds,
      file_size_bytes: rec.file_size_bytes,
    });
  }
);

router.get('/recordings', (req, res) => {
  const list = recordings.list(req.query.device_id);
  res.json(list.map((r) => ({
    id: r.id,
    device_id: r.device_id,
    device_name: r.device_name,
    started_at: r.started_at,
    ended_at: r.ended_at,
    duration_seconds: r.duration_seconds,
    file_size_bytes: r.file_size_bytes,
  })));
});

router.get('/recordings/:id/file', (req, res) => {
  const rec = recordings.get(req.params.id);
  if (!rec || !fs.existsSync(rec.file_path)) {
    return res.status(404).json({ error: 'Gravacao nao encontrada' });
  }
  res.sendFile(rec.file_path);
});

router.delete('/recordings/:id', (req, res) => {
  const rec = recordings.get(req.params.id);
  if (!rec) return res.status(404).json({ error: 'Gravacao nao encontrada' });
  if (fs.existsSync(rec.file_path)) fs.unlinkSync(rec.file_path);
  recordings.remove(rec.id);
  res.status(204).end();
});

module.exports = router;
