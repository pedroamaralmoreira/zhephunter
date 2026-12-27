// Motor real de execução dos 5 agentes da ZHEP DEV (Atlas, Hunter, Dev, Sentinel, Scribe).
// Executa tarefas reais via Codex CLI (com stdin seguro no Windows, sem quebra de aspas/espaços),
// auditoria técnica, suíte de testes, relatórios em docs/ e criação de tasks em tasks/.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { auditWebsite } from './site-audit.mjs';
import { getPortfolioUrl, matchPortfolioCase, scoreLeadWithSignals } from './portfolio.mjs';
import { mirrorTaskToPaperclip } from './paperclip.mjs';

const runtimeState = new Map();
const activityLog = [];
const agentOutputs = new Map();

const VALID_AGENTS = new Set(['atlas', 'hunter', 'dev', 'sentinel', 'scribe']);

const AGENT_PERSONAS = {
  atlas: {
    label: 'Atlas (Gerente de Operações)',
    sandbox: 'read-only',
    system: [
      'Você é Atlas, Gerente de Operações da agência ZHEP DEV (fundada por Pedro).',
      'Responda sempre em português do Brasil (pt-BR), de forma clara, prática, organizada em passos curtos e sem enrolação.',
      'Regras inegociáveis da ZHEP DEV: orçamento zero para APIs pagas (preferir tudo 100% gratuito), disco C: protegido no Windows (tudo em E:\\dev\\zhep), mostrar apenas o portfólio oficial da ZHEP DEV (sem listar cases individuais forçados), atender clientes no Brasil e Internacionais (USD/EUR), e Pedro sempre aprova contratos, preços e envio de mensagens.',
      'Ao responder perguntas sobre configuração ou planejamento, baseie-se no estado real do repositório e nas conexões informadas no contexto.'
    ].join(' ')
  },
  hunter: {
    label: 'Hunter (Comercial & Prospecção)',
    sandbox: 'read-only',
    system: [
      'Você é Hunter, estrategista comercial da ZHEP DEV (fundada por Pedro), atuando em prospecção no Brasil (pt-BR) e Internacional (inglês).',
      'Foque APENAS em potenciais clientes reais (empresas sem site próprio, com link só de Instagram ou site antigo/lento/sem conversão).',
      'Apresente apenas a ZHEP DEV e o link do portfólio oficial (sem forçar nomes de cases individuais).',
      'Nunca sugira spam ou envio automático em Workana/Upwork — sempre gere mensagens/propostas prontas para o Pedro revisar e enviar.'
    ].join(' ')
  },
  dev: {
    label: 'Dev (Engenharia de Código)',
    sandbox: 'workspace-write',
    system: [
      'Você é Dev, engenheiro de software da agência ZHEP DEV trabalhando no repositório ZHEP Studio / ZHEP Hunter.',
      'Stack do projeto: Node.js ESM puro sem dependências externas no package.json, frontend em dist/index.html e dist/pixel-office.js, testes em tests/api.test.mjs (node --test).',
      'Responda sempre em pt-BR. Se o usuário pedir diagnóstico/ajuda de configuração, analise o projeto e explique claramente; se pedir alteração de código, implemente de forma limpa e valide os testes.',
      'Preserve a identidade visual ZHEP DEV, modo 100% gratuito e compatibilidade Windows.'
    ].join(' ')
  },
  sentinel: {
    label: 'Sentinel (QA, Testes & Revisão)',
    sandbox: 'read-only',
    system: [
      'Você é Sentinel, engenheiro de QA e segurança da ZHEP DEV.',
      'Responda sempre em pt-BR com checklist objetivo de bugs, riscos, testes e melhorias concretas encontradas no código.'
    ].join(' ')
  },
  scribe: {
    label: 'Scribe (Documentação & Processos)',
    sandbox: 'workspace-write',
    system: [
      'Você é Scribe, responsável por documentação, playbooks, propostas e relatórios da ZHEP DEV.',
      'Responda sempre em pt-BR com texto bem estruturado em Markdown limpo. Quando fizer sentido, salve documentos organizados dentro de docs/.'
    ].join(' ')
  }
};

