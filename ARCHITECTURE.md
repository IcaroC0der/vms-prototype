# Arquitetura — VMS Simples (HTTP)

## Objetivo

Descrever a arquitetura técnica do protótipo e as razões por trás das principais decisões de design.

## Decisão central: HTTP em vez de RTSP + FFmpeg

Navegadores não reproduzem RTSP. A versão anterior deste protótipo resolvia isso com FFmpeg no servidor. Esta versão elimina o FFmpeg usando os endpoints HTTP nativos da câmera:

- **Snapshot HTTP**: um JPEG por requisição — cobre o print e serve de fallback para o ao vivo
- **MJPEG HTTP**: stream contínuo que o navegador exibe nativamente em `<img>` — cobre o ao vivo
- **MediaRecorder no navegador**: cobre a gravação, capturando os frames exibidos num canvas e encodando em WebM

Trade-offs aceitos: qualidade/fps inferiores ao H.264 via RTSP; gravação exige aba aberta; depende de a câmera expor os endpoints HTTP. Ganho: zero dependências externas — o servidor é Node puro fazendo CRUD e proxy.

## Componentes

### 1. Frontend (Web)

SPA em arquivo único com quatro áreas: Ao vivo, Dispositivos, Gravações e Snapshots.

A gravação funciona assim: os frames do `<img>` de ao vivo são copiados para um `<canvas>` a ~10 fps; `canvas.captureStream()` alimenta um `MediaRecorder` (WebM/VP9 ou VP8); ao parar, o blob é enviado ao servidor via POST. Se o upload falhar, o arquivo é baixado diretamente no dispositivo do usuário.

### 2. Backend (Node.js + Express)

**Camera Client (`services/camera.js`)**
Cliente HTTP para as câmeras, com autenticação Basic e Digest MD5 (o esquema mais comum em câmeras IP: em caso de 401, responde ao desafio `WWW-Authenticate` e repete a requisição). Expõe `testConnection` (valida que o endpoint responde com uma imagem) e `fetchSnapshot`.

**Streaming (`services/streaming.js`)**
Endpoint único de ao vivo para o frontend, com duas estratégias:
- Câmera com `mjpeg_path`: proxy transparente do stream MJPEG da câmera (pipe de bytes, zero processamento)
- Sem `mjpeg_path` (ou fonte de teste): sintetiza um multipart MJPEG buscando snapshots em loop (~2 fps)

O frontend não sabe qual estratégia está em uso — sempre aponta o `<img>` para o mesmo endpoint.

**Snapshot (`services/snapshot.js`)**
Busca o frame via HTTP, salva no disco e registra o metadado no banco.

**Test Source (`services/testsource.js`)**
Fonte sintética para desenvolvimento sem câmera: gera PNGs válidos em Node puro (zlib + CRC32 manuais, sem dependências), com padrão animado. Um dispositivo com snapshot `test://demo` usa essa fonte nos mesmos caminhos de código dos dispositivos reais.

**Recordings (rota de upload)**
Recebe o WebM gravado no navegador (`express.raw`, limite 500 MB), salva em `storage/recordings/{device}/{data}/` e registra metadados (duração informada pelo cliente, tamanho, período).

### 3. Armazenamento

- **SQLite (better-sqlite3)**: metadados de dispositivos, gravações e snapshots
- **Sistema de arquivos**: mídias em `storage/recordings/` e `storage/snapshots/`

## Diagrama de fluxo

```mermaid
graph TD
    Cam[Camera IP] -->|HTTP snapshot| Backend[Backend Express]
    Cam -->|HTTP MJPEG| Backend
    Backend -->|proxy MJPEG ou polling multipart| Img[Frontend: img ao vivo]
    Img -->|drawImage ~10fps| Canvas[canvas + MediaRecorder]
    Canvas -->|WebM via POST| Backend
    Backend --> DB[(SQLite - metadados)]
    Backend --> Storage[(storage/ - midias)]
    Frontend[Frontend Web] -->|REST API| Backend
```

## Modelo de dados

**Device**
`id, name, ip_address, port, snapshot_path, mjpeg_path, username, password, last_status, last_checked_at, created_at`

**Recording**
`id, device_id, file_path, started_at, ended_at, duration_seconds, file_size_bytes`

**Snapshot**
`id, device_id, file_path, captured_at, file_size_bytes`

## Limitações conhecidas

- Sem autenticação de usuários na aplicação web
- Credenciais da câmera em texto plano no banco (aceitável para protótipo local; criptografar antes de produção)
- Gravação client-side: fecha a aba, para a gravação
- MJPEG/polling consome mais banda por qualidade do que H.264

## Evolução futura

- Voltar a gravação para o servidor (FFmpeg ou MediaMTX/go2rtc) quando gravação contínua for requisito
- ONVIF para descoberta automática e PTZ
- HLS/WebRTC para melhor qualidade e escala de visualização
- Multi-usuário e retenção automática
