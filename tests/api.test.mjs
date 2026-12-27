import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { matchPortfolioCase } from '../lib/portfolio.mjs';

let tmpDir;
let dbPath;
let serverProcess;
let fixtureServer;
let baseUrl;
let fixtureBaseUrl;
const paperclipMock = { companies: [], agentsByCompany: new Map(), issues: [] };

async function api(urlPath, options = {}) {
  const response = await fetch(`${baseUrl}${urlPath}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data };
}

test.before(async () => {
  tmpDir = await mkdtemp(path.join(os.tmpdir(), 'zhep-suite-'));
  dbPath = path.join(tmpDir, 'zhep-test.json');
  const codexHomeDir = path.join(tmpDir, '.codex');
  await writeFile(path.join(tmpDir, 'codex-auth-marker'), 'ok', 'utf8');
  const fakeCodexPath = path.join(tmpDir, 'fake-codex.mjs');
  const fakeCodexCode = `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
if (args.includes('--version')) {
  console.log('codex-cli 0.99.0-test');
  process.exit(0);
}
if (args[0] !== 'exec') {
  console.error('unexpected subcommand: ' + args[0]);
  process.exit(2);
}
if (!args.includes('--skip-git-repo-check') || !args.includes('-')) {
  console.error('missing --skip-git-repo-check or stdin marker -');
  process.exit(2);
}
// Garante que nenhuma palavra extra vazou como argumento posicional (bug original do Windows)
const knownFlags = new Set(['exec', '--skip-git-repo-check', '--sandbox', '-o', '-']);
const extra = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--sandbox' || args[i] === '-o') { i++; continue; }
  if (!knownFlags.has(args[i])) extra.push(args[i]);
}
if (extra.length > 0) {
  console.error("error: unexpected argument '" + extra[0] + "' found");
  process.exit(2);
}
let stdinData = '';
for await (const chunk of process.stdin) stdinData += chunk.toString('utf8');
const outIdx = args.indexOf('-o');
const outPath = outIdx >= 0 ? args[outIdx + 1] : '';
const replyText = stdinData.includes('CODEX_ZHEP_OK')
  ? 'CODEX_ZHEP_OK'
  : 'MOCK_CODEX_REPLY: recebido ' + stdinData.trim().split(/\\r?\\n/).pop();
if (outPath) writeFileSync(outPath, replyText, 'utf8');
process.stderr.write('Analisando repositório ZHEP...\\n');
console.log(replyText);
`;
  await writeFile(fakeCodexPath, fakeCodexCode, 'utf8');
  await chmod(fakeCodexPath, 0o755);

  const port = 5123;
  baseUrl = `http://localhost:${port}`;

  // Servidor HTTP local de teste para validar auditoria técnica, OpenStreetMap grátis, ntfy e Paperclip sem depender da internet
  fixtureServer = createServer(async (req, res) => {
    let rawBody = '';
    for await (const chunk of req) rawBody += chunk;
    const jsonBody = rawBody ? (() => { try { return JSON.parse(rawBody); } catch { return {}; } })() : {};

    if (req.url === '/bad-site') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>Oficina Antiga</title></head><body><h1>Bem-vindo</h1></body></html>');
      return;
    }
    if (req.url === '/good-site') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Site Moderno</title></head><body><a href="https://wa.me/5547999999999">WhatsApp</a></body></html>');
      return;
    }
    if (req.url?.startsWith('/search?')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      if (req.url.includes('viewbox=')) {
        res.end(JSON.stringify([
          {
            osm_type: 'node',
            osm_id: 991001,
            name: 'Auto Elétrica Xande',
            lat: '-26.905',
            lon: '-48.661',
            address: { road: 'Rua Blumenau', house_number: '410', suburb: 'Barra do Rio', city: 'Itajaí' },
            extratags: { phone: '+55 47 99997-5770' }
          }
        ]));
      } else {
        res.end(JSON.stringify([{ display_name: 'Itajaí, SC, Brasil', boundingbox: ['-27.09', '-26.83', '-48.86', '-48.62'] }]));
      }
      return;
    }
    if (req.method === 'POST' && req.url === '/zhep-test-topic') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'ntfy-ok' }));
      return;
    }
    // Mock Paperclip REST API (/api/health, /api/companies, /api/companies/:id/agents, /api/companies/:id/issues)
    if (req.method === 'GET' && req.url === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.method === 'GET' && req.url === '/api/companies') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(paperclipMock.companies));
      return;
    }
    if (req.method === 'POST' && req.url === '/api/companies') {
      const company = { id: `comp-${paperclipMock.companies.length + 1}`, name: jsonBody.name || 'ZHEP DEV', issuePrefix: jsonBody.issuePrefix || 'ZHEP' };
      paperclipMock.companies.push(company);
      paperclipMock.agentsByCompany.set(company.id, []);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(company));
      return;
    }
    const pcAgentsMatch = req.url?.match(/^\/api\/companies\/([^/]+)\/agents$/);
    if (pcAgentsMatch) {
      const list = paperclipMock.agentsByCompany.get(pcAgentsMatch[1]) || [];
      if (req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(list));
        return;
      }
      if (req.method === 'POST') {
        const ag = { id: `ag-${list.length + 1}`, name: jsonBody.name, status: 'idle', adapterType: jsonBody.adapterType };
        list.push(ag);
        paperclipMock.agentsByCompany.set(pcAgentsMatch[1], list);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(ag));
        return;
      }
    }
    const pcIssuesMatch = req.url?.match(/^\/api\/companies\/([^/]+)\/issues$/);
    if (pcIssuesMatch && req.method === 'POST') {
      const issue = { id: `iss-${paperclipMock.issues.length + 1}`, ...jsonBody };
      paperclipMock.issues.push(issue);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(issue));
      return;
    }
    res.writeHead(404);
    res.end('Not Found');
  });
  await new Promise(resolve => fixtureServer.listen(0, '127.0.0.1', resolve));
  const fixtureAddr = fixtureServer.address();
  fixtureBaseUrl = `http://127.0.0.1:${fixtureAddr.port}`;

  await writeFile(path.join(tmpDir, 'auth.json'), '{"ok":true}', 'utf8');

  serverProcess = spawn('node', ['--env-file-if-exists=.env', 'server.mjs'], {
    env: {
      ...process.env,
      PORT: String(port),
      ZHEP_DB_FILE: dbPath,
      GOOGLE_MAPS_API_KEY: '',
      ZHEP_PORTFOLIO_URL: '',
      PAPERCLIP_URL: fixtureBaseUrl,
      CODEX_HOME: tmpDir,
      ZHEP_CODEX_BIN: fakeCodexPath,
      ZHEP_OFFLINE_CHECK: '1',
      OSM_NOMINATIM_URL: fixtureBaseUrl,
      NTFY_SERVER: fixtureBaseUrl
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout ao iniciar server.mjs')), 5000);
    serverProcess.stdout.on('data', chunk => {
      if (chunk.toString().includes(String(port))) {
        clearTimeout(timer);
        resolve();
      }
    });
    serverProcess.on('exit', code => reject(new Error(`server.mjs encerrou cedo com código ${code}`)));
  });
});