function stripAnsi(str = '') {
  return String(str)
    .replace(/\u001b\[[0-9;?]*[a-zA-Z]/g, '')
    .replace(/\r/g, '');
}

function buildToolEnv() {
  const env = { ...process.env };
  if (process.platform === 'win32') {
    const npmGlobal = 'E:\\dev\\zhep\\.tools\\npm-global';
    const gitCmd = 'E:\\Git\\cmd';
    const currentPath = env.PATH || env.Path || '';
    const prefix = [npmGlobal, gitCmd].filter(dir => !currentPath.toLowerCase().includes(dir.toLowerCase()));
    const mergedPath = prefix.length ? `${prefix.join(';')};${currentPath}` : currentPath;
    env.PATH = mergedPath;
    env.Path = mergedPath;
    if (!env.CODEX_HOME) env.CODEX_HOME = 'E:\\dev\\zhep\\.codex';
    if (!env.PAPERCLIP_HOME) env.PAPERCLIP_HOME = 'E:\\dev\\zhep\\.paperclip';
  }
  return env;
}

function resolveCodexInvocation() {
  if (process.env.ZHEP_CODEX_BIN) {
    const bin = process.env.ZHEP_CODEX_BIN;
    if (/\.(m?js|cjs)$/i.test(bin)) {
      return { command: process.execPath, prefixArgs: [bin], shell: false };
    }
    return { command: bin, prefixArgs: [], shell: false };
  }
  if (process.platform === 'win32') {
    const pkgRoots = [
      'E:\\dev\\zhep\\.tools\\npm-global\\node_modules\\@openai\\codex',
      path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@openai', 'codex')
    ];
    for (const pkgRoot of pkgRoots) {
      const candidate = path.join(pkgRoot, 'bin', 'codex.js');
      if (existsSync(candidate)) {
        return { command: process.execPath, prefixArgs: [candidate], shell: false };
      }
    }
    return { command: 'codex', prefixArgs: [], shell: true };
  }
  return { command: 'codex', prefixArgs: [], shell: false };
}

export function pushLog(agentId, level, text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  activityLog.unshift({
    id: crypto.randomUUID(),
    agentId,
    level,
    text: clean,
    createdAt: new Date().toISOString()
  });
  if (activityLog.length > 100) activityLog.length = 100;
}

export function setAgentRuntime(agentId, state, currentTask, extra = {}) {
  const prev = runtimeState.get(agentId) || {};
  runtimeState.set(agentId, {
    ...prev,
    state,
    currentTask,
    updatedAt: new Date().toISOString(),
    ...extra
  });
}

function sanitizeOutputTitle(rawTitle = '') {
  const firstLine = String(rawTitle || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!firstLine) return 'Entrega da equipe';
  return firstLine.length > 72 ? `${firstLine.slice(0, 69).trim()}…` : firstLine;
}

export function saveAgentOutput(agentId, { title, text, ok, mode = 'codex' }) {
  const entry = {
    id: crypto.randomUUID(),
    agentId,
    title: sanitizeOutputTitle(title),
    text: String(text || '').trim(),
    ok: Boolean(ok),
    mode,
    createdAt: new Date().toISOString()
  };
  agentOutputs.set(agentId, entry);
  agentOutputs.set('_latest', entry);
  return entry;
}

export function resetAgentState(agentId = 'all') {
  if (!agentId || agentId === 'all') {
    for (const id of VALID_AGENTS) {
      const cur = runtimeState.get(id);
      if (cur && (cur.state === 'error' || cur.state === 'working')) {
        setAgentRuntime(id, 'idle', 'Pronto para próxima tarefa');
      }
    }
    pushLog('atlas', 'info', 'Status dos agentes resetado para pronto.');
    return { ok: true, reset: 'all' };
  }
  const id = String(agentId).toLowerCase();
  if (VALID_AGENTS.has(id)) {
    setAgentRuntime(id, 'idle', 'Pronto para próxima tarefa');
    pushLog(id, 'info', 'Status limpo manualmente — pronto para receber tarefas.');
  }
  return { ok: true, reset: id };
}

export function getAgentRuntimeSnapshot() {
  const states = {};
  for (const [id, info] of runtimeState.entries()) states[id] = info;
  const outputs = {};
  for (const [id, out] of agentOutputs.entries()) {
    if (id !== '_latest') outputs[id] = out;
  }
  return {
    states,
    logs: activityLog.slice(0, 40),
    latestOutput: agentOutputs.get('_latest') || null,
    outputs
  };
}

function runCommandAsync(command, args, { cwd, timeoutMs = 120_000, stdinText = null, shell = undefined, env = null, onStderrLine = null } = {}) {
  return new Promise(resolve => {
    const useShell = shell !== undefined ? shell : (process.platform === 'win32');
    const child = spawn(command, args, {
      cwd,
      shell: useShell,
      env: env || buildToolEnv(),
      stdio: [stdinText !== null ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      windowsHide: true
    });

    let stdout = '';
    let stderr = '';
    let stderrBuffer = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill(); } catch {}
    }, timeoutMs);

    child.stdout.on('data', chunk => {
      stdout += chunk.toString('utf8');
      if (stdout.length > 32000) stdout = stdout.slice(-32000);
    });

    child.stderr.on('data', chunk => {
      const piece = chunk.toString('utf8');
      stderr += piece;
      if (stderr.length > 24000) stderr = stderr.slice(-24000);
      if (onStderrLine) {
        stderrBuffer += piece;
        const lines = stderrBuffer.split(/\r?\n/);
        stderrBuffer = lines.pop() || '';
        for (const rawLine of lines) {
          const clean = stripAnsi(rawLine).trim();
          if (clean) onStderrLine(clean);
        }
      }
    });

    child.on('error', err => {
      clearTimeout(timer);
      resolve({ ok: false, code: -1, stdout, stderr: err.message, timedOut });
    });

    child.on('close', code => {
      clearTimeout(timer);
      if (onStderrLine && stderrBuffer.trim()) {
        onStderrLine(stripAnsi(stderrBuffer).trim());
      }
      resolve({ ok: code === 0 && !timedOut, code, stdout, stderr, timedOut });
    });

    if (stdinText !== null && child.stdin) {
      child.stdin.on('error', () => {});
      child.stdin.write(stdinText, 'utf8');
      child.stdin.end();
    }
  });
}

