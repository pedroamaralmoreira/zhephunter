// Integração real com o Paperclip (:3100):
// - Verifica saúde via /api/health e lê empresa/agentes via /api/companies + /api/companies/:id/agents
// - Auto-cria a empresa "ZHEP DEV" e os 5 agentes (Atlas, Hunter, Dev, Sentinel, Scribe) em 1 clique
// - Espelha tarefas despachadas no ZHEP Studio como issues no Paperclip (best-effort)

import { readFile } from 'node:fs/promises';
import path from 'node:path';

async function fetchJson(url, options = {}, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      },
      signal: controller.signal
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message, data: null };
  } finally {
    clearTimeout(timer);
  }
}

function extractList(payload, key) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload[key])) return payload[key];
  if (payload && Array.isArray(payload.items)) return payload.items;
  if (payload && Array.isArray(payload.data)) return payload.data;
  return [];
}

function pickZhepCompany(companies) {
  if (!companies.length) return null;
  return (
    companies.find(c => /zhep/i.test(String(c.name || ''))) ||
    companies.find(c => /zhep/i.test(String(c.issuePrefix || ''))) ||
    companies[0]
  );
}

export async function getPaperclipStatus(paperclipUrl = process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100') {
  const base = String(paperclipUrl || '').replace(/\/$/, '');
  if (!base) {
    return { connected: false, url: base, company: null, agents: [], companyCount: 0, agentCount: 0, provisioned: false };
  }

  const health = await fetchJson(`${base}/api/health`, {}, 900);
  const connected = health.ok || (health.status > 0 && health.status < 500);
  if (!connected) {
    return { connected: false, url: base, company: null, agents: [], companyCount: 0, agentCount: 0, provisioned: false };
  }

  const companiesRes = await fetchJson(`${base}/api/companies`, {}, 1400);
  const companies = companiesRes.ok ? extractList(companiesRes.data, 'companies') : [];
  const company = pickZhepCompany(companies);

  let agents = [];
  if (company?.id) {
    const agentsRes = await fetchJson(`${base}/api/companies/${encodeURIComponent(company.id)}/agents`, {}, 1400);
    if (agentsRes.ok) agents = extractList(agentsRes.data, 'agents');
  } else {
    // Fallback para eventuais versões/mocks que exponham /api/agents
    const legacy = await fetchJson(`${base}/api/agents`, {}, 900);
    if (legacy.ok) agents = extractList(legacy.data, 'agents');
  }

  return {
    connected: true,
    url: base,
    company: company ? { id: company.id, name: company.name, issuePrefix: company.issuePrefix || 'ZHEP' } : null,
    agents,
    companyCount: companies.length,
    agentCount: agents.length,
    provisioned: Boolean(company && agents.length >= 5)
  };
}

const PAPERCLIP_ROLE_MAP = {
  atlas: { role: 'ceo', title: 'Gerente de Operações (Atlas)' },
  hunter: { role: 'growth', title: 'Comercial & Prospecção (Hunter)' },
  dev: { role: 'engineer', title: 'Engenharia de Código (Dev)' },
  sentinel: { role: 'qa', title: 'QA, Testes & Revisão (Sentinel)' },
  scribe: { role: 'general', title: 'Documentação & Processos (Scribe)' }
};

