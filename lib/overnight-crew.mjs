// Modo Noturno Autônomo ("Trabalhem enquanto eu durmo") da ZHEP DEV.
// Coordena os 5 agentes (Hunter -> Atlas -> Sentinel -> Scribe) em modo 100% gratuito e seguro:
// - Capta APENAS potenciais clientes reais no Brasil + Internacional (USD/EUR) via OpenStreetMap
// - Audita sites, descarta redes grandes/franquias e sites já modernos, e anexa link grátis do Google Maps
// - Refina abordagens com Codex (read-only) e gera auditoria/curadoria do sistema
// - NUNCA envia mensagens automaticamente: tudo fica aguardando aprovação do Pedro pela manhã
// - Gera docs/relatorio-noturno-YYYY-MM-DD.md e envia 1 único alerta de bom dia no celular

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { captureBestProvider } from './capture.mjs';
import { getPortfolioUrl } from './portfolio.mjs';
import {
  pushLog,
  setAgentRuntime,
  saveAgentOutput,
  runAgentTask,
  runSentinelQA
} from './agent-runner.mjs';

const DEFAULT_BR_NICHES = ['oficina mecânica', 'clínica e dentista', 'loja e comércio'];
const DEFAULT_INTL_CITIES = ['Miami, USA', 'Austin, USA', 'London, UK'];
const DEFAULT_INTL_NICHES = ['auto repair', 'dentist', 'plumber'];