async function checkCodexAvailable(rootDir) {
  const inv = resolveCodexInvocation();
  const check = await runCommandAsync(inv.command, [...inv.prefixArgs, '--version'], {
    cwd: rootDir,
    timeoutMs: 10_000,
    shell: inv.shell
  });
  return { ok: check.ok, version: stripAnsi(check.stdout || check.stderr).trim(), inv };
}

export async function testCodexHealth({ rootDir }) {
  const env = buildToolEnv();
  const codexHome = env.CODEX_HOME || (process.platform === 'win32' ? 'E:\\dev\\zhep\\.codex' : path.join(os.homedir(), '.codex'));
  const hasAuth = existsSync(path.join(codexHome, 'auth.json'));
  const bin = await checkCodexAvailable(rootDir);

  if (!bin.ok) {
    return {
      ok: false,
      installed: false,
      authenticated: hasAuth,
      version: '',
      message: 'Codex CLI não encontrado no PATH. Clique em "Conectar Codex" para instalar automaticamente no disco E:.'
    };
  }
  if (!hasAuth) {
    return {
      ok: false,
      installed: true,
      authenticated: false,
      version: bin.version,
      message: `Codex ${bin.version} instalado, mas falta fazer login da sua conta OpenAI. Clique em "Conectar Codex".`
    };
  }

  // Teste real ultrarrápido passando o prompt via STDIN ("-") para validar ausência de quebra de argumentos no Windows
  const ping = await runCodexRaw({
    rootDir,
    prompt: 'Responda apenas com: CODEX_ZHEP_OK',
    sandbox: 'read-only',
    timeoutMs: 45_000
  });

  if (ping.ok) {
    return {
      ok: true,
      installed: true,
      authenticated: true,
      version: bin.version,
      reply: ping.answer,
      message: `Codex ${bin.version} respondeu ao vivo com sucesso!`
    };
  }

  return {
    ok: false,
    installed: true,
    authenticated: hasAuth,
    version: bin.version,
    message: `Codex ${bin.version} falhou ao responder: ${ping.error || 'verifique seu login ou limite da conta OpenAI.'}`
  };
}

