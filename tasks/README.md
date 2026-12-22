# Fila Híbrida de Tarefas (`tasks/`) — Paperclip + Codex + Antigravity

Esta pasta integra tarefas entre o **Paperclip** (orquestrador), **Codex CLI** (execução automatizada) e **Antigravity** (execução assistida sem CLI headless local).

## Convenção de arquivos

Cada tarefa fica em `tasks/<id>.json` (e opcionalmente um briefing longo em `tasks/<id>.md`):

```json
{
  "id": "zhep-002",
  "title": "Conectar Google Places API no ZHEP Hunter",
  "owner": "hunter",
  "engine": "antigravity",
  "status": "idle",
  "requiresApproval": false,
  "summary": "Adicionar chave no .env e rodar primeira campanha real em Itajaí.",
  "updatedAt": "2026-12-22T18:00:00.000Z"
}
```

### Status aceitos (compatíveis com ZHEP Office / Agent Pixels)
- `idle`: aguardando fila
- `working`: agente executando tarefa
- `reviewing`: em revisão pelo Sentinel ou revisão técnica
- `waiting_approval`: aguardando aprovação do Pedro (preços, contratos, envios ou orçamento)
- `error`: bloqueio ou falha exigindo atenção
- `done`: concluída (não ocupa mais o agente)
