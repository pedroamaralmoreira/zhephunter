import { createServer } from 'node:http';
import { readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditWebsite } from './lib/site-audit.mjs';
import { PORTFOLIO_CASES, getPortfolioUrl, matchPortfolioCase, buildDraftMessage, scoreLeadWithSignals } from './lib/portfolio.mjs';
import {
  captureFromGooglePlaces,
  captureFromOpenStreetMap,
  captureFromSerperMaps,
  captureBestProvider,
  detectMarketAndLanguage,
  buildGoogleMapsSearchUrl,
  getCaptureCopy
} from './lib/capture.mjs';
import { getPublicCountryCatalog, resolveCountryProfile, detectExplicitAddressCountry } from './lib/countries.mjs';
import {
  classifyPhoneNumber,
  extractSocialChannelsFromUrl,
  buildChannelCopy,
  enrichLeadChannels,
  getRecommendedChannel
} from './lib/outreach-channels.mjs';
import { buildOfficeState } from './lib/office-state.mjs';
import {
  dispatchAtlasTask,
  runAgentTask,
  runHunterCycle,
  runSentinelQA,
  runScribeReport,
  runDevCodex,
  resetAgentState,
  testCodexHealth
} from './lib/agent-runner.mjs';
import { getPaperclipStatus, syncZhepTeamToPaperclip } from './lib/paperclip.mjs';
import { getOvernightStatus, runOvernightCrew, stopOvernightCrew } from './lib/overnight-crew.mjs';
import {
  ensureMobileCredentials,
  rotateMobileCredentials,
  isAuthorizedRequest,
  isLocalPcRequest,
  isRequestHttps,
  buildSessionCookie,
  verifyPinAttempt,
  getClientIp,
  getMobileAccessInfo,
  getActiveMobileLink,
  startMobileTunnel,
  stopMobileTunnel
} from './lib/mobile-access.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, 'dist');
const officeDir = path.join(root, 'office');
const dbFile = process.env.ZHEP_DB_FILE ? path.resolve(process.env.ZHEP_DB_FILE) : path.join(root, 'data', 'zhep-radar.json');
const dbDir = path.dirname(dbFile);
const port = Number(process.env.PORT || 5050);
const listenHost = process.env.ZHEP_HOST || '0.0.0.0';

const seed = {
  campaigns: [
    {
      id: 'camp-auto-itajai',
      name: 'Potenciais clientes locais - Itajaí',
      niche: 'Oficinas e auto centers',
      location: 'Itajaí · 20 km',
      offer: 'Site comercial com captação',
      active: true,
      createdAt: '2026-11-05T00:00:00.000Z'
    }
  ],
  leads: [
    {
      id: 'lead-auto-prime',
      campaignId: 'camp-auto-itajai',
      name: 'Auto Prime Centro Automotivo',
      location: 'Itajaí · 2,4 km',
      market: 'br',
      lang: 'pt',
      source: 'google_places',
      googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Auto%20Prime%20Centro%20Automotivo%20Itaja%C3%AD',
      tag: 'Site recomendado',
      site: 91,
      system: 46,
      score: 91,
      reason: 'Boa avaliação local, mas sem site próprio.',
      status: 'Novo',
      evidence: [
        'Perfil do Google com 128 avaliações e nota 4,8.',
        'Não foi identificado um domínio próprio no perfil.',
        'Link principal direciona somente para rede social.'
      ],
      message: 'Olá, pessoal da Auto Prime! Vi que vocês têm uma reputação muito forte no Google, com excelentes avaliações. Percebi que ainda não existe uma página própria para transformar essa busca em pedidos de orçamento no WhatsApp. Na ZHEP DEV criamos sites rápidos e sob medida (portfólio: https://zhep-dev.vercel.app). Posso mostrar uma ideia rápida?',
      alerta_enviado_em: null,
      createdAt: '2026-11-05T00:00:00.000Z',
      updatedAt: '2026-11-05T00:00:00.000Z'
    },
    {
      id: 'lead-diesel-sul',
      campaignId: 'camp-auto-itajai',
      name: 'Mecânica Diesel Sul',
      location: 'Itajaí · 5,8 km',
      market: 'br',
      lang: 'pt',
      source: 'google_places',
      googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Mec%C3%A2nica%20Diesel%20Sul%20Itaja%C3%AD',
      tag: 'Sistema avaliado',
      site: 72,
      system: 78,
      score: 78,
      reason: 'Múltiplos serviços e fluxo de orçamentos.',
      status: 'Novo',
      evidence: [
        'Site apresenta serviços para frotas, diesel leve e manutenção preventiva.',
        'Há formulário genérico, sem rastreio do status de orçamento.',
        'Serviços e público indicam operação com demanda recorrente.'
      ],
      message: 'Olá, pessoal da Mecânica Diesel Sul! Analisei os serviços de vocês e vi uma operação com vários tipos de orçamento e manutenção recorrente. Existe uma oportunidade de organizar as solicitações em um fluxo simples e melhorar a captação do site. Você pode conhecer nosso trabalho na ZHEP DEV em https://zhep-dev.vercel.app. Posso compartilhar uma ideia rápida?',
      alerta_enviado_em: null,
      createdAt: '2026-11-05T00:00:00.000Z',
      updatedAt: '2026-11-05T00:00:00.000Z'
    },
    {
      id: 'lead-garage-11',
      campaignId: 'camp-auto-itajai',
      name: 'Garage 11 Estética Automotiva',
      location: 'Itajaí · 7,1 km',
      market: 'br',
      lang: 'pt',
      source: 'manual',
      googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Garage%2011%20Est%C3%A9tica%20Automotiva%20Itaja%C3%AD',
      tag: 'Site recomendado',
      site: 84,
      system: 34,
      score: 84,
      reason: 'Instagram ativo sem funil de orçamento.',
      status: 'Aprovado',
      evidence: [
        'Instagram atualizado com serviços e veículos finalizados.',
        'Nenhuma página de orçamento foi identificada no link da bio.',
        'Atendimento depende de direct e WhatsApp sem triagem.'
      ],
      message: 'Olá, pessoal da Garage 11! O trabalho de vocês no Instagram está muito bem apresentado. Vi uma oportunidade de levar esse padrão para uma página rápida de orçamento antes do contato no WhatsApp (portfólio ZHEP DEV: https://zhep-dev.vercel.app). Posso enviar uma ideia curta?',
      alerta_enviado_em: '2026-11-05T00:00:00.000Z',
      createdAt: '2026-11-05T00:00:00.000Z',
      updatedAt: '2026-11-05T00:00:00.000Z'
    }
  ],
  notifications: []
};

let dbQueue = Promise.resolve();
function withDbLock(task) {
  const run = dbQueue.then(task, task);
  dbQueue = run.then(() => {}, () => {});
  return run;
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}
const APP_VERSION = '0.9.4';
const DEMO_LEAD_IDS = new Set(['lead-auto-prime', 'lead-diesel-sul', 'lead-garage-11']);
const MAX_BODY_BYTES = 1_048_576;

const UTF8_REPLACEMENT_BYTES = Buffer.from([0xef, 0xbf, 0xbd]);
const LEGACY_SOCIAL_HOST_RE = /^https?:\/\/([^/]*\.)?(instagram\.com|facebook\.com|fb\.com|fb\.me|linktr\.ee|bio\.site|beacons\.ai|tiktok\.com|wa\.me|ifood\.com\.br|yelp\.com|business\.site)(\/|$)/i;

