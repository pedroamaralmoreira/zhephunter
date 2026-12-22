# ZHEP Hunter (`zhep-radar`) + ZHEP Office

Departamento comercial da agência **ZHEP DEV** (Node.js puro ESM, zero dependências externas), preparado para operar com **Paperclip**, **Codex CLI**, fluxo híbrido **Antigravity (`tasks/`)** e visualização desacoplada em **Pixel Art (`/office`)**.

## O que já está funcionando

- **Painel comercial (`/`):** campanhas, fila de leads, dossiê com evidências, associação automática de cases do portfólio, edição segura de mensagem e aprovação humana pelo Pedro.
- **Trava de idempotência de alertas:** alertas de WhatsApp disparam **apenas** na transição de status para `Aprovado` quando `alerta_enviado_em` ainda está vazio, com fila de escrita contra concorrência.
- **Filtro técnico determinístico pré-IA (`lib/site-audit.mjs`):** verifica HTTP/HTTPS, tempo de resposta, adaptação mobile (`viewport`/CSS) e CTA de WhatsApp/formulário antes de gastar tokens de IA.
- **Cases do portfólio ZHEP (`lib/portfolio.mjs`):** associação automática de `Amaral Auto & Náutica`, `BIOVIA`, `Tamarrado Shop`, `PIBIC Check` e `CEAG`.
- **Fluxo Workana / Upwork (human-in-the-loop):** recebe título, texto e link da vaga, qualifica aderência, associa case e gera rascunho de proposta para revisão/envio manual (sem scraping nem envio automático).
- **Captação autorizada (`lib/capture.mjs`):** integração com Google Places API oficial (`GOOGLE_MAPS_API_KEY`) com auditoria técnica automática e deduplicação.
- **ZHEP Office Pixel Art (`/office`):** interface visual desacoplada e somente leitura consumindo `GET /api/office/state` (`idle`, `working`, `reviewing`, `waiting_approval`, `error`) dos 5 agentes (`Atlas`, `Hunter`, `Dev`, `Sentinel`, `Scribe`).

## Execução

```bash
npm start
```

- Painel comercial: `http://localhost:5050`
- Escritório Pixel Art (somente leitura): `http://localhost:5050/office`
- Testes automatizados: `npm test`

## Principais rotas da API

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/health` | Status do serviço e integrações ativas |
| `GET` | `/api/campaigns` / `POST /api/campaigns` | Lista e cria campanhas |
| `GET` | `/api/leads` / `GET /api/leads/:id` | Lista leads ou obtém um lead |
| `POST` | `/api/leads` | Cria novo lead com pontuação e case automáticos |
| `POST` | `/api/leads/intake` | Entrada inteligente: empresa local (com auditoria técnica) ou vaga Workana/Upwork (human-in-the-loop) |
| `PATCH` | `/api/leads/:id` | Atualiza lead com trava de idempotência `alerta_enviado_em` |
| `POST` | `/api/leads/:id/analyze` | Recalcula auditoria técnica, case e pontuação |
| `POST` | `/api/audit` | Executa auditoria técnica determinística em uma URL |
| `POST` | `/api/capture/google-places` | Capta empresas via Google Places API oficial |
| `GET` | `/api/portfolio` | Lista os 5 cases oficiais da ZHEP DEV |
| `GET` | `/api/office/state` | Estado consolidado dos 5 agentes (Paperclip + `tasks/` + ZHEP Hunter) |

## Automação no Windows (sem gastar disco `C:`)

- `scripts/setup-zhep-windows.ps1`: configura `PAPERCLIP_HOME`, `CODEX_HOME`, `npm`/`pnpm` em `E:\dev\zhep\.tools` e instala `@openai/codex` e `paperclipai`.
- `scripts/start-zhep.ps1`: cria `.env` se ausente e inicia o `zhephunter` (e Paperclip, se instalado).
