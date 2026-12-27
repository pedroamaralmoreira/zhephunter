import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile, writeFile, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { matchPortfolioCase, buildDraftMessage } from '../lib/portfolio.mjs';
import { detectMarketAndLanguage, isNonProspectBrand, isPotentialClient } from '../lib/capture.mjs';
import { resolveCountryProfile, formatSearchLocation } from '../lib/countries.mjs';
import { classifyPhoneNumber, getRecommendedChannel, buildChannelCopy } from '../lib/outreach-channels.mjs';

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

  // Servidor HTTP local de teste para validar auditoria técnica, OpenStreetMap grátis (BR + Internacional), ntfy e Paperclip sem depender da internet
  fixtureServer = createServer(async (req, res) => {
    let rawBody = '';
    for await (const chunk of req) rawBody += chunk;
    const jsonBody = rawBody ? (() => { try { return JSON.parse(rawBody); } catch { return {}; } })() : {};

    if (req.url === '/bad-site') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>Oficina Antiga</title></head><body><h1>Bem-vindo</h1></body></html>');
      return;
    }
    if (req.url === '/bad-site-contact') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>Classic Motors</title></head><body><h1>Classic Motors</h1><a href="https://wa.me/13055551234">Chat</a><a href="mailto:owner@miamiautorepair.io">Email</a></body></html>');
      return;
    }
    if (req.url === '/waf-site') {
      res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', 'cf-mitigated': 'challenge' });
      res.end('<html><head><title>Just a moment...</title></head><body>Checking your browser before accessing...</body></html>');
      return;
    }
    if (req.url === '/good-site') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Site Moderno</title></head><body><a href="https://wa.me/5547999999999">WhatsApp</a></body></html>');
      return;
    }
    if (req.url === '/active-site-no-cta') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Milobras</title></head><body><h1>Remodelação</h1></body></html>');
      return;
    }
    if (req.url?.startsWith('/search?')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      const parsedSearch = new URL(req.url, 'http://127.0.0.1');
      const viewbox = parsedSearch.searchParams.get('viewbox') || '';
      const qParam = (parsedSearch.searchParams.get('q') || '').toLowerCase();
      if (viewbox) {
        if (viewbox.includes('-80.32')) {
          res.end(JSON.stringify([
            { osm_type: 'node', osm_id: 880000, name: 'MVZ Zahnärzte Kirchditmold', lat: '51.31', lon: '9.45', address: { city: 'Kassel', country_code: 'de' }, extratags: {} },
            { osm_type: 'node', osm_id: 880001, name: 'Car Repair', lat: '25.77', lon: '-80.19', address: { city: 'Miami', country_code: 'us' }, extratags: {} },
            { osm_type: 'node', osm_id: 880002, name: "McDonald's", lat: '25.77', lon: '-80.20', address: { city: 'Miami', country_code: 'us' }, extratags: {} },
            { osm_type: 'node', osm_id: 880003, name: 'AutoZone', lat: '25.78', lon: '-80.21', address: { city: 'Miami', country_code: 'us' }, extratags: { brand: 'AutoZone' } },
            { osm_type: 'node', osm_id: 880004, name: 'WAF Protected Garage', lat: '25.78', lon: '-80.22', address: { city: 'Miami', country_code: 'us' }, extratags: { website: `${fixtureBaseUrl}/waf-site` } },
            {
              osm_type: 'node',
              osm_id: 880005,
              name: 'Brickell Family Auto',
              lat: '25.76',
              lon: '-80.19',
              address: { road: 'SW 8th St', house_number: '120', city: 'Miami', country_code: 'us' },
              extratags: { website: 'https://instagram.com/brickellfamilyauto', phone: '+1 305 555 0199' }
            },
            {
              osm_type: 'node',
              osm_id: 880006,
              name: 'Coral Gables Classic Motors',
              lat: '25.75',
              lon: '-80.25',
              address: { road: 'Miracle Mile', house_number: '45', city: 'Miami', country_code: 'us' },
              extratags: { website: `${fixtureBaseUrl}/bad-site-contact` }
            }
          ]));
        } else {
          res.end(JSON.stringify([
            {
              osm_type: 'node',
              osm_id: 990999,
              name: 'Museu da Gastronomia',
              type: 'museum',
              lat: '-26.903',
              lon: '-48.659',
              address: { road: 'Rua Central', city: 'Itajaí', country_code: 'br' },
              extratags: {}
            },
            {
              osm_type: 'node',
              osm_id: 991000,
              name: 'Banco do Brasil',
              type: 'bank',
              lat: '-26.904',
              lon: '-48.660',
              address: { road: 'Av. Marcos Konder', city: 'Itajaí', country_code: 'br' },
              extratags: { brand: 'Banco do Brasil' }
            },
            {
              osm_type: 'node',
              osm_id: 991001,
              name: 'Auto Elétrica Xande',
              lat: '-26.905',
              lon: '-48.661',
              address: { road: 'Rua Blumenau', house_number: '410', suburb: 'Barra do Rio', city: 'Itajaí', country_code: 'br' },
              extratags: { phone: '+55 47 99997-5770' }
            }
          ]));
        }
      } else if (qParam.includes('miami') || qParam.includes('usa')) {
        res.end(JSON.stringify([{ display_name: 'Miami, Florida, USA', boundingbox: ['25.70', '25.85', '-80.32', '-80.13'] }]));
      } else {
        res.end(JSON.stringify([{ display_name: 'Itajaí, SC, Brasil', boundingbox: ['-27.09', '-26.83', '-48.86', '-48.62'] }]));
      }
      return;
    }
    if (req.method === 'POST' && req.url === '/mock-google-places') {
      const key = req.headers['x-goog-api-key'] || '';
      if (key === 'quota-exhausted') {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Daily Maps Demo Key quota exceeded.' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      const tq = String(jsonBody.textQuery || '').toLowerCase();
      if (tq.includes('lisboa') || tq.includes('portugal')) {
        res.end(JSON.stringify({
          places: [
            {
              id: 'gp-lisboa-site-ativo',
              displayName: { text: 'Milobras Já Tem Site' },
              formattedAddress: 'Estr. de Paço de Arcos 66, 2735-308 Agualva-Cacém, Portugal',
              websiteUri: `${fixtureBaseUrl}/active-site-no-cta`,
              internationalPhoneNumber: '+351 21 242 8080',
              rating: 4.8,
              userRatingCount: 37
            },
            {
              id: 'gp-leaked-br',
              displayName: { text: 'Maxxial Engenharia Brasil' },
              formattedAddress: 'R. São Carlos, 95 - Santa Mônica, Florianópolis - SC, 88035-420, Brazil',
              rating: 4.9,
              userRatingCount: 22
            },
            {
              id: 'gp-lisboa-1',
              displayName: { text: 'Oficina Tejo Auto' },
              formattedAddress: 'Av. Almirante Reis 80, Lisboa, Portugal',
              internationalPhoneNumber: '+351 912 345 678',
              rating: 4.8,
              userRatingCount: 61,
              googleMapsUri: 'https://maps.google.com/?cid=351000111'
            }
          ]
        }));
        return;
      }
      if (tq.includes('madrid') || tq.includes('spain')) {
        res.end(JSON.stringify({
          places: [{
            id: 'gp-madrid-1',
            displayName: { text: 'Talleres Chamberí Motor' },
            formattedAddress: 'Calle de Bravo Murillo 55, Madrid, Spain',
            internationalPhoneNumber: '+34 612 345 678',
            rating: 4.7,
            userRatingCount: 83,
            googleMapsUri: 'https://maps.google.com/?cid=340000222'
          }]
        }));
        return;
      }
      res.end(JSON.stringify({
        places: [
          { id: 'gp-mc', displayName: { text: "McDonald's" }, formattedAddress: 'Av. Brasil, Itajaí', rating: 4.1, userRatingCount: 500 },
          {
            id: 'gp-oficina-1',
            displayName: { text: 'Oficina Central Itajaí' },
            formattedAddress: 'Rua Heitor Liberato, 800 - Itajaí, SC',
            internationalPhoneNumber: '+55 47 99888-7766',
            rating: 4.9,
            userRatingCount: 94,
            googleMapsUri: 'https://maps.google.com/?cid=111222333'
          }
        ]
      }));
      return;
    }
    if (req.method === 'POST' && req.url === '/mock-serper-maps') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      const qLower = String(jsonBody.q || '').toLowerCase();
      if (qLower.includes('paris') || jsonBody.gl === 'fr') {
        res.end(JSON.stringify({
          places: [{
            cid: '3300998877',
            title: 'Garage Montmartre Auto',
            address: '18 Rue Ordener, Paris, France',
            phoneNumber: '+33 1 42 55 01 99',
            rating: 4.6,
            ratingCount: 74,
            type: 'Garage automobile'
          }]
        }));
        return;
      }
      res.end(JSON.stringify({
        places: [
          {
            cid: '9988776655',
            title: 'Sunset Auto Works',
            address: '1420 Coral Way, Miami, FL',
            phoneNumber: '+1 305-555-0144',
            website: `https://www.google.com/goto?url=${encodeURIComponent(`${fixtureBaseUrl}/bad-site-contact`)}`,
            rating: 4.8,
            ratingCount: 142,
            type: 'Auto repair shop'
          }
        ]
      }));
      return;
    }
    if (req.method === 'POST' && req.url === '/mock-serper-search') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        organic: [
          {
            title: 'Maxxial Engenharia (@maxxialengenharia) · Instagram',
            link: 'https://www.instagram.com/maxxialengenharia/',
            snippet: 'Construção e reformas em Feira de Santana. Orçamentos: contato@maxxialengenharia.com.br'
          },
          {
            title: 'Maxxial Engenharia - Facebook',
            link: 'https://www.facebook.com/maxxialengenharia',
            snippet: 'Fale conosco no WhatsApp wa.me/5575998887766'
          },
          {
            title: 'Maxxial Engenharia | LinkedIn',
            link: 'https://www.linkedin.com/company/maxxial-engenharia',
            snippet: 'Engenharia e reformas.'
          }
        ]
      }));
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
      SERPER_API_KEY: '',
      GOOGLE_PLACES_API_URL: `${fixtureBaseUrl}/mock-google-places`,
      SERPER_API_URL: `${fixtureBaseUrl}/mock-serper-maps`,
      SERPER_SEARCH_API_URL: `${fixtureBaseUrl}/mock-serper-search`,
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