function healCorruptedSeed(db) {
  let dirty = false;
  const hasBadChar = value => typeof value === 'string' && (value.includes('\uFFFD') || /[ÃÂ][\u0080-\u00BF]/.test(value));

  for (const camp of db.campaigns || []) {
    const clean = seed.campaigns.find(c => c.id === camp.id);
    if (!clean) continue;
    for (const key of ['name', 'niche', 'location', 'offer']) {
      if (hasBadChar(camp[key])) { camp[key] = clean[key]; dirty = true; }
    }
  }
  for (const lead of db.leads || []) {
    const clean = seed.leads.find(l => l.id === lead.id);
    if (clean) {
      for (const key of ['name', 'location', 'tag', 'reason', 'message']) {
        if (hasBadChar(lead[key])) { lead[key] = clean[key]; dirty = true; }
      }
      if (Array.isArray(lead.evidence) && lead.evidence.some(hasBadChar)) {
        lead.evidence = [...clean.evidence];
        dirty = true;
      }
      if (!lead.source && clean.source) { lead.source = clean.source; dirty = true; }
      if (!lead.googleMapsUrl && clean.googleMapsUrl) { lead.googleMapsUrl = clean.googleMapsUrl; dirty = true; }
    }

    // Auto-migração v0.9.4 para leads legados (endereço/país, classificação real Fixo vs Celular/WA, redes sociais e textos antigos)
    const explicitAddrCountry = lead.source !== 'upwork' ? detectExplicitAddressCountry(lead.location || '') : null;
    if (explicitAddrCountry && lead.country !== explicitAddrCountry) {
      const fixedProf = resolveCountryProfile({ country: explicitAddrCountry });
      lead.country = fixedProf.code;
      lead.locale = fixedProf.locale;
      lead.market = fixedProf.market;
      lead.lang = fixedProf.lang;
      dirty = true;
    } else if (!lead.country || !lead.locale || !lead.market || !lead.lang) {
      const profile = lead.source === 'upwork'
        ? resolveCountryProfile({ country: lead.country || 'US', market: 'intl' })
        : resolveCountryProfile({ country: lead.country || '', location: lead.location || '', market: lead.market || 'auto' });
      if (!lead.country) { lead.country = profile.code; dirty = true; }
      if (!lead.locale) { lead.locale = profile.locale; dirty = true; }
      if (!lead.market) { lead.market = profile.market; dirty = true; }
      if (!lead.lang) { lead.lang = profile.lang; dirty = true; }
    }
    if (!lead.googleMapsUrl && lead.source !== 'workana' && lead.source !== 'upwork') {
      lead.googleMapsUrl = buildGoogleMapsSearchUrl(lead.name, lead.location);
      dirty = true;
    }
    if (lead.website && LEGACY_SOCIAL_HOST_RE.test(lead.website)) {
      const socialUrl = lead.website;
      const profile = resolveCountryProfile({ country: lead.country, location: lead.location, market: lead.market });
      const copy = getCaptureCopy(profile);
      lead.website = '';
      lead.audit = {
        ...(lead.audit || {}),
        hasWebsite: false,
        socialOnlyUrl: socialUrl,
        opportunityType: 'social_only',
        qualified: true,
        opportunityLevel: 'alta'
      };
      lead.reason = copy.socialOsm;
      dirty = true;
    }

    // Extrai Instagram/Facebook/LinkedIn já presentes em audit.socialOnlyUrl para virarem canais clicáveis diretos
    const extractedSocial = extractSocialChannelsFromUrl(lead.audit?.socialOnlyUrl || lead.url || '');
    if (extractedSocial.instagramUrl && !lead.instagramUrl) { lead.instagramUrl = extractedSocial.instagramUrl; dirty = true; }
    if (extractedSocial.facebookUrl && !lead.facebookUrl) { lead.facebookUrl = extractedSocial.facebookUrl; dirty = true; }
    if (extractedSocial.linkedinUrl && !lead.linkedinUrl) { lead.linkedinUrl = extractedSocial.linkedinUrl; dirty = true; }

    // Classifica telefone de forma honesta (Fixo vs Celular/WA vs EUA/CA)
    const phoneMeta = classifyPhoneNumber(lead.phone || '', lead.country || 'BR');
    if (lead.phoneType !== phoneMeta.kind || lead.whatsappLikely !== phoneMeta.whatsappLikely) {
      lead.phoneType = phoneMeta.kind;
      lead.whatsappLikely = phoneMeta.whatsappLikely;
      dirty = true;
    }

    const isOldAutoMsg = typeof lead.message === 'string' && (
      /\(como o case /i.test(lead.message) ||
      /notei um ponto objetivo:\s*(Contato público identificado|Perfil no Google Maps)/i.test(lead.message) ||
      (lead.country && lead.country !== 'BR' && /^Olá, equipe da .+Analisei a presença digital de vocês/i.test(lead.message))
    );
    if (lead.status === 'Novo' && isOldAutoMsg) {
      lead.message = buildDraftMessage({
        name: lead.name,
        source: lead.source || 'manual',
        reason: lead.reason || '',
        evidence: lead.evidence || [],
        budget: lead.budget || '',
        lang: lead.lang || 'pt',
        locale: lead.locale || '',
        country: lead.country || '',
        location: lead.location || '',
        market: lead.market || 'br'
      });
      dirty = true;
    }
  }
  return dirty;
}
async function save(data) {
  await mkdir(dbDir, { recursive: true });
  const tmpFile = `${dbFile}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  try {
    await rename(tmpFile, dbFile);
  } catch {
    // Fallback para eventual bloqueio transitório de antivírus no Windows
    await writeFile(dbFile, JSON.stringify(data, null, 2), 'utf8');
  }
}
async function database() {
  try {
    const rawBuf = await readFile(dbFile);
    let text = rawBuf.toString('utf8');
    let reencodedFromWin1252 = false;
    if (text.includes('\uFFFD') && !rawBuf.includes(UTF8_REPLACEMENT_BYTES)) {
      text = new TextDecoder('windows-1252').decode(rawBuf);
      reencodedFromWin1252 = true;
    }
    const data = JSON.parse(text);
    if (healCorruptedSeed(data) || reencodedFromWin1252) await save(data);
    return data;
  } catch (err) {
    if (err?.code === 'ENOENT') {
      const fresh = structuredClone(seed);
      await save(fresh);
      return fresh;
    }
    throw httpError(500, 'Erro temporário ao ler o banco de leads. Nenhum dado foi sobrescrito.');
  }
}
async function body(req) {
  let raw = '';
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw httpError(413, 'Payload acima do limite permitido (1 MB).');
    raw += chunk;
  }
  if (!raw.trim()) return {};
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch { throw httpError(400, 'JSON inválido no corpo da requisição.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw httpError(400, 'O corpo da requisição deve ser um objeto JSON.');
  }
  return parsed;
}
function reply(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
function clampScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num)));
}
function parseEvidence(value) {
  if (value === undefined || value === null) return [];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  if (!Array.isArray(value)) throw httpError(422, 'O campo evidence deve ser uma lista de textos.');
  return value.map(item => String(item ?? '').trim()).filter(Boolean);
}
function scoreLead(lead) {
  return scoreLeadWithSignals({
    reason: lead.reason,
    evidence: lead.evidence,
    audit: lead.audit || null,
    source: lead.source || 'manual',
    description: lead.description || ''
  });
}
function contentType(file) {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.js') || file.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
  if (file.endsWith('.css')) return 'text/css; charset=utf-8';
  if (file.endsWith('.json')) return 'application/json; charset=utf-8';
  if (file.endsWith('.webmanifest')) return 'application/manifest+json; charset=utf-8';
  if (file.endsWith('.svg')) return 'image/svg+xml';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.ttf')) return 'font/ttf';
  if (file.endsWith('.woff2')) return 'font/woff2';
  return 'application/octet-stream';
}
function whatsAppConfig() {
  return {
    token: process.env.WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    recipient: process.env.WHATSAPP_ALERT_RECIPIENT,
    template: process.env.WHATSAPP_TEMPLATE_NAME,
    language: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'pt_BR',
    version: process.env.WHATSAPP_GRAPH_VERSION || 'v24.0'
  };
}
async function sendWhatsAppAlert(message, options = {}) {
  const channels = [];
  const errors = [];
  const mobileLink = options.clickUrl || getActiveMobileLink(port);

  // 1) ntfy.sh — 100% gratuito, sem conta e sem cartão (app "ntfy" no celular — agora clicável para abrir o ZHEP Mobile!)
  const ntfyTopic = (process.env.NTFY_TOPIC || '').trim().replace(/^\/+/, '');
  if (ntfyTopic) {
    try {
      const ntfyBase = (process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/$/, '');
      const ntfyHeaders = { Title: 'ZHEP Studio', Priority: 'high', Tags: 'rocket' };
      if (mobileLink) {
        ntfyHeaders.Click = mobileLink;
        ntfyHeaders.Actions = `view, Controlar no Celular, ${mobileLink}`;
      }
      const r = await fetch(`${ntfyBase}/${encodeURIComponent(ntfyTopic)}`, {
        method: 'POST',
        headers: ntfyHeaders,
        body: message,
        signal: AbortSignal.timeout(8000)
      });
      if (r.ok) channels.push('ntfy');
      else errors.push(`ntfy HTTP ${r.status}`);
    } catch (e) {
      errors.push(`ntfy: ${e.message}`);
    }
  }

  // 2) Telegram Bot — 100% gratuito via @BotFather
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const tgChat = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (tgToken && tgChat) {
    try {
      const tgText = mobileLink ? `ZHEP Studio\n${message}\n\n📲 Controlar no celular: ${mobileLink}` : `ZHEP Studio\n${message}`;
      const r = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChat, text: tgText }),
        signal: AbortSignal.timeout(8000)
      });
      const payload = await r.json().catch(() => ({}));
      if (r.ok && payload.ok) channels.push('telegram');
      else errors.push(`telegram: ${payload.description || r.status}`);
    } catch (e) {
      errors.push(`telegram: ${e.message}`);
    }
  }

  // 3) WhatsApp Cloud API (Meta) — opcional
  const config = whatsAppConfig();
  if (config.token && config.phoneNumberId && config.recipient && config.template) {
    try {
      const response = await fetch(`https://graph.facebook.com/${config.version}/${config.phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: config.recipient.replace(/\D/g, ''),
          type: 'template',
          template: {
            name: config.template,
            language: { code: config.language },
            components: [{ type: 'body', parameters: [{ type: 'text', text: message }] }]
          }
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) channels.push('whatsapp');
      else errors.push(`whatsapp: ${payload?.error?.message || response.status}`);
    } catch (e) {
      errors.push(`whatsapp: ${e.message}`);
    }
  }

  if (channels.length > 0) {
    return { sent: true, channels, ...(errors.length ? { warnings: errors } : {}) };
  }
  if (errors.length > 0) {
    return { sent: false, reason: errors.join(' | ') };
  }
  return { sent: false, reason: 'Nenhum canal de alerta configurado (configure o ntfy gratuito ou Telegram em Config).' };
}
async function registerNotification(db, type, message, meta = {}) {
  const delivery = await sendWhatsAppAlert(message, meta);
  const notification = { id: crypto.randomUUID(), type, ...meta, message, delivery, createdAt: new Date().toISOString() };
  db.notifications ??= [];
  db.notifications.unshift(notification);
  await save(db);
  return notification;
}
async function notifyLeadApprovalIfNeeded(db, lead, previousStatus) {
  const transitionedToApproved = previousStatus !== 'Aprovado' && lead.status === 'Aprovado';
  if (!transitionedToApproved || lead.alerta_enviado_em) {
    return false;
  }

  const message = `Lead aprovado: ${lead.name}. Potencial ${lead.score}/100 para ${(lead.tag || 'oferta').toLowerCase()}.`;
  const notification = await registerNotification(db, 'lead_approved', message, { leadId: lead.id });
  lead.alerta_enviado_em = notification.createdAt;
  await save(db);
  return true;
}

