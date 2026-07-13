# VMS Simples — Protótipo

## Visão geral

Protótipo de um Video Management System (VMS) simples, rodando como aplicação web acessível pela rede local. Permite conectar a uma câmera IP já existente na rede, visualizar o vídeo ao vivo, gravar trechos de vídeo no armazenamento do próprio dispositivo (servidor local) e gerenciar os dispositivos (câmeras) cadastrados.

## Funcionalidades (escopo do protótipo)

- Cadastro e gerenciamento de câmeras (adicionar, editar, remover, testar conexão)
- Visualização ao vivo do stream RTSP da câmera no navegador
- Captura de print (snapshot) do vídeo ao vivo, salvo como imagem
- Gravação de vídeo (iniciar/parar manualmente), salva como arquivo de vídeo local
- Listagem e reprodução de gravações e snapshots já salvos

## Fora de escopo (por enquanto)

- Autenticação/multiusuário
- Múltiplas câmeras simultâneas (a arquitetura permite, mas o protótipo valida com 1)
- Gravação contínua 24/7 com política de retenção automática
- Detecção de movimento / analytics
- Acesso remoto fora da rede local (VPN/cloud relay)
- Suporte a ONVIF / descoberta automática de câmeras

## Stack tecnológico

- **Backend**: Node.js + Express
- **Motor de mídia**: FFmpeg (processo filho, responsável por ler o RTSP e gerar stream ao vivo, snapshot e gravação)
- **Banco de dados**: SQLite via better-sqlite3 (schema criado automaticamente na primeira execução) — metadados de dispositivos, gravações e snapshots
- **Armazenamento de arquivos**: sistema de arquivos local do servidor (pasta `storage/`)
- **Frontend**: aplicação web simples (HTML/CSS/JS ou React), consumindo a API REST do backend

## Pré-requisitos

- Node.js instalado
- FFmpeg instalado e acessível no PATH do sistema
- Câmera IP na mesma rede local, com URL RTSP conhecida (ex: `rtsp://usuario:senha@192.168.0.50:554/stream1`)

## Como rodar

1. Instalar dependências: `npm install`
2. Iniciar o servidor: `npm run dev`
3. Acessar `http://localhost:3000` no navegador (ou `http://IP_DO_SERVIDOR:3000` a partir de outro dispositivo na rede)
4. Cadastrar a câmera na aba Dispositivos, informando IP, porta e caminho RTSP

Não há etapa de migração: o banco SQLite (`vms.db`) e as tabelas são criados automaticamente na primeira execução.

### Testar sem câmera real

Cadastre um dispositivo com o caminho RTSP `test://demo` (IP e porta podem ser quaisquer valores). O sistema usa uma fonte de vídeo sintética do FFmpeg, permitindo validar stream ao vivo, snapshot e gravação sem nenhuma câmera na rede.

### Variáveis de ambiente (opcionais)

- `PORT` — porta do servidor (padrão 3000)
- `STORAGE_PATH` — diretório de armazenamento de mídias (padrão `./storage`)
- `DB_PATH` — caminho do arquivo SQLite (padrão `./vms.db`)

## Estrutura de pastas (sugestão)

```
vms-prototype/
├── src/
│   ├── routes/          # rotas da API (devices, media)
│   ├── services/        # camera (RTSP/ffprobe), streaming, snapshot, recording
│   ├── db/              # camada de dados SQLite (better-sqlite3)
│   └── server.js
├── public/
│   └── index.html       # interface web (SPA em arquivo único)
└── storage/
    ├── recordings/      # vídeos MP4, organizados por câmera/data
    └── snapshots/       # imagens JPEG, organizadas por câmera
```

## Documentos relacionados

- `ARCHITECTURE.md` — arquitetura técnica e decisões de design
- `API_SPEC.md` — especificação dos endpoints da API
