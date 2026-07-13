const express = require('express');
const fs = require('fs');
const { devices, recordings, snapshots } = require('../db/client');
const streaming = require('../services/streaming');
const snapshotService = require('../services/snapshot');
const recordingService = require('../services/recording');

const router = express.Router();

function loadDevice(req, res) {
  const device = devices.get(req.params.id);
  if (!device) {
    res.status(404).json({ error: 'Dispositivo nao encontrado' });
    return null;
  }
  return device;
}

// ---- Live stream (MJPEG) ----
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
    res.status(500).json({ error: err.message });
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

// ---- Recording ----
router.post('/devices/:id/recording/start', (req, res) => {
  const device = loadDevice(req, res);
  if (!device) return;
  try {
    const rec = recordingService.start(device);
    res.status(201).json({
      recording_id: rec.id,
      device_id: rec.device_id,
      started_at: rec.started_at,
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.post('/devices/:id/recording/stop', async (req, res) => {
  try {
    const rec = await recordingService.stop(req.params.id);
    res.json({
      recording_id: rec.id,
      ended_at: rec.ended_at,
      duration_seconds: rec.duration_seconds,
      file_size_bytes: rec.file_size_bytes,
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/devices/:id/recording/status', (req, res) => {
  res.json(recordingService.status(req.params.id));
});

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
  if (recordingService.isRecording(rec.device_id)) {
    return res.status(409).json({ error: 'Pare a gravacao antes de excluir' });
  }
  if (fs.existsSync(rec.file_path)) fs.unlinkSync(rec.file_path);
  recordings.remove(rec.id);
  res.status(204).end();
});

module.exports = router;
