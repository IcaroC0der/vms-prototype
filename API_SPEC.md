# API Spec — VMS Simples

Base URL: `http://localhost:3000/api`

## Devices

### GET /devices
Lista todos os dispositivos cadastrados.

Resposta 200:
```json
[
  {
    "id": "uuid",
    "name": "Câmera Entrada",
    "ip_address": "192.168.0.50",
    "port": 554,
    "rtsp_path": "/stream1",
    "last_status": "online",
    "last_checked_at": "2026-07-13T10:00:00Z"
  }
]
```

### POST /devices
Cadastra um novo dispositivo.

Body:
```json
{
  "name": "Câmera Entrada",
  "ip_address": "192.168.0.50",
  "port": 554,
  "rtsp_path": "/stream1",
  "username": "admin",
  "password": "senha123"
}
```

Resposta 201: objeto do dispositivo criado.

### GET /devices/:id
Detalhes de um dispositivo.

### PUT /devices/:id
Atualiza dados de um dispositivo.

### DELETE /devices/:id
Remove um dispositivo (não remove gravações/snapshots já salvos).

### POST /devices/:id/test-connection
Tenta conectar via RTSP e retorna o status.

Resposta 200 (sucesso):
```json
{ "status": "online", "checked_at": "2026-07-13T10:00:00Z" }
```

Resposta 200 (falha):
```json
{ "status": "offline", "error": "Connection timeout", "checked_at": "2026-07-13T10:00:00Z" }
```

## Streaming

### GET /devices/:id/stream
Retorna o vídeo ao vivo em formato MJPEG (`multipart/x-mixed-replace; boundary=frame`). Usado diretamente como `src` de uma tag `<img>` no frontend. O backend inicia o processo FFmpeg sob demanda e o encerra quando não há mais clientes conectados a esse stream.

## Snapshot

### POST /devices/:id/snapshot
Captura o frame atual da câmera e salva como imagem.

Resposta 201:
```json
{
  "id": "uuid",
  "device_id": "uuid",
  "file_path": "/storage/snapshots/.../captura.jpg",
  "captured_at": "2026-07-13T10:00:00Z"
}
```

### GET /snapshots
Lista snapshots salvos. Aceita filtro opcional `?device_id=`.

### GET /snapshots/:id/file
Retorna o arquivo de imagem (para exibição/download).

## Recording

### POST /devices/:id/recording/start
Inicia a gravação da câmera.

Resposta 201:
```json
{ "recording_id": "uuid", "device_id": "uuid", "started_at": "2026-07-13T10:00:00Z" }
```

### POST /devices/:id/recording/stop
Para a gravação em andamento para aquele dispositivo.

Resposta 200:
```json
{ "recording_id": "uuid", "ended_at": "2026-07-13T10:05:40Z", "duration_seconds": 340 }
```

### GET /devices/:id/recording/status
Verifica se há gravação ativa para o dispositivo.

Resposta 200:
```json
{ "is_recording": true, "recording_id": "uuid", "started_at": "2026-07-13T10:00:00Z" }
```

### GET /recordings
Lista gravações salvas. Aceita filtro opcional `?device_id=`.

### GET /recordings/:id/file
Retorna/faz stream do arquivo de vídeo gravado (para reprodução ou download).

## Erros

Todos os endpoints seguem o padrão:
```json
{ "error": "mensagem descritiva" }
```
Com os códigos HTTP apropriados (400, 404, 409, 500).