const overnightState = {
  running: false,
  stopRequested: false,
  phase: 'idle',
  phaseLabel: 'Pronto para iniciar o turno da madrugada.',
  startedAt: null,
  finishedAt: null,
  config: null,
  stats: {
    brCaptured: 0,
    intlCaptured: 0,
    rejectedNonPotentials: 0,
    curatedLeads: 0,
    qaPassed: 0,
    qaFailed: 0,
    codexUsed: false
  },
  reportFile: null,
  reportMarkdown: '',
  highlights: [],
  capturedLeads: [],
  taskIds: [],
  error: null
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function getOvernightStatus() {
  return structuredClone(overnightState);
}

export function stopOvernightCrew() {
  if (!overnightState.running) {
    return { ok: true, running: false, message: 'O Modo Noturno já está parado.' };
  }
  overnightState.stopRequested = true;
  overnightState.phaseLabel = 'Encerrando turno com segurança após a etapa atual...';
  pushLog('atlas', 'warn', 'Pedro solicitou parada do Modo Noturno — finalizando etapa atual.');
  return { ok: true, running: true, stopRequested: true, message: 'Parada solicitada! O turno encerrará ao concluir a etapa atual.' };
}

function parseList(raw, fallback) {
  if (Array.isArray(raw)) {
    const clean = raw.map(v => String(v || '').trim()).filter(Boolean);
    return clean.length ? clean : fallback;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const clean = raw.split(/[,;\n]+/).map(v => v.trim()).filter(Boolean);
    return clean.length ? clean : fallback;
  }
  return fallback;
}

export async function runOvernightCrew({
  rootDir,
  withDbLock,
  readDb,
  saveDb,
  resolveCampaignId,
  notifySummary = null,
  options = {}
}) {
  if (overnightState.running) {
    return { ok: false, alreadyRunning: true, message: 'O Modo Noturno já está trabalhando agora!', status: getOvernightStatus() };
  }

  const brCity = String(options.brCity || process.env.ZHEP_DEFAULT_CITY || 'Itajaí SC').trim();
  const intlCities = parseList(options.intlCities || process.env.ZHEP_INTL_CITIES, DEFAULT_INTL_CITIES);
  const nichesBr = parseList(options.nichesBr, DEFAULT_BR_NICHES);
  const nichesIntl = parseList(options.nichesIntl, DEFAULT_INTL_NICHES);
  const includeBr = options.includeBr !== false;
  const includeIntl = options.includeIntl !== false;
  const onlyPotentials = options.onlyPotentials !== false;
  const onlyWithoutWebsite = options.onlyWithoutWebsite !== false;
  const useCodexCuration = options.useCodexCuration !== false;
  const provider = String(options.provider || 'auto').toLowerCase().trim();
  const maxPerNiche = Math.max(1, Math.min(10, Number(options.maxPerNiche) || 4));
  const delayMs = options.delayMs !== undefined ? Number(options.delayMs) : 1100;
  const skipQa = Boolean(options.skipQa);

  overnightState.running = true;
  overnightState.stopRequested = false;
  overnightState.phase = 'capture_br';
  overnightState.phaseLabel = 'Iniciando turno da madrugada da equipe ZHEP DEV...';
  overnightState.startedAt = new Date().toISOString();
  overnightState.finishedAt = null;
  overnightState.error = null;
  overnightState.reportFile = null;
  overnightState.reportMarkdown = '';
  overnightState.highlights = [];
  overnightState.capturedLeads = [];
  overnightState.taskIds = [];
  overnightState.config = { includeBr, includeIntl, brCity, intlCities, nichesBr, nichesIntl, maxPerNiche, onlyPotentials, onlyWithoutWebsite, useCodexCuration, provider };
  overnightState.stats = {
    brCaptured: 0,
    intlCaptured: 0,
    rejectedNonPotentials: 0,
    curatedLeads: 0,
    qaPassed: 0,
    qaFailed: 0,
    codexUsed: false
  };

  pushLog('atlas', 'info', `Modo Noturno iniciado (${includeBr ? `BR: ${brCity}` : ''}${includeBr && includeIntl ? ' + ' : ''}${includeIntl ? `Intl: ${intlCities.join(', ')}` : ''}).`);
  setAgentRuntime('atlas', 'working', 'Coordenando turno da madrugada...');

  const newlyCaptured = [];
  let atlasBriefing = '';

  async function runAndPersistCapture({ query, location, niche, market }) {
    const snap = await readDb();
    const campaignId = resolveCampaignId(snap, null);
    const res = await captureBestProvider({
      provider,
      query,
      location,
      niche,
      limit: maxPerNiche,
      campaignId,
      existingLeads: snap.leads,
      market,
      onlyPotentials,
      onlyWithoutWebsite,
      capturedBy: 'overnight'
    });
    if (res.created.length > 0) {
      await withDbLock(async () => {
        const db = await readDb();
        const currentIds = new Set(db.leads.map(l => l.externalId || l.name.toLowerCase()));
        const fresh = res.created.filter(l => !currentIds.has(l.externalId || l.name.toLowerCase()));
        if (fresh.length > 0) {
          db.leads.unshift(...fresh);
          await saveDb(db);
        }
        res.created = fresh;
        res.createdCount = fresh.length;
      });
      for (const l of res.created) {
        overnightState.capturedLeads.unshift({
          id: l.id,
          name: l.name,
          country: l.country || (market === 'intl' ? 'US' : 'BR'),
          locale: l.locale || (market === 'intl' ? 'en-US' : 'pt-BR'),
          market: l.market || market,
          lang: l.lang || (market === 'intl' ? 'en' : 'pt'),
          score: l.score,
          location: l.location,
          reason: l.reason,
          phone: l.phone || '',
          googleMapsUrl: l.googleMapsUrl || ''
        });
      }
      if (overnightState.capturedLeads.length > 50) overnightState.capturedLeads.length = 50;
    }
    return res;
  }

  try {
    // ===== FASE 1: HUNTER — CAPTAÇÃO BRASIL (SÓ POTENCIAIS CLIENTES) =====
    if (includeBr && !overnightState.stopRequested) {
      overnightState.phase = 'capture_br';
      for (const niche of nichesBr) {
        if (overnightState.stopRequested) break;
        overnightState.phaseLabel = `Hunter buscando potenciais clientes no Brasil: ${niche} (${brCity})...`;
        setAgentRuntime('hunter', 'working', `BR: ${niche} em ${brCity}`);
        try {
          const report = await runAndPersistCapture({
            query: niche,
            location: brCity,
            niche,
            market: 'br'
          });
          overnightState.stats.brCaptured += report.createdCount;
          overnightState.stats.rejectedNonPotentials += report.rejectedNonPotentialCount || 0;
          newlyCaptured.push(...report.created);
          pushLog('hunter', report.createdCount > 0 ? 'success' : 'info', `BR (${niche}): +${report.createdCount} potencial(is) · ${report.rejectedNonPotentialCount || 0} descartado(s).`);
        } catch (err) {
          pushLog('hunter', 'warn', `BR (${niche}): ${err.message}`);
        }
        if (delayMs > 0) await sleep(delayMs);
      }
    }

    // ===== FASE 2: HUNTER — CAPTAÇÃO INTERNACIONAL (USD / EUR) =====
    if (includeIntl && !overnightState.stopRequested) {
      overnightState.phase = 'capture_intl';
      for (const city of intlCities) {
        if (overnightState.stopRequested) break;
        const niche = nichesIntl[intlCities.indexOf(city) % nichesIntl.length] || 'auto repair';
        overnightState.phaseLabel = `Hunter buscando potenciais clientes internacionais: ${niche} (${city})...`;
        setAgentRuntime('hunter', 'working', `Internacional: ${niche} em ${city}`);
        try {
          const report = await runAndPersistCapture({
            query: niche,
            location: city,
            niche,
            market: 'intl'
          });
          overnightState.stats.intlCaptured += report.createdCount;
          overnightState.stats.rejectedNonPotentials += report.rejectedNonPotentialCount || 0;
          newlyCaptured.push(...report.created);
          pushLog('hunter', report.createdCount > 0 ? 'success' : 'info', `Internacional (${city} · ${niche}): +${report.createdCount} potencial(is) · ${report.rejectedNonPotentialCount || 0} descartado(s).`);
        } catch (err) {
          pushLog('hunter', 'warn', `Internacional (${city}): ${err.message}`);
        }
        if (delayMs > 0) await sleep(delayMs);
      }
    }

    // ===== FASE 3: HUNTER + CODEX — CURADORIA COMERCIAL (SEM ENVIAR NADA SOZINHO) =====
    if (!overnightState.stopRequested) {
      overnightState.phase = 'curate_leads';
      overnightState.phaseLabel = 'Hunter ranqueando e fazendo curadoria dos melhores leads...';
      setAgentRuntime('hunter', 'working', 'Curadoria e priorização de leads...');

      const dbNow = await readDb();
      const pendingAll = (dbNow.leads || [])
        .filter(l => l.status === 'Novo')
        .sort((a, b) => (b.score || 0) - (a.score || 0));

      const topForMorning = pendingAll.slice(0, 8);
      overnightState.highlights = topForMorning.map(l => ({
        id: l.id,
        name: l.name,
        country: l.country || (l.market === 'intl' ? 'US' : 'BR'),
        locale: l.locale || (l.market === 'intl' ? 'en-US' : 'pt-BR'),
        market: l.market || 'br',
        lang: l.lang || 'pt',
        score: l.score,
        location: l.location,
        reason: l.reason,
        phone: l.phone || '',
        googleMapsUrl: l.googleMapsUrl || l.url || ''
      }));
      overnightState.stats.curatedLeads = topForMorning.length;

      if (useCodexCuration && topForMorning.length > 0) {
        const listSummary = topForMorning.slice(0, 5).map(l =>
          `- ${l.name} (${l.country || (l.market === 'intl' ? 'INTL' : 'BR')}/${String(l.locale || l.lang || 'pt').toUpperCase()}, score ${l.score}, motivo: ${l.reason})`
        ).join('\n');
        const curatorRes = await runAgentTask({
          rootDir,
          agentId: 'hunter',
          title: 'Curadoria Comercial da Madrugada',
          db: dbNow,
          prompt: [
            'Curadoria da madrugada (NÃO envie nada, apenas prepare recomendações para o Pedro de manhã):',
            `Portfólio oficial: ${getPortfolioUrl()} (mostre apenas o portfólio da ZHEP DEV, sem citar cases individuais).`,
            'Analise estes leads prioritários captados e diga em 5 linhas curtas quais os 3 melhores para abordar primeiro amanhã e o melhor ângulo de abordagem:',
            listSummary
          ].join('\n')
        }).catch(() => ({ ok: false }));

        if (curatorRes.taskId) overnightState.taskIds.push(curatorRes.taskId);
        if (curatorRes.ok && curatorRes.output) {
          overnightState.stats.codexUsed = true;
          atlasBriefing += `### Curadoria Comercial (Hunter)\n${curatorRes.output}\n\n`;
        }
      }
    }

    // ===== FASE 4: ATLAS + CODEX — VARREDURA DO SISTEMA & BACKLOG =====
    if (useCodexCuration && !overnightState.stopRequested) {
      overnightState.phase = 'system_audit';
      overnightState.phaseLabel = 'Atlas revisando o sistema e preparando plano da manhã...';
      const dbNow = await readDb();
      const auditRes = await runAgentTask({
        rootDir,
        agentId: 'atlas',
        title: 'Briefing Matinal do Sistema',
        db: dbNow,
        prompt: 'Faça uma varredura rápida (modo somente leitura) do estado atual do ZHEP Studio, fila de leads (Brasil + Internacional) e saúde do projeto. Liste em no máximo 5 bullets práticos o que priorizar amanhã de manhã para fechar o primeiro cliente pagante sem gastar com APIs.'
      }).catch(() => ({ ok: false }));

      if (auditRes.taskId) overnightState.taskIds.push(auditRes.taskId);
      if (auditRes.ok && auditRes.output) {
        overnightState.stats.codexUsed = true;
        atlasBriefing += `### Briefing do Gerente (Atlas)\n${auditRes.output}\n\n`;
      }
    }

    // ===== FASE 5: SENTINEL — QA AUTOMATIZADO =====
    if (!skipQa && !overnightState.stopRequested) {
      overnightState.phase = 'qa';
      overnightState.phaseLabel = 'Sentinel validando todos os testes automatizados (QA)...';
      const qa = await runSentinelQA({ rootDir }).catch(err => ({ ok: false, passed: 0, failed: 1, summary: err.message }));
      overnightState.stats.qaPassed = qa.passed || 0;
      overnightState.stats.qaFailed = qa.failed || 0;
    }

    // ===== FASE 6: SCRIBE — RELATÓRIO DA MADRUGADA + ALERTA ÚNICO =====
    overnightState.phase = 'report';
    overnightState.phaseLabel = 'Scribe compilando relatório matinal para o Pedro...';
    setAgentRuntime('scribe', 'working', 'Escrevendo relatório da madrugada...');

    const dateStr = new Date().toISOString().slice(0, 10);
    const docsDir = path.join(rootDir, 'docs');
    await mkdir(docsDir, { recursive: true });
    const filePath = path.join(docsDir, `relatorio-noturno-${dateStr}.md`);
    const relFile = `docs/relatorio-noturno-${dateStr}.md`;

    const totalNew = overnightState.stats.brCaptured + overnightState.stats.intlCaptured;
    const md = [
      `# Relatório da Madrugada — ZHEP DEV (${dateStr})`,
      '',
      '## Resumo do Turno Autônomo',
      `- **Novos potenciais clientes no Brasil:** ${overnightState.stats.brCaptured}`,
      `- **Novos potenciais clientes Internacionais (USD/EUR):** ${overnightState.stats.intlCaptured}`,
      `- **Não-clientes descartados automaticamente (redes grandes / sites já modernos):** ${overnightState.stats.rejectedNonPotentials}`,
      `- **Leads priorizados aguardando aprovação do Pedro:** ${overnightState.stats.curatedLeads}`,
      `- **QA (Sentinel):** ${skipQa ? 'pulado em modo de teste' : `${overnightState.stats.qaPassed} teste(s) OK / ${overnightState.stats.qaFailed} falha(s)`}`,
      `- **Portfólio utilizado nas abordagens:** ${getPortfolioUrl()}`,
      '',
      '## Top Potenciais Clientes Prontos para Abordar',
      ...(overnightState.highlights.length
        ? overnightState.highlights.map(l => `- **${l.name}** [${l.market === 'intl' ? 'Internacional · EN' : 'Brasil · PT'}] — Score ${l.score}/100 · ${l.location} · ${l.reason}`)
        : ['- Nenhum novo lead pendente nesta rodada.']),
      '',
      atlasBriefing ? atlasBriefing.trim() : '## Próximos passos pela manhã\n1. Abra o **Radar Comercial** e revise os leads marcados como `Novo`.\n2. Clique em **Ver no Google Maps ↗** para conferir avaliações e depois em **Abrir no WhatsApp ↗** / **Copiar texto** para enviar.',
      '',
      '> Regra ZHEP DEV cumprida: nenhuma mensagem foi disparada automaticamente enquanto você dormia. Tudo aguarda sua aprovação.'
    ].join('\n');

    await writeFile(filePath, md, 'utf8');
    overnightState.reportFile = relFile;
    overnightState.reportMarkdown = md;
    overnightState.phase = overnightState.stopRequested ? 'stopped' : 'completed';
    overnightState.finishedAt = new Date().toISOString();
    overnightState.phaseLabel = overnightState.stopRequested
      ? `Turno interrompido com segurança. ${totalNew} potencial(is) salvo(s).`
      : `Turno concluído! +${totalNew} potencial(is) (${overnightState.stats.brCaptured} BR · ${overnightState.stats.intlCaptured} Internacional).`;

    saveAgentOutput('scribe', {
      title: `Relatório da Madrugada (${dateStr})`,
      text: md,
      ok: true,
      mode: 'overnight'
    });
    pushLog('scribe', 'success', `Relatório da madrugada salvo em ${relFile} (+${totalNew} potenciais clientes).`);

    const dbFinal = await readDb();
    const pendingCount = (dbFinal.leads || []).filter(l => l.status === 'Novo').length;
    setAgentRuntime('hunter', pendingCount > 0 ? 'waiting_approval' : 'idle', `${pendingCount} potencial(is) prontos para você aprovar`);
    setAgentRuntime('atlas', 'idle', 'Turno da madrugada concluído — briefing pronto');
    setAgentRuntime('scribe', 'idle', `Relatório pronto: ${relFile}`);

    if (notifySummary) {
      const msg = `Bom dia, ${process.env.ZHEP_OWNER_NAME || 'Pedro'}! Turno da madrugada concluído: +${overnightState.stats.brCaptured} leads BR e +${overnightState.stats.intlCaptured} Internacionais prontos para você aprovar (${overnightState.stats.rejectedNonPotentials} não-clientes filtrados).`;
      await notifySummary(msg).catch(() => {});
    }

    return { ok: true, status: getOvernightStatus() };
  } catch (err) {
    overnightState.phase = 'error';
    overnightState.error = err.message;
    overnightState.finishedAt = new Date().toISOString();
    overnightState.phaseLabel = `Erro no Modo Noturno: ${err.message}`;
    pushLog('atlas', 'error', `Erro no Modo Noturno: ${err.message}`);
    setAgentRuntime('atlas', 'error', err.message);
    return { ok: false, error: err.message, status: getOvernightStatus() };
  } finally {
    overnightState.running = false;
  }
}