test.after(async () => {
  if (serverProcess) serverProcess.kill();
  if (fixtureServer) await new Promise(resolve => fixtureServer.close(resolve));
  if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
});

test('GET /api/health, /api/system/update-status, /api/system/connections e /api/portfolio retornam versão 0.7.0', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.version, '0.7.0');

  const upd = await api('/api/system/update-status');
  assert.equal(upd.status, 200);
  assert.equal(upd.data.ok, true);
  assert.equal(upd.data.currentVersion, '0.7.0');

  const conn = await api('/api/system/connections');
  assert.equal(conn.status, 200);
  assert.equal(conn.data.ok, true);
  assert.equal(conn.data.freeCapture.connected, true);
  assert.equal(conn.data.codex.connected, true);
  assert.equal(conn.data.paperclip.connected, true);
  assert.equal(conn.data.paperclip.provisioned, false);
  assert.ok(Array.isArray(conn.data.setupChecklist) && conn.data.setupChecklist.length >= 5);

  const envSave = await api('/api/system/env', {
    method: 'POST',
    body: JSON.stringify({ WHATSAPP_TEMPLATE_NAME: 'zhep_teste_tpl' })
  });
  assert.equal(envSave.status, 200);
  assert.deepEqual(envSave.data.saved, ['WHATSAPP_TEMPLATE_NAME']);

  const portfolio = await api('/api/portfolio');
  assert.equal(portfolio.status, 200);
  assert.equal(portfolio.data.length, 5);
  assert.deepEqual(
    portfolio.data.map(c => c.name),
    ['Amaral Auto & Náutica', 'BIOVIA', 'Tamarrado Shop', 'PIBIC Check', 'CEAG']
  );
});

