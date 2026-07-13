# Arquitetura — VMS Simples

## Objetivo

Descrever a arquitetura técnica do protótipo, os componentes envolvidos e as razões por trás das principais decisões de design.

## Desafio central: RTSP não funciona direto no navegador

Câmeras IP expõem o vídeo via protocolo RTSP. Nenhum navegador reproduz RTSP nativamente. Por isso, o backend precisa atuar como uma ponte: ele se conecta à câmera via RTSP usando FFmpeg e reconverte o stream para um formato que o navegador entenda.

Para o protótipo, a escolha foi **MJPEG sobre HTTP** para a visualização ao vivo, pelas seguintes razões:

- Simplicidade de implementação (não exige player especial no frontend, apenas uma tag `<img>` apontando para o endpoint de stream)
- Sem necessidade de segmentação de arquivos (como HLS) nem sinalização complexa (como WebRTC)
- Latência baixa o suficiente para um protótipo de validação

Trade-off aceito: MJPEG consome mais banda que HLS/WebRTC e não é o padrão usado por VMS comerciais em produção. Se o protótipo evoluir para produto, HLS (para múltiplos espectadores simultâneos) ou WebRTC (para latência mínima) são os caminhos naturais de evolução.

## Componentes

### 1. Frontend (Web)

Aplicação web simples com quatro áreas:

- Visualização ao vivo (exibe o stream MJPEG da câmera selecionada, com botões de "capturar print" e "iniciar/parar gravação")
- Gerenciamento de dispositivos (CRUD de câmeras, teste de conexão)
- Galeria de snapshots
- Lista de gravações (com player para reprodução)

### 2. Backend (Node.js + Express)

**Camera Manager**
Orquestra os processos FFmpeg por câmera: inicia, monitora e encerra processos conforme a demanda (ex: encerra o processo de stream ao vivo quando não há mais nenhum cliente assistindo).

**Streaming Service**
Expõe o endpoint de stream MJPEG. Ao receber uma requisição, verifica se já existe um processo FFmpeg ativo para aquela câmera; se não existir, inicia um novo lendo o RTSP e reescrevendo como multipart JPEG na resposta HTTP.

**Snapshot Service**
Sob demanda, executa o FFmpeg em modo de captura de frame único (`-vframes 1`) a partir do RTSP da câmera, salva o arquivo JPEG em disco e registra o metadado no banco.

**Recording Service**
Ao receber "iniciar gravação", sobe um processo FFmpeg separado que lê o RTSP e grava continuamente em um arquivo MP4 no disco. Ao receber "parar gravação", encerra o processo e finaliza o arquivo. Para gravações longas, o serviço segmenta automaticamente em arquivos de N minutos, para evitar arquivos corrompidos em caso de falha.

**Device Repository**
CRUD dos dispositivos (câmeras) cadastrados: nome, IP, porta, caminho RTSP, usuário/senha, status da última conexão testada.

### 3. Armazenamento

- **Banco de dados (SQLite via better-sqlite3)**: metadados de dispositivos, gravações e snapshots (não armazena o vídeo/imagem em si, apenas caminho e informações)
- **Sistema de arquivos local**: os arquivos ficam salvos em `storage/recordings/{device_id}/{data}/` e `storage/snapshots/{device_id}/`

### 4. FFmpeg

É o motor de mídia central do sistema, chamado como processo filho (`child_process.spawn`) para três finalidades distintas: restream para MJPEG, captura de snapshot e gravação em MP4.

## Diagrama de fluxo

```mermaid
graph TD
    Cam[Camera IP - RTSP] -->|RTSP| FFmpeg1[FFmpeg - Live Stream]
    Cam -->|RTSP| FFmpeg2[FFmpeg - Snapshot]
    Cam -->|RTSP| FFmpeg3[FFmpeg - Recording]

    FFmpeg1 -->|MJPEG HTTP| Frontend[Frontend Web]
    FFmpeg2 -->|JPEG file| Storage[(Storage local)]
    FFmpeg3 -->|MP4 file| Storage

    Frontend -->|REST API| Backend[Backend Express]
    Backend --> CameraManager[Camera Manager]
    CameraManager --> FFmpeg1
    CameraManager --> FFmpeg2
    CameraManager --> FFmpeg3
    Backend --> DB[(SQLite - metadados)]
    Backend --> Storage
```

## Fonte de teste sintética

Para desenvolvimento sem câmera física, um dispositivo cadastrado com caminho RTSP `test://demo` faz o FFmpeg usar a fonte sintética `testsrc` (lavfi) em tempo real, exercitando exatamente os mesmos caminhos de código de stream, snapshot e gravação.

## Modelo de dados (visão geral)

**Device**
`id, name, ip_address, port, rtsp_path, username, password, created_at, last_status, last_checked_at`

**Recording**
`id, device_id, file_path, started_at, ended_at, duration_seconds, file_size_bytes`

**Snapshot**
`id, device_id, file_path, captured_at, file_size_bytes`

## Limitações conhecidas do protótipo

- Sem autenticação de usuários na aplicação web
- Assume rede local confiável (sem criptografia adicional além da já existente na câmera, se houver)
- Um processo FFmpeg por câmera por finalidade ativa; não otimizado para muitas câmeras simultâneas
- Credenciais da câmera armazenadas em texto plano no banco (aceitável para protótipo local; deve ser criptografado antes de qualquer uso em produção)

## Evolução futura (fora do protótipo atual)

- Suporte a ONVIF para descoberta e controle de câmeras (PTZ, etc)
- HLS ou WebRTC para melhor escalabilidade de visualização
- Gravação contínua com política de retenção
- Multi-usuário
- Detecção de movimento