async function serveStaticFrom(baseDir, relPath, res) {
  const requested = !relPath || relPath === '/' ? 'index.html' : path.normalize(relPath).replace(/^([.][.][\\/])+/, '').replace(/^[/\\]+/, '');
  const file = path.join(baseDir, requested);
  if (!file.startsWith(baseDir)) return reply(res, 404, { error: 'Página não encontrada.' });
  try {
    const info = await stat(file);
    if (!info.isFile()) return reply(res, 404, { error: 'Página não encontrada.' });
    res.writeHead(200, { 'Content-Type': contentType(file), 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch {
    reply(res, 404, { error: 'Página não encontrada.' });
  }
}

function resolveCampaignId(db, rawCampaignId) {
  const campaignId = typeof rawCampaignId === 'string' ? rawCampaignId.trim() : '';
  if (campaignId) {
    if (!db.campaigns.some(c => c.id === campaignId)) {
      throw httpError(422, 'Campanha informada não encontrada.');
    }
    return campaignId;
  }
  return db.campaigns.find(c => c.active)?.id || db.campaigns[0]?.id || null;
}

const PUBLIC_SHELL_PATHS = new Set(['/', '/index.html', '/styles.css', '/manifest.json', '/icon.svg', '/pixel-office.js']);

await ensureMobileCredentials(root);

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    const auth = isAuthorizedRequest(req, url);

    // Link mágico do QR Code (?token=...) -> grava cookie HttpOnly e limpa o token da barra de endereços
    if (req.method === 'GET' && auth.shouldSetCookie && !url.pathname.startsWith('/api/')) {
      const cleanUrl = new URL(url.toString());
      cleanUrl.searchParams.delete('token');
      const cookie = buildSessionCookie(url.searchParams.get('token'), isRequestHttps(req));
      res.writeHead(302, {
        'Set-Cookie': cookie,
        Location: cleanUrl.pathname + (cleanUrl.search || '') + (cleanUrl.hash || ''),
        'Cache-Control': 'no-store'
      });
      return res.end();
    }

    // Rotas públicas mínimas para o shell PWA e login via PIN no celular
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return reply(res, 200, {
        ok: true,
        version: APP_VERSION,
        service: 'zhep-radar',
        ollama: Boolean(process.env.OLLAMA_HOST),
        whatsapp: Boolean(whatsAppConfig().token),
        googlePlaces: Boolean(process.env.GOOGLE_MAPS_API_KEY),
        serperMaps: Boolean(process.env.SERPER_API_KEY)
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/mobile/auth-status') {
      return reply(res, 200, {
        ok: true,
        authenticated: auth.authorized,
        isLocal: isLocalPcRequest(req),
        via: auth.via,
        version: APP_VERSION
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/mobile/login') {
      const input = await body(req);
      const check = verifyPinAttempt(getClientIp(req), input.pin);
      if (!check.ok) {
        return reply(res, check.rateLimited ? 429 : 401, { ok: false, error: check.error });
      }
      const cookie = buildSessionCookie(check.token, isRequestHttps(req));
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Set-Cookie': cookie,
        'Cache-Control': 'no-store'
      });
      return res.end(JSON.stringify({ ok: true, authenticated: true }));
    }
    if (req.method === 'POST' && url.pathname === '/api/mobile/logout') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Set-Cookie': 'zhep_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
        'Cache-Control': 'no-store'
      });
      return res.end(JSON.stringify({ ok: true }));
    }

    // Trava de segurança: qualquer dispositivo externo (Wi-Fi/4G) precisa estar autenticado via QR Code ou PIN para ler/controlar a API
    if (!auth.authorized) {
      if (req.method === 'GET' && PUBLIC_SHELL_PATHS.has(url.pathname)) {
        return await serveStaticFrom(publicDir, url.pathname, res);
      }
      return reply(res, 401, {
        error: 'Acesso protegido. Escaneie o QR Code ou digite o PIN de 6 dígitos na aba "Celular" do PC.',
        authRequired: true
      });
    }

    // Rotas autenticadas de Controle pelo Celular (Wi-Fi + Túnel 4G/5G Grátis + PIN)
    if (req.method === 'GET' && url.pathname === '/api/mobile/status') {
      return reply(res, 200, { ok: true, ...getMobileAccessInfo(port) });
    }
    if (req.method === 'POST' && url.pathname === '/api/mobile/pin/rotate') {
      await rotateMobileCredentials(root);
      return reply(res, 200, { ok: true, message: 'Novo PIN gerado! Outros dispositivos foram desconectados.', ...getMobileAccessInfo(port) });
    }
    if (req.method === 'POST' && url.pathname === '/api/mobile/tunnel/start') {
      const started = await startMobileTunnel({
        rootDir: root,
        port,
        onPublicUrl: async info => {
          if (info.tunnel?.authUrl) {
            await sendWhatsAppAlert('Acesso remoto 4G/5G do ZHEP Studio ativado! Toque aqui para abrir e controlar seus leads e agentes direto pelo celular.', { clickUrl: info.tunnel.authUrl });
          }
        }
      });
      return reply(res, started.ok ? 200 : 502, started);
    }
    if (req.method === 'POST' && url.pathname === '/api/mobile/tunnel/stop') {
      return reply(res, 200, stopMobileTunnel(port));
    }
    if (req.method === 'POST' && url.pathname === '/api/mobile/push-link') {
      const link = getActiveMobileLink(port);
      if (!link) return reply(res, 400, { error: 'Nenhum endereço de rede ou túnel ativo encontrado.' });
      const delivery = await sendWhatsAppAlert('Toque para abrir o ZHEP Studio no celular (leads, WhatsApp, agentes e Modo Noturno).', { clickUrl: link });
      return reply(res, delivery.sent ? 200 : 202, { ok: delivery.sent, link, delivery });
    }

    if (req.method === 'GET' && url.pathname === '/api/system/connections') {
      const codexHome = process.env.CODEX_HOME || (process.platform === 'win32' ? 'E:\\dev\\zhep\\.codex' : path.join(os.homedir(), '.codex'));
      const paperclipHome = process.env.PAPERCLIP_HOME || (process.platform === 'win32' ? 'E:\\dev\\zhep\\.paperclip' : path.join(os.homedir(), '.paperclip'));
      const exists = async p => { try { await stat(p); return true; } catch { return false; } };
      const probe = async targetUrl => {
        try {
          const c = new AbortController();
          const t = setTimeout(() => c.abort(), 700);
          const r = await fetch(targetUrl, { signal: c.signal });
          clearTimeout(t);
          return r.ok || r.status < 500;
        } catch { return false; }
      };
      const [codexAuth, paperclipInit, paperclipStatus, cubicleOnline, db] = await Promise.all([
        exists(path.join(codexHome, 'auth.json')),
        exists(path.join(paperclipHome, 'instances')),
        getPaperclipStatus(process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100'),
        probe((process.env.CUBICLE_URL || 'http://127.0.0.1:3200').replace(/\/$/, '') + '/'),
        database()
      ]);
      const wpp = whatsAppConfig();
      const whatsappReady = Boolean(wpp.token && wpp.phoneNumberId && wpp.recipient && wpp.template);
      const googlePlacesReady = Boolean((process.env.GOOGLE_MAPS_API_KEY || '').trim());
      const serperMapsReady = Boolean((process.env.SERPER_API_KEY || '').trim());
      const ntfyTopic = (process.env.NTFY_TOPIC || '').trim();
      const telegramReady = Boolean((process.env.TELEGRAM_BOT_TOKEN || '').trim() && (process.env.TELEGRAM_CHAT_ID || '').trim());
      const alertsReady = Boolean(ntfyTopic || telegramReady || whatsappReady);
      const profile = {
        ownerName: (process.env.ZHEP_OWNER_NAME || 'Pedro').trim(),
        defaultCity: (process.env.ZHEP_DEFAULT_CITY || 'Itajaí SC').trim(),
        intlCities: (process.env.ZHEP_INTL_CITIES || 'Miami, USA; Austin, USA; London, UK').trim(),
        portfolioUrl: getPortfolioUrl()
      };
      const leads = db.leads || [];
      const demoLeadsCount = leads.filter(l => DEMO_LEAD_IDS.has(l.id)).length;
      const realLeadsCount = leads.length - demoLeadsCount;
      const intlLeadsCount = leads.filter(l => l.market === 'intl').length;
      const activeCaptureLabel = googlePlacesReady && serperMapsReady
        ? 'Google Maps + Serper (fallback automático)'
        : googlePlacesReady
          ? 'Google Maps (Demo/Places API)'
          : serperMapsReady
            ? 'Serper.dev (Google Maps)'
            : 'Mapa Aberto (OpenStreetMap)';
      return reply(res, 200, {
        ok: true,
        profile,
        demoLeadsCount,
        realLeadsCount,
        intlLeadsCount,
        overnight: getOvernightStatus(),
        freeCapture: { connected: true, provider: activeCaptureLabel },
        ntfy: { connected: Boolean(ntfyTopic), topic: ntfyTopic },
        telegram: { connected: telegramReady },
        codex: { connected: codexAuth, home: codexHome },
        paperclip: {
          connected: paperclipStatus.connected,
          initialized: paperclipInit,
          provisioned: paperclipStatus.provisioned,
          company: paperclipStatus.company,
          agentCount: paperclipStatus.agentCount,
          url: paperclipStatus.url || 'http://127.0.0.1:3100'
        },
        cubicle: { connected: cubicleOnline, url: process.env.CUBICLE_URL || 'http://127.0.0.1:3200' },
        googlePlaces: { connected: googlePlacesReady },
        serperMaps: { connected: serperMapsReady },
        whatsapp: { connected: whatsappReady },
        setupChecklist: [
          { id: 'capture', label: `Captação ativa: ${activeCaptureLabel}`, done: true },
          { id: 'codex', label: 'Codex CLI autenticado (IA para os 5 agentes)', done: codexAuth },
          { id: 'alerts', label: 'Alertas no celular (ntfy ou Telegram)', done: alertsReady },
          { id: 'paperclip_team', label: 'Equipe ZHEP DEV criada no Paperclip (:3100)', done: paperclipStatus.provisioned },
          { id: 'profile', label: 'Portfólio ZHEP DEV & cidades alvo', done: Boolean(profile.portfolioUrl) },
          { id: 'real_leads', label: 'Primeiros potenciais clientes reais no Radar', done: realLeadsCount > 0 }
        ]
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/system/maps/test') {
      const input = await body(req);
      const prov = String(input.provider || 'google').toLowerCase();
      const testCity = (process.env.ZHEP_DEFAULT_CITY || 'Itajaí SC').trim();
      try {
        if (prov === 'serper') {
          const apiKey = (process.env.SERPER_API_KEY || '').trim();
          if (!apiKey) return reply(res, 400, { ok: false, error: 'Salve sua chave Serper.dev antes de testar.' });
          const endpoint = process.env.SERPER_API_URL || 'https://google.serper.dev/maps';
          const r = await fetch(endpoint, {
            method: 'POST',
            headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ q: `oficina mecânica ${testCity}`, gl: 'br', hl: 'pt-br' }),
            signal: AbortSignal.timeout(12_000)
          });
          const payload = await r.json().catch(() => ({}));
          if (!r.ok) return reply(res, 200, { ok: false, error: payload?.message || payload?.error || `Serper HTTP ${r.status}` });
          const count = Array.isArray(payload.places) ? payload.places.length : 0;
          const sample = payload.places?.[0]?.title || '';
          return reply(res, 200, { ok: true, provider: 'serper', found: count, sample, message: `Serper Maps OK! ${count} empresa(s) encontrada(s)${sample ? ` (ex.: ${sample})` : ''}.` });
        }
        const apiKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
        if (!apiKey) return reply(res, 400, { ok: false, error: 'Salve sua Google Maps Demo Key antes de testar.' });
        const endpoint = process.env.GOOGLE_PLACES_API_URL || 'https://places.googleapis.com/v1/places:searchText';
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.nationalPhoneNumber'
          },
          body: JSON.stringify({ textQuery: `oficina mecânica ${testCity}`, languageCode: 'pt-BR', maxResultCount: 3 }),
          signal: AbortSignal.timeout(12_000)
        });
        const payload = await r.json().catch(() => ({}));
        if (!r.ok) return reply(res, 200, { ok: false, error: payload?.error?.message || `Google Maps HTTP ${r.status}` });
        const count = Array.isArray(payload.places) ? payload.places.length : 0;
        const sample = payload.places?.[0]?.displayName?.text || '';
        return reply(res, 200, { ok: true, provider: 'google', found: count, sample, message: `Google Maps OK! ${count} empresa(s) encontrada(s)${sample ? ` (ex.: ${sample})` : ''}.` });
      } catch (err) {
        return reply(res, 200, { ok: false, error: err.message });
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/system/paperclip/sync') {
      const result = await syncZhepTeamToPaperclip({
        paperclipUrl: process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100',
        rootDir: root
      });
      return reply(res, result.ok ? 200 : 202, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/system/codex/test') {
      const result = await testCodexHealth({ rootDir: root });
      return reply(res, result.ok ? 200 : 202, result);
    }
    if (req.method === 'POST' && (url.pathname === '/api/system/connect-agents' || url.pathname === '/api/system/launch')) {
      const data = await body(req);
      const target = ['all', 'codex', 'paperclip', 'cubicle'].includes(data.target) ? data.target : 'all';
      if (process.platform === 'win32') {
        const scriptPath = path.join(root, 'scripts', 'conectar-agentes.ps1');
        spawn('cmd.exe', ['/c', 'start', '', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Target', target], {
          cwd: root,
          detached: true,
          stdio: 'ignore'
        }).unref();
        const labels = {
          codex: 'Janela de login do Codex aberta. Conclua o login e volte para cá.',
          paperclip: 'Assistente do Paperclip aberto. Acompanhe o progresso e volte para cá.',
          cubicle: 'Assistente do Cubicle aberto — instalando/iniciando na porta 3200.',
          all: 'Assistente de conexão aberto. Conclua e volte para cá.'
        };
        return reply(res, 200, { ok: true, message: labels[target] });
      }
      return reply(res, 200, { ok: true, message: 'Disponível no app local Windows.' });
    }
    if (req.method === 'POST' && url.pathname === '/api/system/env') {
      const data = await body(req);
      const allowed = [
        'ZHEP_OWNER_NAME',
        'ZHEP_DEFAULT_CITY',
        'ZHEP_INTL_CITIES',
        'ZHEP_PORTFOLIO_URL',
        'NTFY_TOPIC',
        'TELEGRAM_BOT_TOKEN',
        'TELEGRAM_CHAT_ID',
        'GOOGLE_MAPS_API_KEY',
        'SERPER_API_KEY',
        'WHATSAPP_ACCESS_TOKEN',
        'WHATSAPP_PHONE_NUMBER_ID',
        'WHATSAPP_ALERT_RECIPIENT',
        'WHATSAPP_TEMPLATE_NAME'
      ];
      const updates = {};
      for (const key of allowed) {
        if (typeof data[key] === 'string') {
          const clean = data[key].replace(/[\r\n]/g, '').trim();
          updates[key] = clean;
        }
      }
      const keys = Object.keys(updates);
      if (!keys.length) throw httpError(422, 'Nenhuma chave válida informada.');
      const envPath = process.env.ZHEP_DB_FILE ? path.join(dbDir, '.env.test') : path.join(root, '.env');
      let existing = '';
      try { existing = await readFile(envPath, 'utf8'); } catch {}
      const lines = existing ? existing.split(/\r?\n/) : [];
      for (const key of keys) {
        const val = updates[key];
        process.env[key] = val;
        const idx = lines.findIndex(line => line.startsWith(`${key}=`));
        if (idx >= 0) lines[idx] = `${key}=${val}`;
        else lines.push(`${key}=${val}`);
      }
      await writeFile(envPath, lines.filter((l, i, arr) => i < arr.length - 1 || l !== '').join('\n') + '\n', 'utf8');
      return reply(res, 200, { ok: true, saved: keys, message: 'Configurações salvas e aplicadas imediatamente!' });
    }
    if (req.method === 'GET' && url.pathname === '/api/system/update-status') {
      const checkedAt = new Date().toISOString();
      let currentSha = '';
      try { currentSha = (await readFile(path.join(root, '.zhep-commit'), 'utf8')).trim(); } catch {}
      if (process.env.ZHEP_OFFLINE_CHECK === '1') {
        return reply(res, 200, { ok: true, offline: true, currentVersion: APP_VERSION, latestVersion: APP_VERSION, currentSha, latestSha: '', updateAvailable: false, checkedAt });
      }
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const headers = { 'User-Agent': 'ZHEP-Studio-Updater' };
        const [pkgRes, commitRes] = await Promise.all([
          fetch(`https://raw.githubusercontent.com/pedroamaralmoreira/zhephunter/main/package.json?t=${Date.now()}`, { headers, signal: ctrl.signal }).catch(() => null),
          fetch('https://api.github.com/repos/pedroamaralmoreira/zhephunter/commits/main', { headers, signal: ctrl.signal }).catch(() => null)
        ]);
        clearTimeout(timer);
        const remotePkg = pkgRes?.ok ? await pkgRes.json().catch(() => null) : null;
        const remoteCommit = commitRes?.ok ? await commitRes.json().catch(() => null) : null;
        const parseSemver = v => String(v || '').replace(/^v/i, '').split('.').map(n => Number.parseInt(n, 10) || 0);
        const compareSemver = (a, b) => {
          const pa = parseSemver(a);
          const pb = parseSemver(b);
          for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
            const diff = (pa[i] || 0) - (pb[i] || 0);
            if (diff !== 0) return diff;
          }
          return 0;
        };
        const latestVersion = remotePkg?.version || APP_VERSION;
        const latestSha = remoteCommit?.sha || '';
        const offline = !remotePkg && !remoteCommit;
        const versionCmp = remotePkg?.version ? compareSemver(remotePkg.version, APP_VERSION) : 0;
        const updateAvailable = !offline && (
          versionCmp > 0 ||
          (versionCmp === 0 && Boolean(currentSha && latestSha && currentSha !== latestSha))
        );
        return reply(res, 200, { ok: true, offline, currentVersion: APP_VERSION, latestVersion, currentSha, latestSha, updateAvailable, checkedAt });
      } catch {
        return reply(res, 200, { ok: true, offline: true, currentVersion: APP_VERSION, latestVersion: APP_VERSION, currentSha, latestSha: '', updateAvailable: false, checkedAt });
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/system/apply-update') {
      if (process.platform === 'win32') {
        const scriptPath = path.join(root, 'scripts', 'open-zhep-app.ps1');
        spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath, '-ForceUpdate'], {
          cwd: root,
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        }).unref();
        return reply(res, 200, { ok: true, message: 'Atualizador do ZHEP Studio aberto! O app vai reiniciar automaticamente.' });
      }
      return reply(res, 200, { ok: true, message: 'Atualizador Steam disponível no app desktop Windows.' });
    }
    if (req.method === 'GET' && url.pathname === '/api/system/countries') {
      return reply(res, 200, getPublicCountryCatalog());
    }
    if (req.method === 'GET' && url.pathname === '/api/portfolio') {
      return reply(res, 200, PORTFOLIO_CASES);
    }
    if (req.method === 'GET' && url.pathname === '/api/office/state') {
      const db = await database();
      const state = await buildOfficeState({ rootDir: root, db });
      return reply(res, 200, state);
    }
    if (req.method === 'GET' && url.pathname === '/api/office/cubicle-feed') {
      const db = await database();
      const state = await buildOfficeState({ rootDir: root, db });
      const mapStatus = s => {
        if (s === 'working' || s === 'reviewing') return 'running';
        if (s === 'waiting_approval') return 'waiting';
        if (s === 'error') return 'error';
        return 'idle';
      };
      return reply(res, 200, {
        company: 'ZHEP DEV',
        agents: (state.agents || []).map(a => ({
          id: a.id,
          name: a.name,
          role: a.role,
          department: a.id === 'hunter' ? 'Comercial' : (a.id === 'atlas' ? 'Gestão' : 'Engenharia'),
          project: 'ZHEP Studio',
          status: mapStatus(a.state),
          task: a.currentTask || ''
        }))
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/agents/atlas/dispatch') {
      const input = await body(req);
      const task = await dispatchAtlasTask({
        rootDir: root,
        title: input.title || input.prompt,
        owner: input.owner || 'dev',
        engine: input.engine || 'codex',
        summary: input.summary || '',
        requiresApproval: Boolean(input.requiresApproval)
      });
      return reply(res, 201, task);
    }
    if (req.method === 'POST' && url.pathname === '/api/agents/reset') {
      const input = await body(req);
      const result = resetAgentState(input.agentId || 'all');
      return reply(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/agents/run') {
      const input = await body(req);
      const owner = String(input.owner || input.agentId || 'dev').toLowerCase();
      const prompt = String(input.prompt || input.title || '').trim();
      if (!prompt) throw httpError(422, 'Descreva o que o agente deve fazer.');

      const db = await database();
      const connSnap = {
        codex: true,
        alerts: Boolean((process.env.NTFY_TOPIC || '').trim() || (process.env.TELEGRAM_BOT_TOKEN || '').trim()),
        paperclip: (await getPaperclipStatus(process.env.PAPERCLIP_URL || 'http://127.0.0.1:3100')).connected,
        cubicle: true
      };

      if (input.async) {
        runAgentTask({ rootDir: root, agentId: owner, prompt, db, connections: connSnap }).catch(err => {
          console.error('[ZHEP agent async]', err);
        });
        return reply(res, 202, {
          ok: true,
          started: true,
          agentId: owner,
          summary: `${owner.toUpperCase()} iniciou a tarefa via Codex! Acompanhe ao vivo no Registro e na Última Entrega.`
        });
      }

      const report = await runAgentTask({ rootDir: root, agentId: owner, prompt, db, connections: connSnap });
      return reply(res, report.ok ? 200 : 202, report);
    }
    if (req.method === 'POST' && url.pathname === '/api/agents/hunter/run') {
      const report = await withDbLock(async () => {
        const db = await database();
        return await runHunterCycle({ db, saveDb: save });
      });
      return reply(res, 200, report);
    }
    if (req.method === 'POST' && url.pathname === '/api/agents/sentinel/run') {
      const report = await runSentinelQA({ rootDir: root });
      return reply(res, report.ok ? 200 : 500, report);
    }
    if (req.method === 'POST' && url.pathname === '/api/agents/scribe/run') {
      const db = await database();
      const report = await runScribeReport({ rootDir: root, db });
      return reply(res, 200, report);
    }
    if (req.method === 'POST' && url.pathname === '/api/agents/dev/run') {
      const input = await body(req);
      const db = await database();
      const report = await runDevCodex({ rootDir: root, prompt: input.prompt || input.title, db });
      return reply(res, report.ok ? 200 : 202, report);
    }
    if (req.method === 'GET' && url.pathname === '/api/overnight/status') {
      return reply(res, 200, { ok: true, ...getOvernightStatus() });
    }
    if (req.method === 'POST' && url.pathname === '/api/overnight/stop') {
      return reply(res, 200, stopOvernightCrew());
    }
    if (req.method === 'POST' && url.pathname === '/api/overnight/start') {
      const input = await body(req);
      const notifySummary = async msg => {
        await withDbLock(async () => {
          const db = await database();
          await registerNotification(db, 'overnight_summary', msg);
        });
      };
      const launchParams = {
        rootDir: root,
        withDbLock,
        readDb: database,
        saveDb: save,
        resolveCampaignId,
        notifySummary,
        options: input
      };
      if (input.async) {
        if (getOvernightStatus().running) {
          return reply(res, 200, { ok: false, alreadyRunning: true, message: 'O Modo Noturno já está trabalhando agora!', status: getOvernightStatus() });
        }
        runOvernightCrew(launchParams).catch(err => console.error('[ZHEP overnight]', err));
        return reply(res, 202, {
          ok: true,
          started: true,
          message: 'Modo Noturno ativado! Hunter, Atlas, Sentinel e Scribe começaram o turno enquanto você descansa.',
          status: getOvernightStatus()
        });
      }
      const resNight = await runOvernightCrew(launchParams);
      return reply(res, resNight.ok ? 200 : 202, resNight);
    }
    if (req.method === 'POST' && url.pathname === '/api/audit') {
      const input = await body(req);
      const audit = await auditWebsite(input.website ?? input.url ?? null, { timeoutMs: input.timeoutMs, lang: input.lang, locale: input.locale });
      return reply(res, 200, audit);
    }
    if (req.method === 'POST' && ['/api/capture/free', '/api/capture/google-places', '/api/capture/serper', '/api/capture/smart'].includes(url.pathname)) {
      const input = await body(req);
      const snapDb = await database();
      const campaignId = resolveCampaignId(snapDb, input.campaignId);
      const campaign = snapDb.campaigns.find(c => c.id === campaignId);
      const baseParams = {
        query: input.query || campaign?.niche || '',
        location: input.location || campaign?.location || '',
        country: input.country || '',
        niche: input.niche || campaign?.niche || '',
        limit: input.limit || 10,
        campaignId,
        existingLeads: snapDb.leads,
        market: input.market || 'auto',
        onlyPotentials: input.onlyPotentials !== false,
        onlyWithoutWebsite: input.onlyWithoutWebsite !== false,
        capturedBy: 'hunter'
      };
      let report;
      if (url.pathname === '/api/capture/free') report = await captureFromOpenStreetMap(baseParams);
      else if (url.pathname === '/api/capture/google-places') report = await captureFromGooglePlaces(baseParams);
      else if (url.pathname === '/api/capture/serper') report = await captureFromSerperMaps(baseParams);
      else report = await captureBestProvider({ ...baseParams, provider: input.provider || 'auto' });

      if (report.created.length > 0) {
        await withDbLock(async () => {
          const db = await database();
          const currentIds = new Set(db.leads.map(l => l.externalId || l.name.toLowerCase()));
          const fresh = report.created.filter(l => !currentIds.has(l.externalId || l.name.toLowerCase()));
          if (fresh.length > 0) {
            db.leads.unshift(...fresh);
            await save(db);
          }
        });
      }
      return reply(res, 201, report);
    }
    if (req.method === 'GET' && url.pathname === '/api/notifications') { const db = await database(); return reply(res, 200, db.notifications || []); }
    if (req.method === 'POST' && url.pathname === '/api/notifications/test') {
      const delivery = await withDbLock(async () => {
        const db = await database();
        const notification = await registerNotification(db, 'test', 'Teste do ZHEP Hunter: seus alertas comerciais estão ativos.');
        return notification.delivery;
      });
      return reply(res, delivery.sent ? 200 : 202, delivery);
    }
    if (req.method === 'GET' && url.pathname === '/api/campaigns') { const db = await database(); return reply(res, 200, db.campaigns); }
    if (req.method === 'GET' && url.pathname === '/api/leads') { const db = await database(); const campaignId = url.searchParams.get('campaignId'); return reply(res, 200, campaignId ? db.leads.filter(l => l.campaignId === campaignId) : db.leads); }

    // Entrada inteligente: empresas locais BR/Internacional (filtro técnico pré-IA) ou vagas Workana/Upwork (human-in-the-loop).
    if (req.method === 'POST' && url.pathname === '/api/leads/intake') {
      const input = await body(req);
      const source = typeof input.source === 'string' && input.source.trim() ? input.source.trim().toLowerCase() : 'manual';
      const isFreelance = source === 'workana' || source === 'upwork';

      const name = typeof input.name === 'string' && input.name.trim()
        ? input.name.trim()
        : (typeof input.title === 'string' && input.title.trim() ? input.title.trim() : '');
      if (!name) return reply(res, 422, { error: isFreelance ? 'Informe o título da vaga.' : 'Informe o nome da empresa/lead.' });

      const description = typeof input.description === 'string' ? input.description.trim() : '';
      const website = typeof input.website === 'string' ? input.website.trim() : '';
      const jobUrl = typeof input.url === 'string' ? input.url.trim() : '';
      const budget = typeof input.budget === 'string' ? input.budget.trim() : '';
      const niche = typeof input.niche === 'string' ? input.niche.trim() : '';
      const rawLocation = typeof input.location === 'string' ? input.location.trim() : '';
      const rawCountry = typeof input.country === 'string' ? input.country.trim().toUpperCase() : '';

      const profile = source === 'upwork'
        ? resolveCountryProfile({ country: rawCountry || 'US', location: rawLocation, market: 'intl' })
        : resolveCountryProfile({ country: rawCountry, location: rawLocation, market: input.market || 'auto' });
      const market = profile.market;
      const country = profile.code;
      const locale = profile.locale;
      const lang = input.lang ? String(input.lang).toLowerCase() : (source === 'upwork' ? 'en' : profile.lang);
      const isEn = lang === 'en';
      const copy = getCaptureCopy({ ...profile, lang, locale });

      let audit = null;
      if (!isFreelance && input.runAudit !== false) {
        audit = await auditWebsite(website || null, { timeoutMs: input.timeoutMs, lang, locale });
      }

      const customEvidence = parseEvidence(input.evidence);
      const evidence = [...customEvidence];
      if (audit) {
        for (const item of audit.evidence) {
          if (!evidence.includes(item)) evidence.push(item);
        }
      }
      if (isFreelance) {
        evidence.unshift(
          isEn
            ? `Upwork job received in human-in-the-loop mode (manual submission after approval).`
            : `Vaga ${source === 'workana' ? 'Workana' : 'Upwork'} recebida em modo human-in-the-loop (envio manual após aprovação).`
        );
        if (budget) evidence.push(isEn ? `Budget: ${budget}.` : `Orçamento informado: ${budget}.`);
        if (jobUrl) evidence.push(isEn ? `Original link: ${jobUrl}` : `Link original: ${jobUrl}`);
      }

      const reason = typeof input.reason === 'string' && input.reason.trim()
        ? input.reason.trim()
        : isFreelance
          ? (description ? description.slice(0, 140) : (isEn ? 'Freelance opportunity awaiting proposal review.' : `Oportunidade ${source} aguardando revisão de proposta.`))
          : (!audit || !audit.hasWebsite
            ? (audit?.socialOnlyUrl ? copy.socialOsm : copy.noSiteOsm)
            : audit.opportunityLevel === 'alta'
              ? copy.highGaps
              : copy.mediumGaps);

      const portfolioMatch = matchPortfolioCase({ name, niche, reason, description, evidence });
      const scored = scoreLeadWithSignals({ reason, evidence, audit, source, description });
      const message = typeof input.message === 'string' && input.message.trim()
        ? input.message.trim()
        : buildDraftMessage({
            name,
            source,
            reason,
            evidence,
            budget,
            jobTitle: typeof input.title === 'string' ? input.title.trim() : name,
            lang,
            locale,
            country,
            location: rawLocation,
            market
          });

      const lead = await withDbLock(async () => {
        const db = await database();
        const campaignId = resolveCampaignId(db, input.campaignId);
        const now = new Date().toISOString();
        const location = rawLocation || (isFreelance ? `Remoto · ${source === 'workana' ? 'Workana' : 'Upwork'}` : profile.name);
        const googleMapsUrl = !isFreelance ? buildGoogleMapsSearchUrl(name, rawLocation || profile.queryCountry) : '';
        const created = {
          id: crypto.randomUUID(),
          campaignId,
          name,
          location,
          country,
          locale,
          market,
          lang,
          source,
          portfolioCase: typeof input.portfolioCase === 'string' && input.portfolioCase.trim()
            ? input.portfolioCase.trim()
            : portfolioMatch.caseName,
          tag: typeof input.tag === 'string' && input.tag.trim() ? input.tag.trim() : scored.tag,
          site: scored.site,
          system: scored.system,
          score: scored.score,
          reason,
          status: 'Novo',
          evidence,
          message,
          alerta_enviado_em: null,
          createdAt: now,
          updatedAt: now
        };
        if (website && !audit?.socialOnlyUrl) created.website = website;
        if (jobUrl) created.url = jobUrl;
        if (googleMapsUrl) created.googleMapsUrl = googleMapsUrl;
        if (budget) created.budget = budget;
        if (description) created.description = description;
        if (audit) created.audit = audit;
        const phoneVal = (typeof input.phone === 'string' && input.phone.trim()) || audit?.detectedPhone || '';
        const emailVal = (typeof input.email === 'string' && input.email.trim()) || audit?.detectedEmail || '';
        const phoneMeta = classifyPhoneNumber(phoneVal, country);
        created.phoneType = phoneMeta.kind;
        created.whatsappLikely = phoneMeta.whatsappLikely;
        if (phoneVal) created.phone = phoneVal;
        if (emailVal) created.email = emailVal;
        const social = extractSocialChannelsFromUrl(audit?.socialOnlyUrl || website || '');
        const igVal = (typeof input.instagramUrl === 'string' && input.instagramUrl.trim()) || social.instagramUrl;
        const fbVal = (typeof input.facebookUrl === 'string' && input.facebookUrl.trim()) || social.facebookUrl;
        const liVal = (typeof input.linkedinUrl === 'string' && input.linkedinUrl.trim()) || social.linkedinUrl;
        if (igVal) created.instagramUrl = igVal;
        if (fbVal) created.facebookUrl = fbVal;
        if (liVal) created.linkedinUrl = liVal;

        db.leads.unshift(created);
        await save(db);
        return created;
      });
      return reply(res, 201, lead);
    }

    if (req.method === 'POST' && url.pathname === '/api/leads') {
      const input = await body(req);
      const name = typeof input.name === 'string' ? input.name.trim() : '';
      if (!name) return reply(res, 422, { error: 'Informe o nome do lead.' });

      const lead = await withDbLock(async () => {
        const db = await database();
        const campaignId = resolveCampaignId(db, input.campaignId);
        const location = typeof input.location === 'string' && input.location.trim() ? input.location.trim() : 'Não informada';
        const profile = resolveCountryProfile({ country: input.country || '', location, market: input.market || 'auto' });
        const reason = typeof input.reason === 'string' && input.reason.trim() ? input.reason.trim() : 'Oportunidade cadastrada via API.';
        const evidence = parseEvidence(input.evidence);
        const status = typeof input.status === 'string' && input.status.trim() ? input.status.trim() : 'Novo';
        const source = typeof input.source === 'string' && input.source.trim() ? input.source.trim() : 'manual';
        const portfolioMatch = matchPortfolioCase({ name, reason, evidence, niche: input.niche || '' });
        const portfolioCase = typeof input.portfolioCase === 'string' && input.portfolioCase.trim()
          ? input.portfolioCase.trim()
          : portfolioMatch.caseName;
        const message = typeof input.message === 'string' ? input.message.trim() : '';
        const computed = scoreLead({ reason, evidence, source });
        const site = input.site !== undefined ? (clampScore(input.site) ?? computed.site) : computed.site;
        const system = input.system !== undefined ? (clampScore(input.system) ?? computed.system) : computed.system;
        const score = input.score !== undefined ? (clampScore(input.score) ?? Math.max(site, system)) : Math.max(site, system);
        const tag = typeof input.tag === 'string' && input.tag.trim() ? input.tag.trim() : computed.tag;
        const now = new Date().toISOString();

        const created = {
          id: crypto.randomUUID(),
          campaignId,
          name,
          location,
          country: profile.code,
          locale: profile.locale,
          market: profile.market,
          lang: profile.lang,
          source,
          portfolioCase,
          tag,
          site,
          system,
          score,
          reason,
          status,
          evidence,
          message,
          alerta_enviado_em: null,
          createdAt: now,
          updatedAt: now
        };
        for (const field of ['website', 'url', 'phone', 'email', 'budget', 'description']) {
          if (typeof input[field] === 'string' && input[field].trim()) created[field] = input[field].trim();
        }

        db.leads.unshift(created);
        const notified = await notifyLeadApprovalIfNeeded(db, created, null);
        if (!notified) await save(db);
        return created;
      });
      return reply(res, 201, lead);
    }
    if (req.method === 'POST' && url.pathname === '/api/campaigns') {
      const input = await body(req);
      if (!input.name || !input.niche || !input.location || !input.offer) return reply(res, 422, { error: 'Preencha nome, nicho, localidade e oferta.' });
      const campaign = await withDbLock(async () => {
        const db = await database();
        const created = { id: crypto.randomUUID(), name: input.name.trim(), niche: input.niche.trim(), location: input.location.trim(), offer: input.offer, active: true, createdAt: new Date().toISOString() };
        db.campaigns.unshift(created);
        await save(db);
        return created;
      });
      return reply(res, 201, campaign);
    }
    if (req.method === 'POST' && url.pathname === '/api/leads/clear-demo') {
      const result = await withDbLock(async () => {
        const db = await database();
        const before = (db.leads || []).length;
        db.leads = (db.leads || []).filter(l => !DEMO_LEAD_IDS.has(l.id));
        const removed = before - db.leads.length;
        await save(db);
        return { ok: true, removed, remaining: db.leads.length };
      });
      return reply(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/leads/clear-with-site') {
      const result = await withDbLock(async () => {
        const db = await database();
        const before = (db.leads || []).length;
        db.leads = (db.leads || []).filter(l => {
          if (l.status === 'Aprovado') return true;
          if (l.source === 'workana' || l.source === 'upwork') return true;
          const hasActiveSite = Boolean(l.website && String(l.website).trim()) && (!l.audit || (l.audit.hasWebsite !== false && l.audit.reachable !== false));
          return !hasActiveSite;
        });
        const removed = before - db.leads.length;
        await save(db);
        return { ok: true, removed, remaining: db.leads.length };
      });
      return reply(res, 200, result);
    }
    const leadMatch = url.pathname.match(/^\/api\/leads\/([^/]+)(?:\/(analyze|regenerate-message|enrich-channels))?$/);
    if (leadMatch) {
      if (req.method === 'POST' && leadMatch[2] === 'enrich-channels') {
        const snapDb = await database();
        const existing = snapDb.leads.find(item => item.id === leadMatch[1]);
        if (!existing) return reply(res, 404, { error: 'Lead não encontrado.' });

        const enrichRes = await enrichLeadChannels(existing);
        const updatedLead = await withDbLock(async () => {
          const db = await database();
          const lead = db.leads.find(item => item.id === leadMatch[1]);
          if (!lead) throw httpError(404, 'Lead não encontrado.');
          const d = enrichRes.discovered;
          let changed = false;
          if (d.email && !lead.email) { lead.email = d.email; changed = true; }
          if (d.instagramUrl && !lead.instagramUrl) { lead.instagramUrl = d.instagramUrl; changed = true; }
          if (d.facebookUrl && !lead.facebookUrl) { lead.facebookUrl = d.facebookUrl; changed = true; }
          if (d.linkedinUrl && !lead.linkedinUrl) { lead.linkedinUrl = d.linkedinUrl; changed = true; }
          if (d.mobilePhone && (!lead.phone || !lead.whatsappLikely)) {
            lead.phone = d.mobilePhone;
            changed = true;
          }
          const phoneMeta = classifyPhoneNumber(lead.phone || '', lead.country || 'BR');
          lead.phoneType = phoneMeta.kind;
          lead.whatsappLikely = phoneMeta.whatsappLikely;
          if (changed) {
            lead.updatedAt = new Date().toISOString();
            await save(db);
          }
          return lead;
        });
        return reply(res, 200, {
          ok: true,
          usedSerper: enrichRes.usedSerper,
          foundCount: enrichRes.foundCount,
          notes: enrichRes.notes,
          recommendedChannel: getRecommendedChannel(updatedLead),
          lead: updatedLead
        });
      }
      if (req.method === 'POST' && leadMatch[2] === 'regenerate-message') {
        const input = await body(req);
        const requestedChannel = typeof input.channel === 'string' && input.channel.trim() ? input.channel.trim().toLowerCase() : 'whatsapp';
        const shouldSave = input.save !== false;
        const result = await withDbLock(async () => {
          const db = await database();
          const lead = db.leads.find(item => item.id === leadMatch[1]);
          if (!lead) throw httpError(404, 'Lead não encontrado.');
          const profile = resolveCountryProfile({ country: lead.country, location: lead.location, market: lead.market });
          lead.country = profile.code;
          lead.locale = profile.locale;
          lead.market = profile.market;
          lead.lang = lead.source === 'upwork' ? 'en' : profile.lang;
          const activeChannel = requestedChannel === 'auto' ? getRecommendedChannel(lead) : requestedChannel;
          const copyObj = buildChannelCopy(lead, activeChannel);
          if (shouldSave) {
            lead.message = copyObj.body;
            if (copyObj.subject) lead.emailSubject = copyObj.subject;
            lead.updatedAt = new Date().toISOString();
            await save(db);
          }
          return { ...lead, channelCopy: copyObj };
        });
        return reply(res, 200, result);
      }
      if (req.method === 'GET' && !leadMatch[2]) {
        const db = await database();
        const lead = db.leads.find(item => item.id === leadMatch[1]);
        if (!lead) return reply(res, 404, { error: 'Lead não encontrado.' });
        return reply(res, 200, lead);
      }
      if (req.method === 'DELETE' && !leadMatch[2]) {
        const removed = await withDbLock(async () => {
          const db = await database();
          const idx = db.leads.findIndex(item => item.id === leadMatch[1]);
          if (idx < 0) throw httpError(404, 'Lead não encontrado.');
          const [deleted] = db.leads.splice(idx, 1);
          await save(db);
          return deleted;
        });
        return reply(res, 200, { ok: true, deletedId: removed.id });
      }
      if (req.method === 'PATCH' && !leadMatch[2]) {
        const input = await body(req);
        const updated = await withDbLock(async () => {
          const db = await database();
          const lead = db.leads.find(item => item.id === leadMatch[1]);
          if (!lead) throw httpError(404, 'Lead não encontrado.');

          const previousStatus = lead.status;
          if (typeof input.status === 'string' && input.status.trim()) lead.status = input.status.trim();
          if (typeof input.message === 'string') lead.message = input.message;
          if (typeof input.emailSubject === 'string') lead.emailSubject = input.emailSubject.trim();
          if (typeof input.name === 'string' && input.name.trim()) lead.name = input.name.trim();
          if (typeof input.location === 'string' && input.location.trim()) lead.location = input.location.trim();
          if (typeof input.reason === 'string') lead.reason = input.reason.trim();
          if (typeof input.tag === 'string' && input.tag.trim()) lead.tag = input.tag.trim();
          if (input.evidence !== undefined) lead.evidence = parseEvidence(input.evidence);
          if (typeof input.country === 'string' && input.country.trim()) {
            const prof = resolveCountryProfile({ country: input.country, location: lead.location });
            lead.country = prof.code;
            lead.locale = prof.locale;
            lead.market = prof.market;
            lead.lang = prof.lang;
          }
          for (const field of ['source', 'website', 'url', 'phone', 'email', 'instagramUrl', 'facebookUrl', 'linkedinUrl', 'portfolioCase', 'budget', 'description']) {
            if (typeof input[field] === 'string') lead[field] = input[field].trim();
          }
          const phoneMeta = classifyPhoneNumber(lead.phone || '', lead.country || 'BR');
          lead.phoneType = phoneMeta.kind;
          lead.whatsappLikely = phoneMeta.whatsappLikely;
          lead.updatedAt = new Date().toISOString();

          const notified = await notifyLeadApprovalIfNeeded(db, lead, previousStatus);
          if (!notified) await save(db);
          return lead;
        });
        return reply(res, 200, updated);
      }
      if (req.method === 'POST' && leadMatch[2] === 'analyze') {
        const snapDb = await database();
        const existing = snapDb.leads.find(item => item.id === leadMatch[1]);
        if (!existing) return reply(res, 404, { error: 'Lead não encontrado.' });

        const existingProfile = resolveCountryProfile({ country: existing.country, location: existing.location, market: existing.market });
        const targetUrl = existing.website || existing.audit?.socialOnlyUrl || null;
        let freshAudit = null;
        if (existing.source !== 'workana' && existing.source !== 'upwork') {
          freshAudit = await auditWebsite(targetUrl, { lang: existing.lang || existingProfile.lang, locale: existing.locale || existingProfile.locale });
        }

        const analyzed = await withDbLock(async () => {
          const db = await database();
          const lead = db.leads.find(item => item.id === leadMatch[1]);
          if (!lead) throw httpError(404, 'Lead não encontrado.');
          const profile = resolveCountryProfile({ country: lead.country, location: lead.location, market: lead.market });
          const copy = getCaptureCopy(profile);
          if (freshAudit) {
            lead.audit = freshAudit;
            if (freshAudit.socialOnlyUrl) lead.website = '';
            if (!lead.phone && freshAudit.detectedPhone) lead.phone = freshAudit.detectedPhone;
            if (!lead.email && freshAudit.detectedEmail) lead.email = freshAudit.detectedEmail;
            if (Array.isArray(freshAudit.evidence) && freshAudit.evidence.length) {
              lead.evidence = [...freshAudit.evidence];
            }
            lead.reason = !freshAudit.hasWebsite
              ? (freshAudit.socialOnlyUrl ? copy.socialOsm : copy.noSiteOsm)
              : freshAudit.opportunityLevel === 'alta'
                ? copy.highGaps
                : copy.mediumGaps;
            if (lead.status === 'Novo') {
              lead.message = buildDraftMessage({
                name: lead.name,
                source: lead.source || 'manual',
                reason: lead.reason,
                evidence: lead.evidence,
                budget: lead.budget || '',
                lang: lead.lang || profile.lang,
                locale: lead.locale || profile.locale,
                country: lead.country || profile.code,
                location: lead.location || '',
                market: lead.market || profile.market
              });
            }
          }
          const portfolioMatch = matchPortfolioCase({
            name: lead.name,
            reason: lead.reason,
            description: lead.description || '',
            evidence: lead.evidence || []
          });
          if (!lead.portfolioCase) lead.portfolioCase = portfolioMatch.caseName;
          Object.assign(lead, scoreLead(lead), { updatedAt: new Date().toISOString() });
          await save(db);
          return lead;
        });
        return reply(res, 200, analyzed);
      }
    }
    if (req.method === 'GET' && (url.pathname === '/office' || url.pathname.startsWith('/office/'))) {
      const subPath = url.pathname === '/office' || url.pathname === '/office/' ? 'index.html' : url.pathname.slice('/office/'.length);
      return await serveStaticFrom(officeDir, subPath, res);
    }
    if (req.method === 'GET') {
      return await serveStaticFrom(publicDir, url.pathname, res);
    }
    reply(res, 405, { error: 'Método não permitido.' });
  } catch (error) {
    if (error?.statusCode) return reply(res, error.statusCode, { error: error.message });
    console.error(error);
    reply(res, 500, { error: 'Erro interno do Radar.' });
  }
});

server.listen(port, listenHost, () => {
  const mob = getMobileAccessInfo(port);
  console.log(`ZHEP Studio v${APP_VERSION} em http://127.0.0.1:${port}${mob.lanUrl ? ` (Wi-Fi Celular: ${mob.lanUrl} · PIN ${mob.pin})` : ''}`);
  if (process.platform === 'win32' && !process.env.ZHEP_DB_FILE) {
    const shortcutScript = path.join(root, 'scripts', 'install-desktop-shortcut.ps1');
    spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', shortcutScript], {
      cwd: root,
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    }).unref();
  }
});

const shutdown = () => {
  stopMobileTunnel(port);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