test('matchPortfolioCase associa corretamente todos os 5 segmentos', () => {
  assert.equal(matchPortfolioCase({ niche: 'Oficina mecânica diesel' }).caseName, 'Amaral Auto & Náutica');
  assert.equal(matchPortfolioCase({ niche: 'Engenharia industrial e obras' }).caseName, 'BIOVIA');
  assert.equal(matchPortfolioCase({ niche: 'Loja de roupas e comércio local' }).caseName, 'Tamarrado Shop');
  assert.equal(matchPortfolioCase({ niche: 'Evento acadêmico com check-in e credenciamento' }).caseName, 'PIBIC Check');
  assert.equal(matchPortfolioCase({ niche: 'Clínica com atendimento automatizado no WhatsApp' }).caseName, 'CEAG');
});

test('POST /api/leads valida entrada e cria lead com pontuação e case automáticos', async () => {
  const invalid = await api('/api/leads', { method: 'POST', body: JSON.stringify({ location: 'Itajaí' }) });
  assert.equal(invalid.status, 422);

  const badJson = await fetch(`${baseUrl}/api/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{quebrado'
  });
  assert.equal(badJson.status, 400);

  const created = await api('/api/leads', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Construtora Atlântico Engenharia',
      location: 'Itajaí · 6 km',
      reason: 'Sem site próprio e sem funil de orçamento.',
      evidence: ['Não foi identificado um domínio próprio.']
    })
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.status, 'Novo');
  assert.equal(created.data.alerta_enviado_em, null);
  assert.equal(created.data.portfolioCase, 'BIOVIA');

  const fetched = await api(`/api/leads/${created.data.id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.data.name, 'Construtora Atlântico Engenharia');
});

test('Trava de idempotência impede alertas duplicados ao editar ou reaprovar leads', async () => {
  const { data: lead } = await api('/api/leads', {
    method: 'POST',
    body: JSON.stringify({ name: 'Oficina Idempotência Teste', location: 'Itajaí' })
  });

  const beforeCount = (await api('/api/notifications')).data.length;

  // 1ª aprovação -> deve gerar exatamente 1 alerta e preencher alerta_enviado_em
  const approved = await api(`/api/leads/${lead.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Aprovado' })
  });
  assert.equal(approved.status, 200);
  assert.ok(approved.data.alerta_enviado_em);
  const firstStamp = approved.data.alerta_enviado_em;
  assert.equal((await api('/api/notifications')).data.length, beforeCount + 1);

  // Editar lead já aprovado -> 0 novos alertas
  const edited = await api(`/api/leads/${lead.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ message: 'Mensagem ajustada pelo Pedro.' })
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.alerta_enviado_em, firstStamp);
  assert.equal((await api('/api/notifications')).data.length, beforeCount + 1);

  // Voltar para Novo e aprovar de novo -> ainda 0 novos alertas
  await api(`/api/leads/${lead.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Novo' }) });
  await api(`/api/leads/${lead.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Aprovado' }) });
  assert.equal((await api('/api/notifications')).data.length, beforeCount + 1);

  // Aprovações concorrentes em um lead Novo -> exatamente 1 alerta
  const [r1, r2] = await Promise.all([
    api('/api/leads/lead-auto-prime', { method: 'PATCH', body: JSON.stringify({ status: 'Aprovado' }) }),
    api('/api/leads/lead-auto-prime', { method: 'PATCH', body: JSON.stringify({ status: 'Aprovado' }) })
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal((await api('/api/notifications')).data.length, beforeCount + 2);

  // Lead legado já aprovado sem alerta_enviado_em -> editar não dispara alerta
  const rawDb = JSON.parse(await readFile(dbPath, 'utf8'));
  const legacy = rawDb.leads.find(item => item.id === 'lead-garage-11');
  delete legacy.alerta_enviado_em;
  await writeFile(dbPath, JSON.stringify(rawDb, null, 2), 'utf8');

  await api('/api/leads/lead-garage-11', { method: 'PATCH', body: JSON.stringify({ message: 'Edição legada.' }) });
  assert.equal((await api('/api/notifications')).data.length, beforeCount + 2);
});

test('POST /api/audit executa filtro técnico determinístico (HTTP/HTTPS, mobile, CTA)', async () => {
  const noSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: '' }) });
  assert.equal(noSite.status, 200);
  assert.equal(noSite.data.hasWebsite, false);
  assert.equal(noSite.data.opportunityLevel, 'alta');

  const badSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: `${fixtureBaseUrl}/bad-site` }) });
  assert.equal(badSite.status, 200);
  assert.equal(badSite.data.https, false);
  assert.equal(badSite.data.mobileFriendly, false);
  assert.equal(badSite.data.hasWhatsAppCta, false);
  assert.equal(badSite.data.needsAiQualification, true);

  const goodSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: `${fixtureBaseUrl}/good-site` }) });
  assert.equal(goodSite.status, 200);
  assert.equal(goodSite.data.mobileFriendly, true);
  assert.equal(goodSite.data.hasWhatsAppCta, true);
});

