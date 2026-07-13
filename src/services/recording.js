const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { recordings } = require('../db/client');
const { inputArgs, buildRtspUrl } = require('./camera');

const STORAGE_PATH = process.env.STORAGE_PATH || path.join(__dirname, '../../storage');

const active = new Map(); // deviceId -> { proc, recordingId, startedAt, filePath }

function isRecording(deviceId) {
  return active.has(deviceId);
}

function status(deviceId) {
  const entry = active.get(deviceId);
  if (!entry) return { is_recording: false };
  return {
    is_recording: true,
    recording_id: entry.recordingId,
    started_at: entry.startedAt.toISOString(),
  };
}

/**
 * Inicia a gravacao da camera em MP4.
 * Fontes RTSP com H.264/H.265 sao copiadas sem re-encode (-c copy).
 * Fontes sinteticas (test://) sao encodadas em H.264.
 */
function start(device) {
  if (active.has(device.id)) {
    const err = new Error('Ja existe uma gravacao em andamento para este dispositivo');
    err.status = 409;
    throw err;
  }

  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(STORAGE_PATH, 'recordings', device.id, day);
  fs.mkdirSync(dir, { recursive: true });

  const startedAt = new Date();
  const filename = `${startedAt.toISOString().replace(/[:.]/g, '-')}.mp4`;
  const filePath = path.join(dir, filename);

  const isTest = buildRtspUrl(device).startsWith('test://');
  const codecArgs = isTest
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p']
    : ['-c', 'copy'];

  const args = [
    ...inputArgs(device),
    ...codecArgs,
    '-an',
    '-movflags', '+faststart+frag_keyframe+empty_moov',
    '-y', filePath,
  ];

  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });

  const recording = recordings.create({
    device_id: device.id,
    file_path: filePath,
    started_at: startedAt.toISOString(),
  });

  const entry = { proc, recordingId: recording.id, startedAt, filePath };
  active.set(device.id, entry);

  proc.on('close', () => {
    // finaliza o registro quando o processo termina (por stop() ou por falha)
    if (active.get(device.id) === entry) active.delete(device.id);
    const endedAt = new Date();
    const durationSeconds = Math.round((endedAt - entry.startedAt) / 1000);
    const fileSizeBytes = fs.existsSync(entry.filePath) ? fs.statSync(entry.filePath).size : 0;
    try {
      recordings.finish(entry.recordingId, {
        ended_at: endedAt.toISOString(),
        duration_seconds: durationSeconds,
        file_size_bytes: fileSizeBytes,
      });
    } catch {}
  });

  return recording;
}

/**
 * Para a gravacao em andamento. Envia 'q' no stdin para o FFmpeg
 * finalizar o arquivo corretamente; forca kill apos 5s se necessario.
 */
function stop(deviceId) {
  const entry = active.get(deviceId);
  if (!entry) {
    const err = new Error('Nenhuma gravacao ativa para este dispositivo');
    err.status = 404;
    throw err;
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => entry.proc.kill('SIGKILL'), 5000);
    entry.proc.once('close', () => {
      clearTimeout(timer);
      // pequeno atraso para o handler de close finalizar o registro
      setTimeout(() => resolve(recordings.get(entry.recordingId)), 200);
    });
    try {
      entry.proc.stdin.write('q');
    } catch {
      entry.proc.kill('SIGTERM');
    }
  });
}

function shutdownAll() {
  for (const entry of active.values()) {
    try { entry.proc.stdin.write('q'); } catch { entry.proc.kill('SIGTERM'); }
  }
}

module.exports = { start, stop, status, isRecording, shutdownAll };