test('GET /api/health, /api/system/update-status, /api/system/connections e /api/portfolio retornam versão 0.9.4', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.version, '0.9.4');

  const upd = await api('/api/system/update-status');
  assert.equal(upd.status, 200);
  assert.equal(upd.data.ok, true);
  assert.equal(upd.data.currentVersion, '0.9.4');

  const conn = await api('/api/system/connections');
  assert.equal(conn.status, 200);
  assert.equal(conn.data.ok, true);
  assert.equal(conn.data.freeCapture.connected, true);
  assert.equal(conn.data.codex.connected, true);
  assert.equal(conn.data.paperclip.connected, true);
  assert.equal(conn.data.paperclip.provisioned, false);
  assert.equal(conn.data.profile.portfolioUrl, 'https://zhep-dev.vercel.app');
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

test('matchPortfolioCase e filtros determinísticos de mercado e potenciais clientes funcionam corretamente', () => {
  assert.equal(matchPortfolioCase({ niche: 'Oficina mecânica diesel' }).caseName, 'Amaral Auto & Náutica');
  assert.equal(matchPortfolioCase({ niche: 'Engenharia industrial e obras' }).caseName, 'BIOVIA');
  assert.equal(matchPortfolioCase({ niche: 'Loja de roupas e comércio local' }).caseName, 'Tamarrado Shop');
  assert.equal(matchPortfolioCase({ niche: 'Evento acadêmico com check-in e credenciamento' }).caseName, 'PIBIC Check');
  assert.equal(matchPortfolioCase({ niche: 'Clínica com atendimento automatizado no WhatsApp' }).caseName, 'CEAG');

  assert.deepEqual(detectMarketAndLanguage('Itajaí SC'), { market: 'br', lang: 'pt' });
  assert.deepEqual(detectMarketAndLanguage('Miami, USA'), { market: 'intl', lang: 'en' });
  assert.deepEqual(detectMarketAndLanguage('London, UK'), { market: 'intl', lang: 'en' });
  assert.deepEqual(detectMarketAndLanguage('Lisboa, Portugal'), { market: 'intl', lang: 'pt' });

  assert.equal(isNonProspectBrand('Car Repair').blocked, true);
  assert.equal(isNonProspectBrand("McDonald's").blocked, true);
  assert.equal(isNonProspectBrand('BMW Dealership Miami').blocked, true);
  assert.equal(isNonProspectBrand('Brickell Family Auto').blocked, false);

  assert.equal(isPotentialClient({ hasWebsite: true, reachable: true, https: true, mobileFriendly: true, hasWhatsAppCta: true, issueCount: 0, qualified: false, rejectReason: 'modern_site_already_optimized' }).qualified, false);
  assert.equal(isPotentialClient({ hasWebsite: false, opportunityType: 'social_only', qualified: true, issueCount: 4 }).qualified, true);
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

test('POST /api/audit executa filtro técnico determinístico (HTTP/HTTPS, mobile, CTA, social-only, WAF e extração de contato)', async () => {
  const noSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: '' }) });
  assert.equal(noSite.status, 200);
  assert.equal(noSite.data.hasWebsite, false);
  assert.equal(noSite.data.opportunityLevel, 'alta');

  const socialOnly = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: 'https://instagram.com/oficinalocal' }) });
  assert.equal(socialOnly.status, 200);
  assert.equal(socialOnly.data.hasWebsite, false);
  assert.equal(socialOnly.data.opportunityType, 'social_only');
  assert.equal(socialOnly.data.qualified, true);

  const govSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: 'https://prefeitura.itajai.sc.gov.br' }) });
  assert.equal(govSite.status, 200);
  assert.equal(govSite.data.qualified, false);
  assert.equal(govSite.data.rejectReason, 'public_domain');

  const wafSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: `${fixtureBaseUrl}/waf-site` }) });
  assert.equal(wafSite.status, 200);
  assert.equal(wafSite.data.qualified, false);
  assert.equal(wafSite.data.rejectReason, 'bot_protected_site');

  const badSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: `${fixtureBaseUrl}/bad-site-contact` }) });
  assert.equal(badSite.status, 200);
  assert.equal(badSite.data.https, false);
  assert.equal(badSite.data.mobileFriendly, false);
  assert.equal(badSite.data.detectedPhone, '+13055551234');
  assert.equal(badSite.data.detectedEmail, 'owner@miamiautorepair.io');
  assert.equal(badSite.data.needsAiQualification, true);

  const goodSite = await api('/api/audit', { method: 'POST', body: JSON.stringify({ website: `${fixtureBaseUrl}/good-site` }) });
  assert.equal(goodSite.status, 200);
  assert.equal(goodSite.data.mobileFriendly, true);
  assert.equal(goodSite.data.hasWhatsAppCta, true);
});