test('POST /api/leads/intake qualifica empresa local com auditoria e vaga Workana em human-in-the-loop', async () => {
  const local = await api('/api/leads/intake', {
    method: 'POST',
    body: JSON.stringify({
      source: 'manual',
      name: 'Loja Centro Modas',
      niche: 'Comércio e loja',
      location: 'Itajaí · 1,5 km',
      website: `${fixtureBaseUrl}/bad-site`
    })
  });
  assert.equal(local.status, 201);
  assert.equal(local.data.portfolioCase, 'Tamarrado Shop');
  assert.equal(local.data.audit.mobileFriendly, false);
  assert.equal(local.data.status, 'Novo');
  assert.ok(local.data.message.includes('Tamarrado Shop'));

  const workana = await api('/api/leads/intake', {
    method: 'POST',
    body: JSON.stringify({
      source: 'workana',
      title: 'Sistema de credenciamento e check-in para congresso universitário',
      url: 'https://www.workana.com/job/exemplo-123',
      budget: 'R$ 3.500',
      description: 'Precisamos de inscrição online, QR Code para check-in e emissão de certificados.'
    })
  });
  assert.equal(workana.status, 201);
  assert.equal(workana.data.source, 'workana');
  assert.equal(workana.data.portfolioCase, 'PIBIC Check');
  assert.equal(workana.data.status, 'Novo');
  assert.ok(workana.data.message.includes('PIBIC Check'));
});

test('POST /api/capture/google-places exige GOOGLE_MAPS_API_KEY (sem scraping)', async () => {
  const res = await api('/api/capture/google-places', {
    method: 'POST',
    body: JSON.stringify({ query: 'oficina mecanica', location: 'Itajaí' })
  });
  assert.equal(res.status, 400);
  assert.match(res.data.error, /GOOGLE_MAPS_API_KEY/);
});

test('GET /api/office/state e GET /office entregam a camada Pixel Art desacoplada', async () => {
  const state = await api('/api/office/state');
  assert.equal(state.status, 200);
  assert.equal(state.data.agents.length, 5);
  assert.deepEqual(
    state.data.agents.map(a => a.name),
    ['Atlas', 'Hunter', 'Dev', 'Sentinel', 'Scribe']
  );
  const hunter = state.data.agents.find(a => a.id === 'hunter');
  assert.equal(hunter.state, 'waiting_approval');

  const htmlRes = await fetch(`${baseUrl}/office`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /ZHEP OFFICE/);
  assert.match(html, /officeCanvas/);

  const feed = await api('/api/office/cubicle-feed');
  assert.equal(feed.status, 200);
  assert.equal(feed.data.company, 'ZHEP DEV');
  assert.equal(feed.data.agents.length, 5);
  assert.equal(feed.data.agents.find(a => a.id === 'hunter').status, 'waiting');
});

