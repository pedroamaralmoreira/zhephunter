// Motor real de execução dos 5 agentes da ZHEP DEV (Atlas, Hunter, Dev, Sentinel, Scribe).
// Executa tarefas reais (auditoria técnica, suíte de testes, Codex CLI, geração de docs e criação de tasks)
// mantendo estado em tempo real para /api/office/state e o Escritório Pixel Art.

import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { auditWebsite } from './site-audit.mjs';
import { matchPortfolioCase, scoreLeadWithSignals } from './portfolio.mjs';

const runtimeState = new Map();
const activityLog = [];

function pushLog(agentId, level, text) {
  activityLog.unshift({
    id: crypto.randomUUID(),
    agentId,
    level,
    text: String(text || '').trim(),
    createdAt: new Date().toISOString()
  });
  if (activityLog.length > 80) activityLog.length = 80;
}

function setAgentRuntime(agentId, state, currentTask, extra = {}) {
  runtimeState.set(agentId, {
    state,
    currentTask,
    updatedAt: new Date().toISOString(),
    ...extra
  });
}

export function getAgentRuntimeSnapshot() {
  const states = {};
  for (const [id, info] of runtimeState.entries()) states[id] = info;
  return { states, logs: activityLog.slice(0, 30) };
}

function runCommandAsync(command, args, { cwd, timeoutMs = 120_000 } = {}) {
  return new Promise(resolve => {
    const child = spawn(command, args, {
      cwd,
      shell: process.platform === 'win32',
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);

    child.stdout.on('data', chunk => { stdout += chunk.toString(); if (stdout.length > 16000) stdout = stdout.slice(-16000); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); if (stderr.length > 16000) stderr = stderr.slice(-16000); });
    child.on('error', err => {
      clearTimeout(timer);
      resolve({ ok: false, code: -1, stdout, stderr: err.message, timedOut });
    });
    child.on('close', code => {
      clearTimeout(timer);
      resolve({ ok: code === 0 && !timedOut, code, stdout, stderr, timedOut });
    });
  });
}

export async function dispatchAtlasTask({ rootDir, title, owner = 'dev', engine = 'codex', summary = '', requiresApproval = false }) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    const err = new Error('Informe o título/instrução da tarefa para o Atlas.');
    err.statusCode = 422;
    throw err;
  }

  const validOwners = new Set(['atlas', 'hunter', 'dev', 'sentinel', 'scribe']);
  const assigned = validOwners.has(String(owner).toLowerCase()) ? String(owner).toLowerCase() : 'dev';
  const id = `zhep-${Date.now().toString().slice(-4)}`;
  const now = new Date().toISOString();

  setAgentRuntime('atlas', 'working', `Despachando "${cleanTitle}" para ${assigned}`);
  pushLog('atlas', 'info', `Criou tarefa ${id} ("${cleanTitle}") -> ${assigned.toUpperCase()}`);

  const task = {
    id,
    title: cleanTitle,
    owner: assigned,
    engine,
    status: requiresApproval ? 'waiting_approval' : 'working',
    requiresApproval: Boolean(requiresApproval),
    summary: String(summary || cleanTitle).trim(),
    createdAt: now,
    updatedAt: now
  };

  const tasksDir = path.join(rootDir, 'tasks');
  await mkdir(tasksDir, { recursive: true });
  await writeFile(path.join(tasksDir, `${id}.json`), JSON.stringify(task, null, 2), 'utf8');

  setAgentRuntime(assigned, task.status, cleanTitle, { lastTaskId: id });
  setTimeout(() => {
    const cur = runtimeState.get('atlas');
    if (cur && cur.state === 'working') setAgentRuntime('atlas', 'idle', 'Aguardando próximo comando do Pedro');
  }, 4500);

  return task;
}

export async function runHunterCycle({ db, saveDb }) {
  setAgentRuntime('hunter', 'working', 'Auditando leads e associando cases ZHEP...');
  pushLog('hunter', 'info', 'Iniciou varredura técnica determinística e qualificação da fila.');

  try {
    let audited = 0;
    let updated = 0;

    for (const lead of db.leads || []) {
      if (lead.website && lead.source !== 'workana' && lead.source !== 'upwork') {
        lead.audit = await auditWebsite(lead.website, { timeoutMs: 6000 });
        audited++;
      }
      const match = matchPortfolioCase({
        name: lead.name,
        reason: lead.reason,
        description: lead.description || '',
        evidence: lead.evidence || []
      });
      if (!lead.portfolioCase) lead.portfolioCase = match.caseName;
      const scored = scoreLeadWithSignals({
        reason: lead.reason,
        evidence: lead.evidence,
        audit: lead.audit || null,
        source: lead.source || 'manual',
        description: lead.description || ''
      });
      Object.assign(lead, scored, { updatedAt: new Date().toISOString() });
      updated++;
    }

    await saveDb(db);
    const pending = (db.leads || []).filter(l => l.status === 'Novo').length;
    const summary = `Qualificou ${updated} lead(s) (${audited} site(s) auditados). ${pending} aguardando aprovação.`;
    pushLog('hunter', 'success', summary);
    setAgentRuntime('hunter', pending > 0 ? 'waiting_approval' : 'idle', pending > 0 ? `${pending} lead(s) prontos para aprovação do Pedro` : 'Fila qualificada e em dia');
    return { ok: true, updated, audited, pending, summary };
  } catch (error) {
    pushLog('hunter', 'error', `Erro no ciclo do Hunter: ${error.message}`);
    setAgentRuntime('hunter', 'error', error.message);
    throw error;
  }
}