async function runCodexRaw({ rootDir, prompt, sandbox = 'read-only', timeoutMs = 180_000, onProgress = null }) {
  const inv = resolveCodexInvocation();
  const tempDir = process.platform === 'win32' && !process.env.ZHEP_DB_FILE
    ? path.join(rootDir, 'data')
    : os.tmpdir();
  await mkdir(tempDir, { recursive: true }).catch(() => {});
  const outFile = path.join(tempDir, `.zhep-codex-${crypto.randomUUID()}.txt`);
  const rawArgs = [
    ...inv.prefixArgs,
    'exec',
    '--skip-git-repo-check',
    '--sandbox', sandbox,
    '-o', outFile,
    '-'
  ];
  const args = inv.shell ? rawArgs.map(a => (/\s/.test(a) ? `"${a}"` : a)) : rawArgs;

  let lastProgressAt = 0;
  const execRes = await runCommandAsync(inv.command, args, {
    cwd: rootDir,
    timeoutMs,
    stdinText: prompt,
    shell: inv.shell,
    onStderrLine: line => {
      if (!onProgress) return;
      const now = Date.now();
      if (now - lastProgressAt < 2500) return;
      if (line.length < 4 || line.startsWith('tokens used') || /^[-=]{4,}$/.test(line)) return;
      lastProgressAt = now;
      onProgress(line.slice(0, 180));
    }
  });

  let finalMessage = '';
  try {
    finalMessage = (await readFile(outFile, 'utf8')).trim();
  } catch {}
  try { await unlink(outFile); } catch {}

  if (!finalMessage) {
    finalMessage = stripAnsi(execRes.stdout || '').trim();
  }

  if (execRes.ok) {
    return {
      ok: true,
      answer: finalMessage || 'Tarefa concluída pelo Codex CLI sem mensagem adicional.',
      stderr: stripAnsi(execRes.stderr || '').slice(-1500)
    };
  }

  const rawErr = stripAnsi(execRes.stderr || execRes.stdout || '').trim();
  const errMsg = execRes.timedOut
    ? 'Tempo limite (3 min) excedido ao aguardar o Codex CLI.'
    : (rawErr || 'Falha ao executar codex exec. Verifique seu login clicando em "Conectar Codex".');

  return {
    ok: false,
    answer: finalMessage,
    error: errMsg.slice(0, 500),
    stderr: rawErr.slice(-1500)
  };
}

function buildContextBlock({ agentId, db, connections }) {
  const lines = [
    `[CONTEXTO AO VIVO DO ZHEP STUDIO — ${new Date().toISOString()}]`,
    `- Agente acionado: ${AGENT_PERSONAS[agentId]?.label || agentId}`,
    `- Cidade padrão Brasil: ${process.env.ZHEP_DEFAULT_CITY || 'Itajaí SC'}`,
    `- Cidades Internacionais: ${process.env.ZHEP_INTL_CITIES || 'Miami, USA; Austin, USA; London, UK'}`,
    `- Nome do responsável: ${process.env.ZHEP_OWNER_NAME || 'Pedro'}`,
    `- Portfólio oficial ZHEP DEV: ${getPortfolioUrl()}`
  ];
  if (db) {
    const leads = db.leads || [];
    const pending = leads.filter(l => l.status === 'Novo').length;
    const approved = leads.filter(l => l.status === 'Aprovado').length;
    const demoCount = leads.filter(l => ['lead-auto-prime', 'lead-diesel-sul', 'lead-garage-11'].includes(l.id)).length;
    lines.push(`- Radar Comercial: ${leads.length} lead(s) (${pending} aguardando Pedro, ${approved} aprovados, ${demoCount} de exemplo).`);
  }
  if (connections) {
    lines.push(
      `- Conexões: OpenStreetMap Grátis=ON, Codex=${connections.codex ? 'ON' : 'OFF'}, Alertas Celular=${connections.alerts ? 'ON' : 'OFF'}, Paperclip=${connections.paperclip ? 'ON' : 'OFF'}, Cubicle=${connections.cubicle ? 'ON' : 'OFF'}.`
    );
  }
  return lines.join('\n');
}

