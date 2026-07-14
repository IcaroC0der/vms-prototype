# API Spec — VMS Simples (HTTP)

Base URL: `http://localhost:3000/api`

## Devices

### GET /devices
Lista os dispositivos cadastrados. O campo `password` nunca é retornado.

```json
[
  {
    "id": "uuid",
    "name": "Câmera Entrada",
    "ip_address": "192.168.0.50",
    "port": 80,
    "snapshot_path": "/snapshot.jpg",
    "mjpeg_path": "/mjpeg",
    "username": "admin",
    "last_status": "online",
    "last_checked_at": "2026-07-13T10:00:00Z",
    "created_at": "2026-07-13 09:00:00"
  }
]
```

### POST /devices
Cadastra um dispositivo. `mjpeg_path`, `username` e `password` são opcionais.

Body:
```json
{
  "name": "Câmera Entrada",
  "ip_address": "192.168.0.50",
  "port": 80,
  "snapshot_path": "/snapshot.jpg",
  "mjpeg_path": "/mjpeg",
  "username": "admin",
  "password": "senha123"
}
```
Resposta 201: objeto do dispositivo criado.

### GET /devices/:id — detalhes
### PUT /devices/:id — atualiza (senha vazia mantém a atual)
### DELETE /devices/:id — remove (gravações e snapshots do dispositivo são removidos do banco em cascata)

### POST /devices/:id/test-connection
Faz um GET no endpoint de snapshot da câmera e valida que a resposta é uma imagem.

```json
{ "status": "online", "content_type": "image/jpeg", "checked_at": "..." }
{ "status": "offline", "error": "HTTP 401 Unauthorized", "checked_at": "..." }
```

## Ao vivo

### GET /devices/:id/stream
Stream `multipart/x-mixed-replace` para uso direto como `src` de `<img>`.
- Com `mjpeg_path`: proxy do MJPEG nativo da câmera.
- Sem `mjpeg_path`: multipart sintetizado por polling de snapshots (~2 fps).

## Snapshot

### POST /devices/:id/snapshot
Captura o frame atual e salva no servidor.

Resposta 201:
```json
{ "id": "uuid", "device_id": "uuid", "captured_at": "...", "file_size_bytes": 46110 }
```

### GET /snapshots — lista (filtro opcional `?device_id=`)
### GET /snapshots/:id/file — arquivo de imagem
### DELETE /snapshots/:id — exclui arquivo e registro

## Recording

A gravação é feita no navegador (MediaRecorder) e enviada pronta ao servidor.

### POST /devices/:id/recordings?duration_seconds=N
Corpo: bytes do vídeo (`Content-Type: video/webm`, limite 500 MB).

Resposta 201:
```json
{
  "recording_id": "uuid",
  "device_id": "uuid",
  "started_at": "...",
  "duration_seconds": 12,
  "file_size_bytes": 100000
}
```

### GET /recordings — lista (filtro opcional `?device_id=`)
### GET /recordings/:id/file — arquivo de vídeo (reprodução/download)
### DELETE /recordings/:id — exclui arquivo e registro

## Erros

```json
{ "error": "mensagem descritiva" }
```
Códigos: 400 (dados inválidos), 404 (não encontrado), 502 (câmera inacessível), 500 (erro interno).