export async function syncZhepTeamToPaperclip({
  paperclipUrl = process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100',
  rootDir
}) {
  const base = String(paperclipUrl || '').replace(/\/$/, '');
  const status = await getPaperclipStatus(base);
  if (!status.connected) {
    return {
      ok: false,
      message: 'Paperclip não está online na porta 3100. Clique primeiro em "Configurar / Iniciar" no Paperclip.'
    };
  }

  let company = status.company;
  let createdCompany = false;

  if (!company) {
    const createRes = await fetchJson(`${base}/api/companies`, {
      method: 'POST',
      body: JSON.stringify({
        name: 'ZHEP DEV',
        description: 'Agência ZHEP DEV — ZHEP Hunter (Comercial) e Engenharia de Produto',
        issuePrefix: 'ZHEP'
      })
    }, 4000);

    if (createRes.ok && createRes.data?.id) {
      company = { id: createRes.data.id, name: createRes.data.name || 'ZHEP DEV', issuePrefix: createRes.data.issuePrefix || 'ZHEP' };
      createdCompany = true;
    } else {
      // Fallback mínimo caso o Paperclip rejeite campos extras
      const minRes = await fetchJson(`${base}/api/companies`, {
        method: 'POST',
        body: JSON.stringify({ name: 'ZHEP DEV' })
      }, 4000);
      if (minRes.ok && minRes.data?.id) {
        company = { id: minRes.data.id, name: minRes.data.name || 'ZHEP DEV' };
        createdCompany = true;
      } else {
        return {
          ok: false,
          message: `Paperclip está online, mas não foi possível criar a empresa ZHEP DEV via API (HTTP ${minRes.status || createRes.status}). Abra o Paperclip em ${base} para concluir.`
        };
      }
    }
  }

  let rosterAgents = [];
  try {
    const raw = JSON.parse(await readFile(path.join(rootDir, 'agents', 'roster.json'), 'utf8'));
    rosterAgents = Array.isArray(raw.agents) ? raw.agents : [];
  } catch {}

  const existingRes = await fetchJson(`${base}/api/companies/${encodeURIComponent(company.id)}/agents`, {}, 3000);
  const existingAgents = existingRes.ok ? extractList(existingRes.data, 'agents') : [];
  const existingNames = new Set(existingAgents.map(a => String(a.name || '').toLowerCase().trim()));

  const createdAgents = [];
  const warnings = [];

  for (const member of rosterAgents) {
    const lowerName = String(member.name || '').toLowerCase().trim();
    if (!lowerName || existingNames.has(lowerName)) continue;

    const mapped = PAPERCLIP_ROLE_MAP[member.id] || { role: 'general', title: member.role || member.name };
    const fullPayload = {
      name: member.name,
      role: mapped.role,
      title: mapped.title,
      adapterType: 'codex_local',
      adapterConfig: {
        cwd: rootDir,
        env: process.platform === 'win32' ? { CODEX_HOME: process.env.CODEX_HOME || 'E:\\dev\\zhep\\.codex' } : {}
      }
    };

    let res = await fetchJson(`${base}/api/companies/${encodeURIComponent(company.id)}/agents`, {
      method: 'POST',
      body: JSON.stringify(fullPayload)
    }, 4000);

    if (!res.ok) {
      // Fallback para payload enxuto caso a versão do Paperclip use schema reduzido
      res = await fetchJson(`${base}/api/companies/${encodeURIComponent(company.id)}/agents`, {
        method: 'POST',
        body: JSON.stringify({ name: member.name, adapterType: 'codex_local' })
      }, 4000);
    }

    if (res.ok) {
      createdAgents.push(member.name);
      existingNames.add(lowerName);
    } else {
      warnings.push(`${member.name} (HTTP ${res.status})`);
    }
  }

  const totalNow = existingNames.size;
  const parts = [];
  if (createdCompany) parts.push('Empresa ZHEP DEV criada');
  if (createdAgents.length) parts.push(`${createdAgents.length} agente(s) adicionados (${createdAgents.join(', ')})`);
  if (!parts.length) parts.push(`Empresa ${company.name} já está sincronizada com ${totalNow} agente(s)`);
  if (warnings.length) parts.push(`avisos: ${warnings.join(', ')}`);

  return {
    ok: warnings.length < rosterAgents.length,
    company,
    createdCompany,
    createdAgents,
    totalAgents: totalNow,
    warnings,
    message: `${parts.join(' · ')}!`
  };
}

export async function mirrorTaskToPaperclip({
  paperclipUrl = process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100',
  title,
  description = '',
  owner = ''
}) {
  const status = await getPaperclipStatus(paperclipUrl);
  if (!status.connected || !status.company?.id) return { mirrored: false };

  const assignee = status.agents.find(a =>
    String(a.name || '').toLowerCase() === String(owner || '').toLowerCase()
  );

  const payload = {
    title: String(title || '').slice(0, 180),
    description: String(description || title || ''),
    status: 'todo',
    ...(assignee?.id ? { assigneeAgentId: assignee.id } : {})
  };

  const res = await fetchJson(
    `${status.url}/api/companies/${encodeURIComponent(status.company.id)}/issues`,
    { method: 'POST', body: JSON.stringify(payload) },
    2000
  );
  return { mirrored: res.ok, issue: res.ok ? res.data : null };
}