test('POST /api/agents/hunter/run e /scribe/run executam ações reais e registram logs', async () => {
  const hunterRes = await api('/api/agents/hunter/run', { method: 'POST' });
  assert.equal(hunterRes.status, 200);
  assert.equal(hunterRes.data.ok, true);
  assert.ok(hunterRes.data.updated >= 3);

  const scribeRes = await api('/api/agents/scribe/run', { method: 'POST' });
  assert.equal(scribeRes.status, 200);
  assert.equal(scribeRes.data.ok, true);
  assert.match(scribeRes.data.file, /^docs\/relatorio-\d{4}-\d{2}-\d{2}\.md$/);

  const state = await api('/api/office/state');
  assert.ok(Array.isArray(state.data.logs) && state.data.logs.length >= 2);
});

test('Auto-cura repara caracteres corrompidos (U+FFFD e Windows-1252) preservando status e alerta_enviado_em', async () => {
  const rawDb = JSON.parse(await readFile(dbPath, 'utf8'));
  const diesel = rawDb.leads.find(item => item.id === 'lead-diesel-sul');
  diesel.name = 'Mec\uFFFDnica Diesel Sul';
  diesel.location = 'Itaja\uFFFD \uFFFD 5,8 km';
  diesel.status = 'Aprovado';
  diesel.alerta_enviado_em = '2026-12-01T10:00:00.000Z';
  delete diesel.portfolioCase;

  const garage = rawDb.leads.find(item => item.id === 'lead-garage-11');
  garage.message = 'Mensagem personalizada com pergunta válida?';

  await writeFile(dbPath, JSON.stringify(rawDb, null, 2), 'utf8');

  const leadsRes = await api('/api/leads');
  assert.equal(leadsRes.status, 200);
  const healedDiesel = leadsRes.data.find(item => item.id === 'lead-diesel-sul');
  assert.equal(healedDiesel.name, 'Mecânica Diesel Sul');
  assert.equal(healedDiesel.location, 'Itajaí · 5,8 km');
  assert.equal(healedDiesel.portfolioCase, 'Amaral Auto & Náutica');
  assert.equal(healedDiesel.status, 'Aprovado');
  assert.equal(healedDiesel.alerta_enviado_em, '2026-12-01T10:00:00.000Z');

  const healedGarage = leadsRes.data.find(item => item.id === 'lead-garage-11');
  assert.equal(healedGarage.message, 'Mensagem personalizada com pergunta válida?');

  // Testa também arquivo legado salvo em bytes Windows-1252 (Latin-1)
  const latin1Json = JSON.stringify(rawDb, null, 2).replace('Mec\uFFFDnica Diesel Sul', 'Mecânica Diesel Sul').replace('Itaja\uFFFD \uFFFD 5,8 km', 'Itajaí · 5,8 km');
  await writeFile(dbPath, Buffer.from(latin1Json, 'latin1'));

  const leadsWin1252 = await api('/api/leads');
  assert.equal(leadsWin1252.status, 200);
  const restored = leadsWin1252.data.find(item => item.id === 'lead-diesel-sul');
  assert.equal(restored.name, 'Mecânica Diesel Sul');
  assert.equal(restored.location, 'Itajaí · 5,8 km');
});

test('POST /api/capture/free capta empresas grátis (OpenStreetMap) e alerta grátis via ntfy funciona', async () => {
  const cap = await api('/api/capture/free', {
    method: 'POST',
    body: JSON.stringify({ query: 'oficina mecânica', location: 'Itajaí SC', limit: 5 })
  });
  assert.equal(cap.status, 201);
  assert.equal(cap.data.provider, 'openstreetmap');
  assert.equal(cap.data.createdCount, 1);
  assert.equal(cap.data.created[0].name, 'Auto Elétrica Xande');
  assert.equal(cap.data.created[0].phone, '+55 47 99997-5770');
  assert.equal(cap.data.created[0].portfolioCase, 'Amaral Auto & Náutica');

  // Segunda chamada deduplica corretamente
  const cap2 = await api('/api/capture/free', {
    method: 'POST',
    body: JSON.stringify({ query: 'oficina mecânica', location: 'Itajaí SC', limit: 5 })
  });
  assert.equal(cap2.status, 201);
  assert.equal(cap2.data.createdCount, 0);
  assert.equal(cap2.data.skippedCount, 1);

  // Alerta gratuito via ntfy.sh
  await api('/api/system/env', { method: 'POST', body: JSON.stringify({ NTFY_TOPIC: 'zhep-test-topic' }) });
  const alertRes = await api('/api/notifications/test', { method: 'POST' });
  assert.equal(alertRes.status, 200);
  assert.equal(alertRes.data.sent, true);
  assert.deepEqual(alertRes.data.channels, ['ntfy']);
});