export async function runSentinelQA({ rootDir }) {
  setAgentRuntime('sentinel', 'reviewing', 'Executando suíte real de testes (npm test)...');
  pushLog('sentinel', 'info', 'Iniciou auditoria de qualidade e testes automatizados (npm test).');

  const result = await runCommandAsync('npm', ['test'], { cwd: rootDir, timeoutMs: 45_000 });
  const passMatch = result.stdout.match(/# pass\s+(\d+)/);
  const failMatch = result.stdout.match(/# fail\s+(\d+)/);
  const passed = passMatch ? Number(passMatch[1]) : 0;
  const failed = failMatch ? Number(failMatch[1]) : (result.ok ? 0 : 1);

  if (result.ok) {
    const summary = `QA aprovado: ${passed} teste(s) passando, 0 falhas.`;
    pushLog('sentinel', 'success', summary);
    setAgentRuntime('sentinel', 'idle', summary);
    return { ok: true, passed, failed, summary, output: result.stdout.slice(-1500) };
  }

  const summary = `QA encontrou ${failed} falha(s) na suíte de testes.`;
  pushLog('sentinel', 'error', summary);
  setAgentRuntime('sentinel', 'error', summary);
  return { ok: false, passed, failed, summary, output: (result.stderr || result.stdout).slice(-1500) };
}

export async function runScribeReport({ rootDir, db }) {
  setAgentRuntime('scribe', 'working', 'Gerando relatório operacional diário da ZHEP DEV...');
  pushLog('scribe', 'info', 'Compilando relatório executivo de prospecção e aprovações.');

  const dateStr = new Date().toISOString().slice(0, 10);
  const docsDir = path.join(rootDir, 'docs');
  await mkdir(docsDir, { recursive: true });
  const filePath = path.join(docsDir, `relatorio-${dateStr}.md`);

  const leads = db.leads || [];
  const approved = leads.filter(l => l.status === 'Aprovado');
  const pending = leads.filter(l => l.status === 'Novo');
  const freelance = leads.filter(l => l.source === 'workana' || l.source === 'upwork');

  const md = [
    `# Relatório Diário ZHEP DEV — ${dateStr}`,
    '',
    '## Resumo Comercial (ZHEP Hunter)',
    `- **Total de leads:** ${leads.length}`,
    `- **Aguardando aprovação do Pedro:** ${pending.length}`,
    `- **Abordagens aprovadas:** ${approved.length}`,
    `- **Vagas Workana / Upwork (human-in-the-loop):** ${freelance.length}`,
    `- **Alertas registrados:** ${(db.notifications || []).length}`,
    '',
    '## Top Oportunidades',
    ...leads.slice(0, 8).map(l => `- **${l.name}** (${l.score}/100) · Case: ${l.portfolioCase || 'N/A'} · Status: ${l.status}`),
    '',
    `> Gerado automaticamente pelo agente Scribe em ${new Date().toISOString()}.`
  ].join('\n');

  await writeFile(filePath, md, 'utf8');
  const relPath = `docs/relatorio-${dateStr}.md`;
  pushLog('scribe', 'success', `Relatório salvo em ${relPath}.`);
  setAgentRuntime('scribe', 'idle', `Último relatório: ${relPath}`);
  return { ok: true, file: relPath, summary: `Relatório salvo em ${relPath}.` };
}

export async function runDevCodex({ rootDir, prompt }) {
  const instruction = String(prompt || '').trim();
  if (!instruction) {
    const err = new Error('Descreva o que o agente Dev deve executar.');
    err.statusCode = 422;
    throw err;
  }

  setAgentRuntime('dev', 'working', `Codex: ${instruction.slice(0, 64)}`);
  pushLog('dev', 'info', `Iniciando Codex CLI: "${instruction}"`);

  // Verifica se o binário codex está disponível localmente
  const check = await runCommandAsync('codex', ['--version'], { cwd: rootDir, timeoutMs: 8000 });
  if (!check.ok) {
    // Cria tarefa estruturada na fila híbrida para execução assistida no Antigravity
    const task = await dispatchAtlasTask({
      rootDir,
      title: instruction,
      owner: 'dev',
      engine: 'antigravity',
      summary: 'Codex CLI ainda não autenticado/disponível nesta máquina; tarefa registrada na fila híbrida tasks/.',
      requiresApproval: false
    });
    const msg = `Codex CLI offline aqui — tarefa ${task.id} salva na fila híbrida tasks/ para execução imediata.`;
    pushLog('dev', 'warn', msg);
    setAgentRuntime('dev', 'waiting_approval', 'Codex CLI precisa de login (rode Conectar Agentes)');
    return { ok: false, mode: 'hybrid_fallback', taskId: task.id, summary: msg };
  }

  const execRes = await runCommandAsync('codex', ['exec', instruction], { cwd: rootDir, timeoutMs: 180_000 });
  if (execRes.ok) {
    const summary = 'Codex concluiu a execução da tarefa. Sentinel pronto para revisar.';
    pushLog('dev', 'success', summary);
    setAgentRuntime('dev', 'idle', 'Última tarefa concluída via Codex CLI');
    setAgentRuntime('sentinel', 'reviewing', 'Revisando entrega recente do Dev');
    return { ok: true, mode: 'codex', summary, output: execRes.stdout.slice(-2000) };
  }

  const errMsg = (execRes.stderr || execRes.stdout || 'Falha ao executar codex exec. Faça login com "codex login".').trim().slice(0, 300);
  pushLog('dev', 'error', errMsg);
  setAgentRuntime('dev', 'error', 'Codex requer autenticação ou revisão');
  return { ok: false, mode: 'codex_error', summary: errMsg, output: (execRes.stderr || execRes.stdout).slice(-1500) };
}