export async function dispatchAtlasTask({ rootDir, title, owner = 'dev', engine = 'codex', summary = '', requiresApproval = false, paperclipUrl = '' }) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    const err = new Error('Informe o título/instrução da tarefa para o Atlas.');
    err.statusCode = 422;
    throw err;
  }

  const assigned = VALID_AGENTS.has(String(owner).toLowerCase()) ? String(owner).toLowerCase() : 'dev';
  const id = `zhep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const now = new Date().toISOString();

  setAgentRuntime('atlas', 'working', `Despachando "${cleanTitle.slice(0, 48)}" para ${assigned}`);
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

  // Espelha no Paperclip (:3100) em segundo plano quando online
  mirrorTaskToPaperclip({
    paperclipUrl: paperclipUrl || process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100',
    title: cleanTitle,
    description: task.summary,
    owner: assigned
  }).catch(() => {});

  setAgentRuntime(assigned, task.status, cleanTitle, { lastTaskId: id });
  if (assigned !== 'atlas') {
    setTimeout(() => {
      const cur = runtimeState.get('atlas');
      if (cur && cur.state === 'working') setAgentRuntime('atlas', 'idle', 'Aguardando próximo comando do Pedro');
    }, 4500);
  }

  return task;
}

async function finishTaskFile(rootDir, taskId, status, summary) {
  if (!taskId) return;
  const filePath = path.join(rootDir, 'tasks', `${taskId}.json`);
  try {
    const parsed = JSON.parse(await readFile(filePath, 'utf8'));
    parsed.status = status;
    if (summary) parsed.summary = summary.slice(0, 1000);
    parsed.updatedAt = new Date().toISOString();
    await writeFile(filePath, JSON.stringify(parsed, null, 2), 'utf8');
  } catch {}
}

export async function runAgentTask({ rootDir, agentId = 'dev', prompt, title = '', db = null, connections = null, saveDb = null }) {
  const owner = VALID_AGENTS.has(String(agentId).toLowerCase()) ? String(agentId).toLowerCase() : 'dev';
  const instruction = String(prompt || '').trim();
  if (!instruction) {
    const err = new Error('Descreva o que o agente deve executar.');
    err.statusCode = 422;
    throw err;
  }

  const displayTitle = sanitizeOutputTitle(title || instruction);
  const persona = AGENT_PERSONAS[owner] || AGENT_PERSONAS.dev;
  const task = await dispatchAtlasTask({
    rootDir,
    title: displayTitle,
    owner,
    engine: 'codex',
    summary: `Ordem enviada por Pedro para ${persona.label}`
  });

  const workingState = owner === 'sentinel' ? 'reviewing' : 'working';
  setAgentRuntime(owner, workingState, `Pensando: ${displayTitle.slice(0, 56)}`);
  pushLog(owner, 'info', `Iniciando via Codex CLI: "${displayTitle}"`);

  const bin = await checkCodexAvailable(rootDir);
  if (!bin.ok) {
    const msg = `Codex CLI offline nesta máquina — tarefa ${task.id} salva na fila híbrida tasks/.`;
    pushLog(owner, 'warn', msg);
    setAgentRuntime(owner, 'waiting_approval', 'Codex CLI precisa de login (clique em Config)');
    await finishTaskFile(rootDir, task.id, 'waiting_approval', msg);
    saveAgentOutput(owner, { title: displayTitle, text: msg, ok: false, mode: 'hybrid_fallback' });
    return { ok: false, mode: 'hybrid_fallback', agentId: owner, taskId: task.id, summary: msg };
  }

  const fullPrompt = [
    persona.system,
    '',
    buildContextBlock({ agentId: owner, db, connections }),
    '',
    'Pedido do Pedro:',
    instruction
  ].join('\n');

  const execRes = await runCodexRaw({
    rootDir,
    prompt: fullPrompt,
    sandbox: persona.sandbox,
    timeoutMs: 180_000,
    onProgress: line => {
      setAgentRuntime(owner, workingState, line.slice(0, 68));
      pushLog(owner, 'info', line);
    }
  });

  if (execRes.ok) {
    const answer = execRes.answer;
    const shortPreview = answer.split(/\r?\n/).find(l => l.trim()) || 'Tarefa concluída com sucesso.';
    pushLog(owner, 'success', shortPreview.slice(0, 260));
    setAgentRuntime(owner, 'idle', `Concluído: ${displayTitle.slice(0, 52)}`);
    await finishTaskFile(rootDir, task.id, 'done', answer);
    const saved = saveAgentOutput(owner, { title: displayTitle, text: answer, ok: true, mode: 'codex' });

    if (owner === 'dev') {
      setAgentRuntime('sentinel', 'reviewing', 'Pronto para validar alterações recentes do Dev');
      setTimeout(() => {
        const cur = runtimeState.get('sentinel');
        if (cur && cur.state === 'reviewing') setAgentRuntime('sentinel', 'idle', 'Aguardando próxima revisão');
      }, 8000);
    }

    return {
      ok: true,
      mode: 'codex',
      agentId: owner,
      taskId: task.id,
      summary: `${owner.toUpperCase()} concluiu via Codex! Veja a resposta completa no painel.`,
      output: answer,
      savedOutput: saved
    };
  }

  const errMsg = execRes.error || 'Falha ao executar Codex CLI.';
  pushLog(owner, 'error', errMsg);
  setAgentRuntime(owner, 'error', 'Codex retornou erro — clique em Limpar ou teste em Config');
  await finishTaskFile(rootDir, task.id, 'error', errMsg);
  saveAgentOutput(owner, { title: displayTitle, text: errMsg, ok: false, mode: 'codex_error' });

  return {
    ok: false,
    mode: 'codex_error',
    agentId: owner,
    taskId: task.id,
    summary: errMsg,
    output: execRes.stderr || errMsg
  };
}

export async function runDevCodex({ rootDir, prompt, db = null, connections = null }) {
  return await runAgentTask({ rootDir, agentId: 'dev', prompt, db, connections });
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
    saveAgentOutput('hunter', { title: 'Ciclo de qualificação comercial', text: summary, ok: true, mode: 'deterministic' });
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
    saveAgentOutput('sentinel', { title: 'Auditoria QA (npm test)', text: `${summary}\n\n${result.stdout.slice(-1200)}`, ok: true, mode: 'qa' });
    setAgentRuntime('sentinel', 'idle', summary);
    return { ok: true, passed, failed, summary, output: result.stdout.slice(-1500) };
  }

  const summary = `QA encontrou ${failed} falha(s) na suíte de testes.`;
  pushLog('sentinel', 'error', summary);
  saveAgentOutput('sentinel', { title: 'Auditoria QA (npm test)', text: `${summary}\n\n${(result.stderr || result.stdout).slice(-1200)}`, ok: false, mode: 'qa' });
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
  const intl = leads.filter(l => l.market === 'intl');
  const freelance = leads.filter(l => l.source === 'workana' || l.source === 'upwork');
  const ranked = [...leads].sort((a, b) => (b.score || 0) - (a.score || 0));

  const md = [
    `# Relatório Diário ZHEP DEV — ${dateStr}`,
    '',
    '## Resumo Comercial (ZHEP Hunter)',
    `- **Total de leads:** ${leads.length} (${leads.length - intl.length} Brasil · ${intl.length} Internacional)`,
    `- **Aguardando aprovação do Pedro:** ${pending.length}`,
    `- **Abordagens aprovadas:** ${approved.length}`,
    `- **Vagas Workana / Upwork (human-in-the-loop):** ${freelance.length}`,
    `- **Portfólio oficial:** ${getPortfolioUrl()}`,
    `- **Alertas registrados:** ${(db.notifications || []).length}`,
    '',
    '## Top Oportunidades (por potencial)',
    ...ranked.slice(0, 8).map(l => `- **${l.name}** (${l.score}/100) · ${l.market === 'intl' ? 'Internacional (EN)' : 'Brasil (PT)'} · Status: ${l.status}`),
    '',
    `> Gerado automaticamente pelo agente Scribe em ${new Date().toISOString()}.`
  ].join('\n');

  await writeFile(filePath, md, 'utf8');
  const relPath = `docs/relatorio-${dateStr}.md`;
  pushLog('scribe', 'success', `Relatório salvo em ${relPath}.`);
  saveAgentOutput('scribe', { title: `Relatório diário (${relPath})`, text: md, ok: true, mode: 'report' });
  setAgentRuntime('scribe', 'idle', `Último relatório: ${relPath}`);
  return { ok: true, file: relPath, summary: `Relatório salvo em ${relPath}.`, content: md };
}
