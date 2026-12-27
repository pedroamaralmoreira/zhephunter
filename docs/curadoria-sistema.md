# Varredura Completa & Curadoria do Sistema — ZHEP Studio (v0.8.0)

> Documento vivo gerado pela auditoria completa dos agentes (Arquitetura + Comercial) para orientar os turnos autônomos de **Atlas**, **Hunter**, **Dev**, **Sentinel** e **Scribe**.

## 1. O que já foi resolvido e blindado na v0.8.0
- **Segurança & Integridade de Dados (P0):**
  - Servidor restrito a `127.0.0.1` (sem exposição acidental na rede local) + limite de corpo JSON (`1 MB`).
  - Gravação **atômica** do banco (`zhep-radar.json.tmp` → `rename`) e recuperação segura somente em `ENOENT` (impossibilita zerar leads reais durante polling).
  - Sanitização contra XSS em `/office` e proteção `https?://` em links externos do painel principal.
  - Lock de banco (`withDbLock`) liberado durante auditorias HTTP externas para não travar a interface durante captações.
- **Portfólio Limpo (Sem Cases Forçados):**
  - Removidas as abas/badges forçadas de cases individuais; todas as abordagens agora apresentam **ZHEP DEV** + link oficial do portfólio (`https://zhep-dev.vercel.app`).
- **Captação 100% Gratuita (Brasil + Internacional) — Apenas Potenciais Clientes:**
  - Filtro em **4 camadas**: (0) tags OSM de marcas/órgãos públicos, (1) blocklist de redes/franquias/bancos/concessionárias BR e globais, (2) links apenas de rede social classificados como *sem site próprio* + guarda anti-WAF/Cloudflare + detector de domínio estacionado, (3) descarte automático de sites modernos já otimizados.
  - Suporte completo a clientes **Internacionais** (EUA, UK, Canadá, Europa) com abordagens em **Inglês** natural e propostas **Upwork** em inglês.
  - Extração automática de WhatsApp (`wa.me` / `tel:`) e e-mail (`mailto:`) da página pública do lead + link **Ver no Google Maps ↗** gratuito em 1 clique.
  - Correção do botão **Abrir no WhatsApp ↗**: suporte a números internacionais (`+1`, `+44`, etc.) sem injetar `55`, e campo rápido de telefone direto no dossiê quando o lead ainda não tem número salvo.
- **Modo Noturno Autônomo ("Trabalhem enquanto eu durmo"):**
  - Fluxo completo **Hunter (BR + Intl) → Curadoria Codex → Atlas (Briefing) → Sentinel (QA) → Scribe (Relatório + 1 alerta matinal)** mantendo 100% **human-in-the-loop** (zero disparo automático sem aprovação do Pedro).

## 2. Backlog Priorizado para os Próximos Turnos da Equipe (P1 / P2)
1. **Funil de CRM Completo (P1 — Dev + Hunter):** expandir status além de `Novo / Aprovado` para `Contatado`, `Follow-up`, `Em Negociação`, `Fechado` e `Descartado (Blacklist)` para evitar recaptar empresas já descartadas.
2. **Fontes Gratuitas de Vagas Internacionais (P1 — Hunter + Dev):** adicionar leitor automático de feeds públicos gratuitos (RemoteOK, Hacker News "Who is hiring", RSS customizado) em modo human-in-the-loop para complementar Workana/Upwork.
3. **Persistência de Logs e Entregas no Disco (P1 — Dev):** salvar histórico das últimas entregas da equipe em `data/agent-history.json` para sobreviver a reinicializações.
4. **Botão "Enviar E-mail" & Mini-Diagnóstico Compartilhável (P2 — Scribe + Dev):** gerar resumo curto em 1 clique para enviar quando um cliente internacional (EUA/UK/EU) pedir mais detalhes por e-mail.
5. **Backup Diário Automático (P2 — Sentinel + Dev):** manter cópia rotativa de `data/zhep-radar.json` em `data/backups/`.
