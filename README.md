# VMS Simples — Protótipo (100% HTTP, sem FFmpeg)

## Visão geral

Protótipo de um Video Management System (VMS) simples, rodando como aplicação web acessível pela rede local. Conecta a câmeras IP usando apenas os endpoints HTTP nativos da câmera (snapshot e MJPEG) — sem FFmpeg nem qualquer binário externo. Permite visualizar o vídeo ao vivo, capturar prints, gravar vídeos e gerenciar os dispositivos cadastrados.

## Funcionalidades

- Cadastro e gerenciamento de câmeras (adicionar, editar, remover, testar conexão)
- Visualização ao vivo no navegador (proxy do MJPEG da câmera ou, na ausência dele, polling de snapshots a ~2 fps)
- Captura de print (snapshot), salvo como imagem no servidor
- Gravação de vídeo no navegador (canvas + MediaRecorder), salva como WebM no servidor; se o envio falhar, o arquivo é baixado direto no dispositivo
- Galeria de snapshots e lista de gravações com player e download

## Como funciona sem FFmpeg

Câmeras IP, além do RTSP, expõem endpoints HTTP próprios. O protótipo usa dois deles:

- **Snapshot**: retorna um JPEG por requisição (ex: `/snapshot.jpg`, `/ISAPI/Streaming/channels/101/picture` em Hikvision, `/cgi-bin/snapshot.cgi` em Dahua/Intelbras)
- **MJPEG** (opcional): stream contínuo de JPEGs que o navegador exibe nativamente numa tag `<img>`

O backend só faz proxy e CRUD; a gravação acontece no navegador via `MediaRecorder`. Autenticação HTTP Basic e Digest (a mais comum em câmeras) é suportada.

## Limitações desta abordagem

- Depende de a câmera expor snapshot/MJPEG via HTTP (a maioria expõe; a URL varia por fabricante)
- Qualidade e fps do MJPEG são inferiores ao stream H.264 via RTSP
- A gravação só acontece com a aba do navegador aberta (não há gravação server-side)
- Sem MJPEG, o ao vivo por polling fica em ~2 fps

## Fora de escopo

- Autenticação/multiusuário na aplicação
- Gravação contínua 24/7 e política de retenção
- Detecção de movimento / analytics
- Acesso remoto fora da rede local
- ONVIF / descoberta automática

## Stack

- **Backend**: Node.js + Express (apenas CRUD e proxy HTTP)
- **Banco de dados**: SQLite via better-sqlite3 (schema criado automaticamente na primeira execução)
- **Armazenamento**: sistema de arquivos local (`storage/`)
- **Frontend**: SPA em arquivo único (HTML/CSS/JS), gravação via canvas + MediaRecorder

## Pré-requisitos

- Node.js (18+)
- Câmera IP na mesma rede com endpoint HTTP de snapshot (e, idealmente, MJPEG)

## Como rodar

1. `npm install`
2. `npm run dev`
3. Acessar `http://localhost:3000` (ou `http://IP_DO_SERVIDOR:3000` de outro dispositivo na rede)
4. Cadastrar a câmera na aba Dispositivos: IP, porta HTTP, caminho do snapshot e, se houver, caminho do MJPEG

Não há etapa de migração: o banco (`vms.db`) e as tabelas são criados na primeira execução.

### Testar sem câmera real

Cadastre um dispositivo com caminho de snapshot `test://demo` (IP e porta podem ser quaisquer valores). O servidor gera uma fonte de vídeo sintética (PNG animado, sem dependências), exercitando os mesmos caminhos de código de ao vivo, print e gravação.

### Variáveis de ambiente (opcionais)

- `PORT` — porta do servidor (padrão 3000)
- `STORAGE_PATH` — diretório de mídias (padrão `./storage`)
- `DB_PATH` — caminho do SQLite (padrão `./vms.db`)

## Estrutura

```
vms-prototype/
├── src/
│   ├── routes/          # rotas da API (devices, media)
│   ├── services/        # camera (HTTP + auth), streaming, snapshot, testsource
│   ├── db/              # camada de dados SQLite (better-sqlite3)
│   └── server.js
├── public/
│   └── index.html       # interface web (SPA em arquivo único)
└── storage/
    ├── recordings/      # vídeos WebM, organizados por câmera/data
    └── snapshots/       # imagens, organizadas por câmera
```

## Documentos relacionados

- `ARCHITECTURE.md` — arquitetura técnica e decisões de design
- `API_SPEC.md` — especificação dos endpoints da API
