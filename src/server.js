const express = require('express');
const path = require('path');
const devicesRouter = require('./routes/devices');
const mediaRouter = require('./routes/media');
const streaming = require('./services/streaming');
const recording = require('./services/recording');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

app.use('/api/devices', devicesRouter);
app.use('/api', mediaRouter);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`VMS rodando em http://localhost:${PORT}`);
});

function shutdown() {
  console.log('Encerrando processos FFmpeg...');
  streaming.shutdownAll();
  recording.shutdownAll();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