test('POST /api/leads/intake mostra apenas o portfólio oficial ZHEP DEV (BR, Workana e Upwork em inglês)', async () => {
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
  assert.equal(local.data.audit.mobileFriendly, false);
  assert.equal(local.data.status, 'Novo');
  assert.ok(local.data.message.includes('https://zhep-dev.vercel.app'));
  assert.ok(!local.data.message.includes('Tamarrado Shop'));
  assert.ok(local.data.googleMapsUrl.includes('google.com/maps/search'));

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
  assert.equal(workana.data.status, 'Novo');
  assert.ok(workana.data.message.includes('https://zhep-dev.vercel.app'));
  assert.ok(!workana.data.message.includes('PIBIC Check'));
  assert.ok(!workana.data.message.includes('human-in-the-loop'));

  const upwork = await api('/api/leads/intake', {
    method: 'POST',
    body: JSON.stringify({
      source: 'upwork',
      title: 'Landing page + quote automation for dental clinic in Austin',
      url: 'https://www.upwork.com/jobs/example-456',
      budget: '$1,800',
      description: 'Need a fast modern website with booking CTA for a US dental practice.'
    })
  });
  assert.equal(upwork.status, 201);
  assert.equal(upwork.data.market, 'intl');
  assert.equal(upwork.data.lang, 'en');
  assert.ok(upwork.data.message.includes('Hi! I reviewed "Landing page'));
  assert.ok(upwork.data.message.includes('https://zhep-dev.vercel.app'));
  assert.ok(!upwork.data.message.includes('human-in-the-loop'));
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
  delete diesel.googleMapsUrl;
  delete diesel.market;

  const garage = rawDb.leads.find(item => item.id === 'lead-garage-11');
  garage.message = 'Mensagem personalizada com pergunta válida?';

  await writeFile(dbPath, JSON.stringify(rawDb, null, 2), 'utf8');

  const leadsRes = await api('/api/leads');
  assert.equal(leadsRes.status, 200);
  const healedDiesel = leadsRes.data.find(item => item.id === 'lead-diesel-sul');
  assert.equal(healedDiesel.name, 'Mecânica Diesel Sul');
  assert.equal(healedDiesel.location, 'Itajaí · 5,8 km');
  assert.equal(healedDiesel.market, 'br');
  assert.ok(healedDiesel.googleMapsUrl.includes('google.com/maps/search'));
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

test('POST /api/capture/free filtra apenas potenciais clientes (Brasil + Internacional), extrai contatos e envia alerta ntfy', async () => {
  const cap = await api('/api/capture/free', {
    method: 'POST',
    body: JSON.stringify({ query: 'oficina mecânica', location: 'Itajaí SC', limit: 5, onlyPotentials: true })
  });
  assert.equal(cap.status, 201);
  assert.equal(cap.data.provider, 'openstreetmap');
  assert.equal(cap.data.market, 'br');
  assert.equal(cap.data.createdCount, 1);
  assert.ok(cap.data.rejectedNonPotentialCount >= 1);
  assert.equal(cap.data.created[0].name, 'Auto Elétrica Xande');
  assert.equal(cap.data.created[0].phone, '+55 47 99997-5770');
  assert.ok(cap.data.created[0].googleMapsUrl.includes('google.com/maps/search'));
  assert.ok(cap.data.created[0].message.includes('https://zhep-dev.vercel.app'));
  assert.ok(!cap.data.created[0].message.includes('Amaral Auto'));

  // Segunda chamada deduplica corretamente
  const cap2 = await api('/api/capture/free', {
    method: 'POST',
    body: JSON.stringify({ query: 'oficina mecânica', location: 'Itajaí SC', limit: 5 })
  });
  assert.equal(cap2.status, 201);
  assert.equal(cap2.data.createdCount, 0);
  assert.equal(cap2.data.skippedCount, 1);

  // Captação Internacional (Miami, USA): padrão onlyWithoutWebsite=true aceita só quem NÃO tem site próprio (Brickell = só Instagram) e descarta quem já tem site!
  const capIntlStrict = await api('/api/capture/free', {
    method: 'POST',
    body: JSON.stringify({ query: 'auto repair', location: 'Miami, USA', market: 'intl', limit: 10, onlyPotentials: true })
  });
  assert.equal(capIntlStrict.status, 201);
  assert.equal(capIntlStrict.data.market, 'intl');
  assert.equal(capIntlStrict.data.lang, 'en');
  assert.equal(capIntlStrict.data.onlyWithoutWebsite, true);
  assert.equal(capIntlStrict.data.createdCount, 1);
  assert.ok(capIntlStrict.data.rejectedNonPotentialCount >= 5);

  const brickell = capIntlStrict.data.created.find(l => l.name === 'Brickell Family Auto');
  assert.ok(brickell);
  assert.equal(brickell.market, 'intl');
  assert.equal(brickell.lang, 'en');
  assert.equal(brickell.audit.hasWebsite, false);
  assert.equal(brickell.audit.opportunityType, 'social_only');
  assert.ok(brickell.message.includes('Hi Brickell Family Auto team!'));
  assert.ok(brickell.message.includes('https://zhep-dev.vercel.app'));
  assert.ok(brickell.googleMapsUrl.includes('google.com/maps/search'));

  // Modo opcional onlyWithoutWebsite=false também aceita sites sem HTTPS/sem mobile e extrai contato da página
  const capIntlWeak = await api('/api/capture/free', {
    method: 'POST',
    body: JSON.stringify({ query: 'auto repair', location: 'Miami, USA', market: 'intl', limit: 10, onlyPotentials: true, onlyWithoutWebsite: false })
  });
  assert.equal(capIntlWeak.status, 201);
  assert.equal(capIntlWeak.data.createdCount, 1);
  const classic = capIntlWeak.data.created.find(l => l.name === 'Coral Gables Classic Motors');
  assert.ok(classic);
  assert.equal(classic.phone, '+13055551234');
  assert.equal(classic.email, 'owner@miamiautorepair.io');
  assert.equal(classic.lang, 'en');

  // Alerta gratuito via ntfy.sh
  await api('/api/system/env', { method: 'POST', body: JSON.stringify({ NTFY_TOPIC: 'zhep-test-topic' }) });
  const alertRes = await api('/api/notifications/test', { method: 'POST' });
  assert.equal(alertRes.status, 200);
  assert.equal(alertRes.data.sent, true);
  assert.deepEqual(alertRes.data.channels, ['ntfy']);

  // Remove leads de teste captados para o teste do Modo Noturno validar captação nova
  for (const lead of [...cap.data.created, ...capIntlStrict.data.created, ...capIntlWeak.data.created]) {
    await api(`/api/leads/${lead.id}`, { method: 'DELETE' });
  }
});

test('POST /api/overnight/start e GET /api/overnight/status executam Modo Noturno (BR + Intl + curadoria Codex + relatório + alerta único)', async () => {
  const beforeNotifs = (await api('/api/notifications')).data.length;
  const run = await api('/api/overnight/start', {
    method: 'POST',
    body: JSON.stringify({
      async: false,
      skipQa: true,
      delayMs: 0,
      includeBr: true,
      includeIntl: true,
      brCity: 'Itajaí SC',
      intlCities: ['Miami, USA'],
      nichesBr: ['oficina mecânica'],
      nichesIntl: ['auto repair'],
      useCodexCuration: true
    })
  });
  assert.equal(run.status, 200);
  assert.equal(run.data.ok, true);
  assert.equal(run.data.status.phase, 'completed');
  assert.equal(run.data.status.stats.brCaptured, 1);
  assert.equal(run.data.status.stats.intlCaptured, 1);
  assert.ok(run.data.status.stats.rejectedNonPotentials >= 6);
  assert.equal(run.data.status.stats.codexUsed, true);
  assert.ok(run.data.status.reportMarkdown.includes('https://zhep-dev.vercel.app'));
  assert.ok(run.data.status.reportMarkdown.includes('MOCK_CODEX_REPLY'));
  assert.match(run.data.status.reportFile, /^docs\/relatorio-noturno-\d{4}-\d{2}-\d{2}\.md$/);

  const statusRes = await api('/api/overnight/status');
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.phase, 'completed');
  assert.equal(statusRes.data.running, false);
  assert.equal(statusRes.data.capturedLeads.length, 2);

  // Garante que os títulos das entregas do Codex nunca vazam o prompt bruto gigante
  const officeAfter = await api('/api/office/state');
  assert.equal(officeAfter.data.outputs.hunter.title, 'Curadoria Comercial da Madrugada');
  assert.equal(officeAfter.data.outputs.atlas.title, 'Briefing Matinal do Sistema');

  const afterNotifs = (await api('/api/notifications')).data;
  assert.equal(afterNotifs.length, beforeNotifs + 1);
  assert.equal(afterNotifs[0].type, 'overnight_summary');

  // Limpa arquivos temporários de tarefa e relatório noturno criados pelo teste
  for (const tid of (run.data.status.taskIds || [])) {
    if (tid) await rm(path.join(process.cwd(), 'tasks', `${tid}.json`), { force: true });
  }
  if (run.data.status.reportFile) {
    await rm(path.join(process.cwd(), run.data.status.reportFile), { force: true });
  }
});

test('Auto-migração v0.9.0 limpa leads legados (Instagram como sem site e remove menções antigas de case)', async () => {
  const rawDb = JSON.parse(await readFile(dbPath, 'utf8'));
  rawDb.leads.unshift({
    id: 'lead-legacy-boteco',
    campaignId: 'camp-auto-itajai',
    name: 'Di Janela Boteco',
    location: 'Salvador · BA',
    source: 'openstreetmap',
    website: 'https://www.instagram.com/dijanela_gastronomia/',
    phone: '+55 71 99296-8700',
    status: 'Novo',
    score: 74,
    site: 74,
    system: 44,
    reason: 'Oportunidade de melhorar conversão.',
    evidence: ['Contato público identificado: +55 71 99296-8700.', 'Site acessível (HTTPS) em 189 ms.'],
    message: 'Olá, equipe da Di Janela Boteco! Analisei a presença digital de vocês e notei um ponto objetivo: Contato público identificado: +55 71 99296-8700. Na ZHEP DEV desenvolvemos soluções sob medida para esse cenário (como o case CEAG (portfólio: https://zhep-dev.vercel.app/)).'
  });
  await writeFile(dbPath, JSON.stringify(rawDb, null, 2), 'utf8');

  const leadsRes = await api('/api/leads');
  assert.equal(leadsRes.status, 200);
  const migrated = leadsRes.data.find(l => l.id === 'lead-legacy-boteco');
  assert.ok(migrated);
  assert.equal(migrated.website, '');
  assert.equal(migrated.audit.hasWebsite, false);
  assert.equal(migrated.audit.opportunityType, 'social_only');
  assert.equal(migrated.audit.socialOnlyUrl, 'https://www.instagram.com/dijanela_gastronomia/');
  assert.ok(!migrated.message.includes('como o case CEAG'));
  assert.ok(!migrated.message.includes('Contato público identificado'));
  assert.ok(migrated.message.includes('https://zhep-dev.vercel.app'));
  assert.ok(migrated.googleMapsUrl.includes('google.com/maps/search'));

  await api('/api/leads/lead-legacy-boteco', { method: 'DELETE' });
});

test('Controle pelo Celular: PIN de 6 dígitos, cookie HttpOnly, link mágico QR, QR SVG, rotação de PIN e ativos PWA', async () => {
  // Ativos PWA carregam corretamente
  for (const asset of ['/manifest.json', '/styles.css', '/icon.svg']) {
    const r = await fetch(`${baseUrl}${asset}`);
    assert.equal(r.status, 200, `asset ${asset} deve retornar 200`);
  }

  // Localhost entra automaticamente
  const localAuth = await api('/api/mobile/auth-status');
  assert.equal(localAuth.status, 200);
  assert.equal(localAuth.data.authenticated, true);
  assert.equal(localAuth.data.isLocal, true);

  // Status móvel gera PIN 6 dígitos válido
  const mobStatus = await api('/api/mobile/status');
  assert.equal(mobStatus.status, 200);
  assert.match(mobStatus.data.pin, /^\d{6}$/);
  const pin = mobStatus.data.pin;

  // Simula acesso externo (via Cloudflare Tunnel / proxy remoto) SEM autenticação -> deve bloquear API com 401
  const remoteHeaders = { 'X-Forwarded-For': '203.0.113.42', 'Content-Type': 'application/json' };
  const blockedLeads = await fetch(`${baseUrl}/api/leads`, { headers: remoteHeaders });
  assert.equal(blockedLeads.status, 401);

  const remoteAuthStatus = await fetch(`${baseUrl}/api/mobile/auth-status`, { headers: remoteHeaders }).then(r => r.json());
  assert.equal(remoteAuthStatus.authenticated, false);
  assert.equal(remoteAuthStatus.isLocal, false);

  // PIN errado retorna 401
  const badLogin = await fetch(`${baseUrl}/api/mobile/login`, {
    method: 'POST',
    headers: remoteHeaders,
    body: JSON.stringify({ pin: '000000' === pin ? '111111' : '000000' })
  });
  assert.equal(badLogin.status, 401);

  // PIN correto retorna 200 + Set-Cookie zhep_session
  const okLogin = await fetch(`${baseUrl}/api/mobile/login`, {
    method: 'POST',
    headers: remoteHeaders,
    body: JSON.stringify({ pin })
  });
  assert.equal(okLogin.status, 200);
  const setCookie = okLogin.headers.get('set-cookie') || '';
  assert.match(setCookie, /zhep_session=/);
  const cookiePair = setCookie.split(';')[0];

  // Com cookie válido, o celular consegue ler leads e controlar a API!
  const remoteLeads = await fetch(`${baseUrl}/api/leads`, {
    headers: { ...remoteHeaders, Cookie: cookiePair }
  });
  assert.equal(remoteLeads.status, 200);

  // Link mágico (?token=...) grava cookie e redireciona 302 para URL limpa
  const tokenMatch = cookiePair.match(/zhep_session=([^;]+)/);
  const magicRes = await fetch(`${baseUrl}/?token=${tokenMatch[1]}`, {
    headers: { 'X-Forwarded-For': '203.0.113.42' },
    redirect: 'manual'
  });
  assert.equal(magicRes.status, 302);
  assert.equal(magicRes.headers.get('location'), '/');
  assert.match(magicRes.headers.get('set-cookie') || '', /zhep_session=/);

  // Rotacionar PIN invalida sessões antigas no celular
  const rotated = await api('/api/mobile/pin/rotate', { method: 'POST' });
  assert.equal(rotated.status, 200);
  assert.match(rotated.data.pin, /^\d{6}$/);

  const staleSession = await fetch(`${baseUrl}/api/leads`, {
    headers: { ...remoteHeaders, Cookie: cookiePair }
  });
  assert.equal(staleSession.status, 401);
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
      ZHEP_PORTFOLIO_URL: 'https://zhep-dev.vercel.app',
      ZHEP_INTL_CITIES: 'Miami, USA; London, UK'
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

test('Google Maps Demo Key + Serper.dev (/maps) + fallback automático (/api/capture/smart) funcionam de ponta a ponta', async () => {
  // Salva ambas as chaves no .env de teste
  const saved = await api('/api/system/env', {
    method: 'POST',
    body: JSON.stringify({
      GOOGLE_MAPS_API_KEY: 'demo-key-ok',
      SERPER_API_KEY: 'serper-key-ok'
    })
  });
  assert.equal(saved.status, 200);

  const conn = await api('/api/system/connections');
  assert.equal(conn.data.googlePlaces.connected, true);
  assert.equal(conn.data.serperMaps.connected, true);

  // Testa validação das duas chaves
  const testGoogle = await api('/api/system/maps/test', { method: 'POST', body: JSON.stringify({ provider: 'google' }) });
  assert.equal(testGoogle.status, 200);
  assert.equal(testGoogle.data.ok, true);
  assert.equal(testGoogle.data.found, 2);

  const testSerper = await api('/api/system/maps/test', { method: 'POST', body: JSON.stringify({ provider: 'serper' }) });
  assert.equal(testSerper.status, 200);
  assert.equal(testSerper.data.ok, true);
  assert.equal(testSerper.data.found, 1);

  // 1) Captação via Google Maps (filtra McDonald's, aceita Oficina Central Itajaí com nota + telefone)
  const capGoogle = await api('/api/capture/smart', {
    method: 'POST',
    body: JSON.stringify({ provider: 'auto', query: 'oficina mecânica', location: 'Itajaí SC', market: 'br', limit: 5 })
  });
  assert.equal(capGoogle.status, 201);
  assert.equal(capGoogle.data.provider, 'google_places');
  assert.equal(capGoogle.data.createdCount, 1);
  assert.equal(capGoogle.data.rejectedNonPotentialCount, 1);
  assert.equal(capGoogle.data.created[0].name, 'Oficina Central Itajaí');
  assert.equal(capGoogle.data.created[0].phone, '+55 47 99888-7766');
  assert.equal(capGoogle.data.created[0].rating, 4.9);
  assert.equal(capGoogle.data.created[0].reviewCount, 94);
  assert.ok(capGoogle.data.created[0].message.includes('https://zhep-dev.vercel.app'));

  // 2) Simula cota diária do Google Maps esgotada (429) -> /api/capture/smart cai automaticamente no Serper.dev!
  await api('/api/system/env', { method: 'POST', body: JSON.stringify({ GOOGLE_MAPS_API_KEY: 'quota-exhausted' }) });
  const capFallback = await api('/api/capture/smart', {
    method: 'POST',
    body: JSON.stringify({ provider: 'auto', query: 'auto repair', location: 'Miami, USA', market: 'intl', limit: 5, onlyWithoutWebsite: false })
  });
  assert.equal(capFallback.status, 201);
  assert.equal(capFallback.data.provider, 'serper_maps');
  assert.ok(Array.isArray(capFallback.data.fallbackNotes) && capFallback.data.fallbackNotes.length === 1);
  assert.equal(capFallback.data.createdCount, 1);
  const sunset = capFallback.data.created[0];
  assert.equal(sunset.name, 'Sunset Auto Works');
  assert.equal(sunset.phone, '+1 305-555-0144');
  assert.equal(sunset.email, 'owner@miamiautorepair.io'); // extraído após desembrulhar google.com/goto?url= !
  assert.equal(sunset.rating, 4.8);
  assert.equal(sunset.reviewCount, 142);
  assert.equal(sunset.lang, 'en');
  assert.ok(sunset.googleMapsUrl.includes('cid=9988776655'));
  assert.ok(sunset.message.includes('https://zhep-dev.vercel.app'));
});

test('Catálogo de países, abordagem nativa por país (PT-BR, PT-PT, ES, MX, FR, DE, IT, UK, UAE, US) e launcher Chrome-first', async () => {
  // 1) Endpoint /api/system/countries retorna os 13 países prontos para o seletor
  const countriesRes = await api('/api/system/countries');
  assert.equal(countriesRes.status, 200);
  assert.ok(Array.isArray(countriesRes.data) && countriesRes.data.length >= 13);
  const codes = countriesRes.data.map(c => c.code);
  for (const code of ['BR', 'US', 'PT', 'GB', 'ES', 'FR', 'DE', 'IT', 'MX', 'AE']) {
    assert.ok(codes.includes(code), `País ${code} deve existir no catálogo`);
  }

  // 2) Resolução de país sem falsos positivos (ex.: Porto Alegre e Florianópolis - SC são BR; Boston, MA é US; Lisboa é PT)
  assert.equal(resolveCountryProfile({ location: 'Porto Alegre RS' }).code, 'BR');
  assert.equal(resolveCountryProfile({ location: 'R. São Carlos, 95 - Santa Mônica, Florianópolis - SC, 88035-420, Brazil', market: 'intl' }).code, 'BR');
  assert.equal(resolveCountryProfile({ location: 'Boston, MA', market: 'intl' }).code, 'US');
  assert.equal(resolveCountryProfile({ location: 'Lisboa' }).code, 'PT');
  assert.equal(resolveCountryProfile({ location: 'Madrid' }).code, 'ES');
  assert.equal(resolveCountryProfile({ location: 'Paris' }).code, 'FR');
  assert.equal(resolveCountryProfile({ location: 'Berlin' }).code, 'DE');
  assert.equal(resolveCountryProfile({ location: 'Milano' }).code, 'IT');
  assert.equal(formatSearchLocation('Aveiro', resolveCountryProfile({ country: 'PT' })), 'Aveiro, Portugal');
  assert.equal(formatSearchLocation('Lisboa, Portugal', resolveCountryProfile({ country: 'PT' })), 'Lisboa, Portugal');

  // 3) Abordagem culturalmente adaptada ao país (sempre apenas portfólio oficial ZHEP DEV)
  const samples = [
    ['BR', 'Oficina Sul', /Olá, equipe da Oficina Sul!/],
    ['PT', 'Oficina Tejo', /Olá, equipa da Oficina Tejo!.*telemóvel e WhatsApp/],
    ['ES', 'Taller Chamberí', /¡Hola, equipo de Taller Chamberí!.*presupuesto/],
    ['MX', 'Taller Norte', /¡Hola, equipo de Taller Norte!.*cotizaciones/],
    ['FR', 'Garage Montmartre', /Bonjour à l'équipe de Garage Montmartre.*demandes de devis/],
    ['DE', 'Meisterwerkstatt Berlin', /Hallo Team von Meisterwerkstatt Berlin.*Kundenanfragen und Termine/],
    ['IT', 'Autofficina Milano', /Ciao team di Autofficina Milano!.*preventivo/],
    ['GB', 'Thames Garage', /Hi Thames Garage team!.*enquiries and bookings/],
    ['AE', 'Marina Auto Dubai', /Hello Marina Auto Dubai team!.*WhatsApp and online enquiries/],
    ['US', 'Brickell Auto', /Hi Brickell Auto team!.*booking\/quote/]
  ];
  for (const [countryCode, bizName, pattern] of samples) {
    const msg = buildDraftMessage({ name: bizName, country: countryCode });
    assert.match(msg, pattern, `Abordagem de ${countryCode} deve respeitar idioma e estilo local`);
    assert.ok(msg.includes('https://zhep-dev.vercel.app'), `Abordagem de ${countryCode} deve incluir portfólio ZHEP DEV`);
    assert.ok(!/Amaral Auto|BIOVIA|Tamarrado|PIBIC|CEAG/i.test(msg), `Abordagem de ${countryCode} não deve citar cases individuais`);
  }

  // 4) Captação localizada por país: rejeita quem JÁ TEM site ativo (Milobras) E rejeita vazamento de outro país (Maxxial Brasil na busca de Portugal)!
  await api('/api/system/env', { method: 'POST', body: JSON.stringify({ GOOGLE_MAPS_API_KEY: 'demo-key-ok' }) });
  const capPt = await api('/api/capture/smart', {
    method: 'POST',
    body: JSON.stringify({ provider: 'google', country: 'PT', query: 'oficina automóvel', location: 'Lisboa', limit: 5 })
  });
  assert.equal(capPt.status, 201);
  assert.equal(capPt.data.country, 'PT');
  assert.equal(capPt.data.locale, 'pt-PT');
  assert.equal(capPt.data.onlyWithoutWebsite, true);
  assert.equal(capPt.data.createdCount, 1);
  assert.equal(capPt.data.rejectedNonPotentialCount, 2); // Milobras (já tem site) + Maxxial Brasil (fora de PT)
  assert.equal(capPt.data.created[0].name, 'Oficina Tejo Auto');
  assert.equal(capPt.data.created[0].country, 'PT');
  assert.match(capPt.data.created[0].message, /Olá, equipa da Oficina Tejo Auto!/);

  const capEs = await api('/api/capture/smart', {
    method: 'POST',
    body: JSON.stringify({ provider: 'google', country: 'ES', query: 'taller mecánico', location: 'Madrid', limit: 5 })
  });
  assert.equal(capEs.status, 201);
  assert.equal(capEs.data.country, 'ES');
  assert.equal(capEs.data.lang, 'es');
  assert.equal(capEs.data.createdCount, 1);
  assert.match(capEs.data.created[0].message, /¡Hola, equipo de Talleres Chamberí Motor!/);
  assert.match(capEs.data.created[0].message, /No se encontró un sitio web propio/);

  const capFr = await api('/api/capture/smart', {
    method: 'POST',
    body: JSON.stringify({ provider: 'serper', country: 'FR', query: 'garage automobile', location: 'Paris', limit: 5 })
  });
  assert.equal(capFr.status, 201);
  assert.equal(capFr.data.country, 'FR');
  assert.equal(capFr.data.lang, 'fr');
  assert.equal(capFr.data.createdCount, 1);
  assert.match(capFr.data.created[0].message, /Bonjour à l'équipe de Garage Montmartre Auto/);

  // 5) Auto-cura v0.9.3 corrige lead BR marcado como US + regenera abordagem antiga PT-BR de lead em Portugal + clear-with-site + regenerate-message
  const rawDb = JSON.parse(await readFile(dbPath, 'utf8'));
  rawDb.leads.unshift(
    {
      id: 'lead-v091-milobras',
      campaignId: 'camp-auto-itajai',
      name: 'MILOBRAS Lisboa',
      location: 'Estr. de Paço de Arcos 66, 2735-308 Agualva-Cacém, Portugal',
      country: 'PT',
      locale: 'pt-PT',
      market: 'intl',
      lang: 'pt',
      source: 'google_places',
      website: 'https://www.milobras.pt/',
      audit: { hasWebsite: true, reachable: true, https: true, mobileFriendly: true },
      status: 'Novo',
      score: 74,
      reason: 'Oportunidade de melhorar conversão.',
      evidence: ['Perfil no Google Maps com 37 avaliações e nota 4.8.', 'Sem botão evidente de orçamento.'],
      message: 'Olá, equipe da MILOBRAS Lisboa! Analisei a presença digital de vocês e notei um ponto objetivo: Perfil no Google Maps com 37 avaliações e nota 4.8.'
    },
    {
      id: 'lead-v091-br-as-us',
      campaignId: 'camp-auto-itajai',
      name: 'Maxxial Engenharia',
      location: 'R. São Carlos, 95 - Santa Mônica, Florianópolis - SC, 88035-420, Brazil',
      country: 'US',
      locale: 'en-US',
      market: 'intl',
      lang: 'en',
      source: 'google_places',
      website: '',
      audit: { hasWebsite: false, reachable: false },
      status: 'Novo',
      score: 92,
      reason: 'Negócio ativo no Google Maps sem site próprio.',
      evidence: ['Não foi identificado um domínio próprio.'],
      message: 'Hi Maxxial Engenharia team!'
    }
  );
  await writeFile(dbPath, JSON.stringify(rawDb, null, 2), 'utf8');

  const healedList = await api('/api/leads');
  const healedMilobras = healedList.data.find(l => l.id === 'lead-v091-milobras');
  assert.ok(healedMilobras);
  assert.match(healedMilobras.message, /Olá, equipa da MILOBRAS Lisboa!/);
  assert.ok(!healedMilobras.message.includes('Perfil no Google Maps'));

  const healedBr = healedList.data.find(l => l.id === 'lead-v091-br-as-us');
  assert.ok(healedBr);
  assert.equal(healedBr.country, 'BR');
  assert.equal(healedBr.market, 'br');
  assert.equal(healedBr.lang, 'pt');

  // Regerar abordagem via botão 1 clique
  const regen = await api('/api/leads/lead-v091-br-as-us/regenerate-message', { method: 'POST' });
  assert.equal(regen.status, 200);
  assert.match(regen.data.message, /Olá, equipe da Maxxial Engenharia!/);

  // Limpar em 1 clique leads Novos que já têm site ativo (remove MILOBRAS e Sunset, preserva Maxxial sem site!)
  const clearedSites = await api('/api/leads/clear-with-site', { method: 'POST' });
  assert.equal(clearedSites.status, 200);
  assert.ok(clearedSites.data.removed >= 1);
  const afterClear = await api('/api/leads');
  assert.ok(!afterClear.data.some(l => l.id === 'lead-v091-milobras'), 'MILOBRAS (com site ativo) deve ser removido');
  assert.ok(afterClear.data.some(l => l.id === 'lead-v091-br-as-us'), 'Maxxial (sem site) deve ser preservado');

  // 6) Launcher Windows prioriza Google Chrome antes do Microsoft Edge
  const launcherPs1 = await readFile(path.join(process.cwd(), 'scripts', 'open-zhep-app.ps1'), 'utf8');
  const chromeIdx = launcherPs1.indexOf('chrome.exe');
  const edgeIdx = launcherPs1.indexOf('msedge.exe');
  assert.ok(chromeIdx > 0 && edgeIdx > 0 && chromeIdx < edgeIdx, 'open-zhep-app.ps1 deve priorizar Google Chrome antes do Edge');
});

test('Classificação real de telefone (Fixo vs Celular/WA vs EUA), abordagem multicanal (E-mail/IG/LI) e enriquecimento automático via Serper', async () => {
  // 1) Classificação honesta por país: fixo NUNCA é marcado como WhatsApp
  assert.equal(classifyPhoneNumber('+55 75 3622-9879', 'BR').kind, 'landline');
  assert.equal(classifyPhoneNumber('+55 75 3622-9879', 'BR').whatsappLikely, false);
  assert.equal(classifyPhoneNumber('+55 47 99997-5770', 'BR').kind, 'mobile');
  assert.equal(classifyPhoneNumber('+55 47 99997-5770', 'BR').whatsappLikely, true);
  assert.equal(classifyPhoneNumber('+351 21 242 8080', 'PT').kind, 'landline');
  assert.equal(classifyPhoneNumber('+351 21 242 8080', 'PT').whatsappLikely, false);
  assert.equal(classifyPhoneNumber('+351 912 345 678', 'PT').kind, 'mobile');
  assert.equal(classifyPhoneNumber('+351 912 345 678', 'PT').whatsappLikely, true);
  assert.equal(classifyPhoneNumber('+1 305 555-0199', 'US').whatsappLikely, false);
  assert.equal(classifyPhoneNumber('+44 20 7946 0958', 'GB').kind, 'landline');
  assert.equal(classifyPhoneNumber('+44 7700 900123', 'GB').kind, 'mobile');
  assert.equal(classifyPhoneNumber('+34 612 345 678', 'ES').whatsappLikely, true);
  assert.equal(classifyPhoneNumber('+971 50 123 4567', 'AE').whatsappLikely, true);

  // 2) Canal recomendado adapta ao país + tipo de telefone
  assert.equal(getRecommendedChannel({ country: 'US', phone: '+1 305 555-0199' }), 'email');
  assert.equal(getRecommendedChannel({ country: 'BR', phone: '+55 75 3622-9879', instagramUrl: 'https://instagram.com/maxxial' }), 'instagram');
  assert.equal(getRecommendedChannel({ country: 'BR', phone: '+55 47 99997-5770' }), 'whatsapp');

  // 3) Copy nativa por canal (Cold Email com assunto, DM curta de Instagram, LinkedIn B2B)
  const usEmail = buildChannelCopy({ name: 'Austin Dental Care', country: 'US' }, 'email');
  assert.match(usEmail.subject, /Quick website idea for Austin Dental Care/);
  assert.ok(usEmail.body.includes('https://zhep-dev.vercel.app'));
  const esIg = buildChannelCopy({ name: 'Taller Chamberí', country: 'ES' }, 'instagram');
  assert.match(esIg.body, /¡Hola, equipo de Taller Chamberí!/);
  assert.ok(esIg.body.length < 320, 'DM de Instagram deve ser curta e direta');
  const deLi = buildChannelCopy({ name: 'Meisterwerkstatt Berlin', country: 'DE' }, 'linkedin');
  assert.match(deLi.body, /Meisterwerkstatt Berlin/);

  // 4) Cria lead com telefone FIXO brasileiro -> intake classifica phoneType='landline', whatsappLikely=false
  const created = await api('/api/leads/intake', {
    method: 'POST',
    body: JSON.stringify({
      source: 'manual',
      country: 'BR',
      name: 'Maxxial Engenharia',
      location: 'Feira de Santana - BA',
      phone: '+55 75 3622-9879',
      runAudit: false
    })
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.phoneType, 'landline');
  assert.equal(created.data.whatsappLikely, false);

  // 5) Enriquecimento automático via Serper Google Search encontra E-mail, Instagram, Facebook, LinkedIn e WhatsApp real!
  const enriched = await api(`/api/leads/${created.data.id}/enrich-channels`, { method: 'POST' });
  assert.equal(enriched.status, 200);
  assert.equal(enriched.data.usedSerper, true);
  assert.ok(enriched.data.foundCount >= 4);
  assert.equal(enriched.data.lead.email, 'contato@maxxialengenharia.com.br');
  assert.equal(enriched.data.lead.instagramUrl, 'https://www.instagram.com/maxxialengenharia/');
  assert.equal(enriched.data.lead.facebookUrl, 'https://www.facebook.com/maxxialengenharia');
  assert.equal(enriched.data.lead.linkedinUrl, 'https://www.linkedin.com/company/maxxial-engenharia');
  assert.equal(enriched.data.lead.phone, '+5575998887766');
  assert.equal(enriched.data.lead.phoneType, 'mobile');
  assert.equal(enriched.data.lead.whatsappLikely, true);

  // 6) Endpoint regenerate-message aceita channel='email' sem sobrescrever quando save=false
  const emailPreview = await api(`/api/leads/${created.data.id}/regenerate-message`, {
    method: 'POST',
    body: JSON.stringify({ channel: 'email', save: false })
  });
  assert.equal(emailPreview.status, 200);
  assert.equal(emailPreview.data.channelCopy.channel, 'email');
  assert.match(emailPreview.data.channelCopy.subject, /Maxxial Engenharia/);
  assert.ok(emailPreview.data.channelCopy.body.includes('https://zhep-dev.vercel.app'));
});
