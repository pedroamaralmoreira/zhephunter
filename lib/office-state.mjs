// Agregador desacoplado de estado dos agentes para a camada visual Pixel Art (ZHEP Office / Agent Pixels).
// Somente leitura: combina roster local, fila tasks/*.json, aprovações pendentes do ZHEP Hunter
// e (quando ativo) a API do Paperclip em PAPERCLIP_URL.

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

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
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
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

async function probePaperclip(paperclipUrl) {
  if (!paperclipUrl) return { connected: false, agents: [] };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);
  try {
    const response = await fetch(`${paperclipUrl.replace(/\/$/, '')}/api/agents`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) return { connected: false, agents: [] };
    const data = await response.json();
    const agents = Array.isArray(data) ? data : Array.isArray(data?.agents) ? data.agents : [];
    return { connected: true, agents };
  } catch {
    return { connected: false, agents: [] };
  } finally {
    clearTimeout(timer);
  }
}

export async function buildOfficeState({ rootDir, db, paperclipUrl = process.env.PAPERCLIP_URL || 'http://localhost:3100' }) {
  const roster = await readJsonSafe(path.join(rootDir, 'agents', 'roster.json'), {
    company: 'ZHEP DEV',
    humanApprover: { name: 'Pedro', approves: ['contracts', 'pricing', 'outreach_sending'] },
    agents: []
  });
  const tasks = await loadTasks(path.join(rootDir, 'tasks'));
  const paperclip = await probePaperclip(paperclipUrl);

  const pendingLeads = (db?.leads || []).filter(lead => lead.status === 'Novo');
  const approvedLeads = (db?.leads || []).filter(lead => lead.status === 'Aprovado');

  const agents = (roster.agents || []).map(member => {
    let state = 'idle';
    let currentTask = member.defaultTask || 'Aguardando próxima tarefa';
    let source = 'local';

    // 1. Estado vindo do Paperclip (quando rodando)
    const remote = paperclip.agents.find(a =>
      String(a.id || a.slug || a.name || '').toLowerCase() === member.id ||
      String(a.name || '').toLowerCase() === member.name.toLowerCase()
    );
    if (remote) {
      state = normalizeAgentState(remote.status || remote.state);
      if (remote.currentTask || remote.activeIssueTitle) {
        currentTask = remote.currentTask || remote.activeIssueTitle;
      }
      source = 'paperclip';
    }

    // 2. Estado vindo da fila híbrida tasks/*.json (Antigravity / Codex)
    const memberTasks = tasks.filter(t => String(t.owner || '').toLowerCase() === member.id && t.status !== 'done');
    for (const task of memberTasks) {
      const taskState = normalizeAgentState(task.status);
      if (STATE_PRIORITY[taskState] > STATE_PRIORITY[state]) {
        state = taskState;
        currentTask = task.title || task.summary || currentTask;
        source = source === 'paperclip' ? 'paperclip+tasks' : 'tasks';
      }
    }

    // 3. Regras operacionais do ZHEP Hunter: leads aguardando aprovação humana do Pedro
    if (member.id === 'hunter' && pendingLeads.length > 0 && STATE_PRIORITY.waiting_approval > STATE_PRIORITY[state]) {
      state = 'waiting_approval';
      currentTask = `${pendingLeads.length} lead(s) aguardando aprovação do Pedro`;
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
      url: paperclipUrl,
      connected: paperclip.connected
    },
    humanApprover: roster.humanApprover,
    metrics: {
      totalLeads: (db?.leads || []).length,
      pendingApprovalLeads: pendingLeads.length,
      approvedLeads: approvedLeads.length,
      openTasks: tasks.filter(t => t.status !== 'done').length
    },
    agents,
    tasks
  };
}