test('POST /api/agents/run e /api/system/codex/test executam Codex via stdin sem quebra de argumentos e expõem resposta completa', async () => {
  const healthTest = await api('/api/system/codex/test', { method: 'POST' });
  assert.equal(healthTest.status, 200);
  assert.equal(healthTest.data.ok, true);
  assert.equal(healthTest.data.reply, 'CODEX_ZHEP_OK');

  const prompt = 'ajude a configurar "o que falta" no app com acentuação';
  const runDev = await api('/api/agents/run', {
    method: 'POST',
    body: JSON.stringify({ owner: 'dev', prompt })
  });
  assert.equal(runDev.status, 200);
  assert.equal(runDev.data.ok, true);
  assert.match(runDev.data.output, /MOCK_CODEX_REPLY/);
  assert.match(runDev.data.output, /acentuação/);

  const runAtlas = await api('/api/agents/run', {
    method: 'POST',
    body: JSON.stringify({ owner: 'atlas', prompt: 'planejar prioridades comerciais da semana' })
  });
  assert.equal(runAtlas.status, 200);
  assert.equal(runAtlas.data.ok, true);

  const office = await api('/api/office/state');
  assert.equal(office.status, 200);
  assert.equal(office.data.latestOutput.agentId, 'atlas');
  assert.ok(office.data.outputs.dev.text.includes('MOCK_CODEX_REPLY'));

  const resetRes = await api('/api/agents/reset', {
    method: 'POST',
    body: JSON.stringify({ agentId: 'all' })
  });
  assert.equal(resetRes.status, 200);
  assert.equal(resetRes.data.ok, true);

  // Limpa arquivos de tarefa temporários criados pelo teste
  for (const tid of [runDev.data.taskId, runAtlas.data.taskId]) {
    if (tid) await rm(path.join(process.cwd(), 'tasks', `${tid}.json`), { force: true });
  }
});

test('POST /api/system/paperclip/sync provisiona empresa ZHEP DEV + 5 agentes de forma idempotente', async () => {
  const first = await api('/api/system/paperclip/sync', { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(first.data.ok, true);
  assert.equal(first.data.createdCompany, true);
  assert.equal(first.data.totalAgents, 5);
  assert.deepEqual(first.data.createdAgents, ['Atlas', 'Hunter', 'Dev', 'Sentinel', 'Scribe']);

  const conn = await api('/api/system/connections');
  assert.equal(conn.status, 200);
  assert.equal(conn.data.paperclip.connected, true);
  assert.equal(conn.data.paperclip.provisioned, true);
  assert.equal(conn.data.paperclip.agentCount, 5);

  // Segunda chamada é idempotente (0 duplicados)
  const second = await api('/api/system/paperclip/sync', { method: 'POST' });
  assert.equal(second.status, 200);
  assert.equal(second.data.createdAgents.length, 0);
  assert.equal(second.data.totalAgents, 5);
});

test('Perfil da agência, DELETE /api/leads/:id e POST /api/leads/clear-demo funcionam corretamente', async () => {
  const prof = await api('/api/system/env', {
    method: 'POST',
    body: JSON.stringify({
      ZHEP_OWNER_NAME: 'Pedro',
      ZHEP_DEFAULT_CITY: 'Balneário Camboriú SC',
      ZHEP_PORTFOLIO_URL: 'https://zhep-dev.vercel.app'
    })
  });
  assert.equal(prof.status, 200);

  const created = await api('/api/leads/intake', {
    method: 'POST',
    body: JSON.stringify({
      source: 'manual',
      name: 'Clínica Teste Exclusão',
      niche: 'Clínica',
      phone: '47 99999-1234',
      runAudit: false
    })
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.phone, '47 99999-1234');
  assert.ok(created.data.message.includes('https://zhep-dev.vercel.app'));

  const del = await api(`/api/leads/${created.data.id}`, { method: 'DELETE' });
  assert.equal(del.status, 200);
  assert.equal(del.data.deletedId, created.data.id);

  const gone = await api(`/api/leads/${created.data.id}`);
  assert.equal(gone.status, 404);

  const cleared = await api('/api/leads/clear-demo', { method: 'POST' });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.removed, 3);
});
