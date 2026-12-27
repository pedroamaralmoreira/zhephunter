// Agregador desacoplado de estado dos agentes para o Escritório Pixel Art (ZHEP Office / Cubicle).
// Combina roster local, runtime ao vivo do agent-runner (com respostas completas), fila tasks/*.json,
// aprovações pendentes do ZHEP Hunter e (quando online) Paperclip (:3100) + Cubicle (:3200).

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { getAgentRuntimeSnapshot } from './agent-runner.mjs';
import { getPaperclipStatus } from './paperclip.mjs';

const VALID_STATES = new Set(['idle', 'working', 'reviewing', 'waiting_approval', 'error']);
const STATE_PRIORITY = { error: 5, waiting_approval: 4, working: 3, reviewing: 2, idle: 1 };

function normalizeAgentState(rawState) {
  const value = String(rawState || '').toLowerCase().trim();
  if (VALID_STATES.has(value)) return value;
  if (['running', 'active', 'in_progress', 'busy'].includes(value)) return 'working';
  if (['in_review', 'qa', 'testing'].includes(value)) return 'reviewing';
  if (['blocked', 'paused_budget', 'pending_approval', 'approval'].includes(value)) return 'waiting_approval';
  if (['failed', 'errored', 'crashed'].includes(value)) return 'error';
  return 'idle';
}

async function readJsonSafe(filePath, fallback = null) {
  try { return JSON.parse(await readFile(filePath, 'utf8')); }
  catch { return fallback; }
}

async function loadTasks(tasksDir) {
  try {
    const entries = await readdir(tasksDir, { withFileTypes: true });
    const tasks = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const parsed = await readJsonSafe(path.join(tasksDir, entry.name));
      if (parsed && parsed.id) tasks.push(parsed);
    }
    return tasks.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  } catch {
    return [];
  }
}

async function probeUrl(url) {
  if (!url) return { connected: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 700);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return { connected: res.ok || res.status < 500 };
  } catch {
    return { connected: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function buildOfficeState({
  rootDir,
  db,
  paperclipUrl = process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100',
  cubicleUrl = process.env.CUBICLE_URL || 'http://127.0.0.1:3200'
}) {
  const roster = await readJsonSafe(path.join(rootDir, 'agents', 'roster.json'), {
    company: 'ZHEP DEV',
    humanApprover: { name: process.env.ZHEP_OWNER_NAME || 'Pedro', approves: ['contracts', 'pricing', 'outreach_sending'] },
    agents: []
  });

  const [tasks, paperclipStatus, cubicleProbe] = await Promise.all([
    loadTasks(path.join(rootDir, 'tasks')),
    getPaperclipStatus(paperclipUrl),
    probeUrl(`${cubicleUrl.replace(/\/$/, '')}/`)
  ]);

  const paperclipAgents = Array.isArray(paperclipStatus.agents) ? paperclipStatus.agents : [];
  const runtime = getAgentRuntimeSnapshot();
  const pendingLeads = (db?.leads || []).filter(lead => lead.status === 'Novo');
  const approvedLeads = (db?.leads || []).filter(lead => lead.status === 'Aprovado');

  const agents = (roster.agents || []).map(member => {
    let state = 'idle';
    let currentTask = member.defaultTask || 'Aguardando próxima tarefa';
    let source = 'local';

    // 1. Estado ao vivo vindo do Paperclip (quando conectado e provisionado)
    const remote = paperclipAgents.find(a =>
      String(a.id || a.slug || a.name || '').toLowerCase() === member.id ||
      String(a.name || '').toLowerCase() === member.name.toLowerCase()
    );
    if (remote) {
      state = normalizeAgentState(remote.status || remote.state);
      if (remote.currentTask || remote.activeIssueTitle) currentTask = remote.currentTask || remote.activeIssueTitle;
      source = 'paperclip';
    }

    // 2. Estado vindo da fila híbrida tasks/*.json (apenas tarefas abertas)
    const memberTasks = tasks.filter(t => String(t.owner || '').toLowerCase() === member.id && t.status !== 'done');
    for (const task of memberTasks) {
      const taskState = normalizeAgentState(task.status);
      if (STATE_PRIORITY[taskState] > STATE_PRIORITY[state]) {
        state = taskState;
        currentTask = task.title || task.summary || currentTask;
        source = source === 'paperclip' ? 'paperclip+tasks' : 'tasks';
      }
    }

    // 3. Estado real do executor local (agent-runner tem prioridade para ações em andamento)
    const live = runtime.states[member.id];
    if (live) {
      state = normalizeAgentState(live.state);
      currentTask = live.currentTask || currentTask;
      source = 'live';
    } else if (member.id === 'hunter' && pendingLeads.length > 0 && STATE_PRIORITY.waiting_approval > STATE_PRIORITY[state]) {
      state = 'waiting_approval';
      currentTask = `${pendingLeads.length} lead(s) aguardando aprovação do ${process.env.ZHEP_OWNER_NAME || 'Pedro'}`;
    }

    return {
      id: member.id,
      name: member.name,
      role: member.role,
      department: member.department,
      engine: member.engine,
      color: member.color,
      state,
      currentTask,
      source
    };
  });

  return {
    company: roster.company || 'ZHEP DEV',
    updatedAt: new Date().toISOString(),
    paperclip: {
      url: paperclipStatus.url,
      connected: paperclipStatus.connected,
      company: paperclipStatus.company,
      agentCount: paperclipStatus.agentCount,
      provisioned: paperclipStatus.provisioned
    },
    cubicle: { url: cubicleUrl, connected: cubicleProbe.connected },
    humanApprover: roster.humanApprover,
    metrics: {
      totalLeads: (db?.leads || []).length,
      pendingApprovalLeads: pendingLeads.length,
      approvedLeads: approvedLeads.length,
      openTasks: tasks.filter(t => t.status !== 'done').length
    },
    agents,
    tasks,
    logs: runtime.logs,
    latestOutput: runtime.latestOutput,
    outputs: runtime.outputs
  };
}
