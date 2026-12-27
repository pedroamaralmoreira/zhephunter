// Controle Móvel Seguro do ZHEP Studio:
// 1) Acesso instantâneo no Wi-Fi de casa (LAN IPv4 + QR Code + PWA instalável)
// 2) Acesso 4G/5G de qualquer lugar 100% GRÁTIS via Cloudflare Quick Tunnel (cloudflared — zero conta, zero cartão)
// 3) Autenticação por PIN de 6 dígitos + Cookie HttpOnly obrigatória para qualquer acesso fora do próprio PC (localhost entra direto)

import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { access, chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { generateQrSvg } from './qr-svg.mjs';

const COOKIE_NAME = 'zhep_session';
const VIRTUAL_IFACE_REGEX = /(docker|br-|veth|virbr|wsl|hyper-v|vethernet|virtualbox|vmware|tailscale|zerotier|hamachi|loopback|utun|tun\d)/i;

const authState = {
  pin: '',
  token: ''
};

const failedPinAttempts = new Map(); // ip -> [timestamps]

const tunnelState = {
  proc: null,
  running: false,
  starting: false,
  url: '',
  startedAt: null,
  error: '',
  binaryPath: ''
};

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function generatePin() {
  return String(crypto.randomInt(100000, 999999));
}

function generateToken() {
  return crypto.randomBytes(18).toString('hex');
}

async function persistEnvKeys(rootDir, pairs) {
  // Não suja o .env real durante testes automatizados isolados
  if (process.env.ZHEP_DB_FILE && process.env.ZHEP_OFFLINE_CHECK === '1') return;
  const envPath = path.join(rootDir, '.env');
  let lines = [];
  try {
    lines = (await readFile(envPath, 'utf8')).split(/\r?\n/);
  } catch {
    lines = [];
  }
  for (const [key, val] of Object.entries(pairs)) {
    const clean = String(val ?? '').replace(/[\r\n]/g, '').trim();
    const idx = lines.findIndex(l => l.startsWith(`${key}=`));
    if (idx >= 0) lines[idx] = `${key}=${clean}`;
    else lines.push(`${key}=${clean}`);
  }
  await writeFile(envPath, `${lines.filter((l, i, arr) => i < arr.length - 1 || l !== '').join('\n')}\n`, 'utf8');
}

export async function ensureMobileCredentials(rootDir) {
  let dirty = false;
  let pin = String(process.env.ZHEP_MOBILE_PIN || '').trim();
  let token = String(process.env.ZHEP_MOBILE_TOKEN || '').trim();
  if (!/^\d{6}$/.test(pin)) {
    pin = generatePin();
    process.env.ZHEP_MOBILE_PIN = pin;
    dirty = true;
  }
  if (token.length < 24) {
    token = generateToken();
    process.env.ZHEP_MOBILE_TOKEN = token;
    dirty = true;
  }
  authState.pin = pin;
  authState.token = token;
  if (dirty) {
    await persistEnvKeys(rootDir, { ZHEP_MOBILE_PIN: pin, ZHEP_MOBILE_TOKEN: token }).catch(() => {});
  }
  return { pin, token };
}

export async function rotateMobileCredentials(rootDir) {
  const pin = generatePin();
  const token = generateToken();
  process.env.ZHEP_MOBILE_PIN = pin;
  process.env.ZHEP_MOBILE_TOKEN = token;
  authState.pin = pin;
  authState.token = token;
  failedPinAttempts.clear();
  await persistEnvKeys(rootDir, { ZHEP_MOBILE_PIN: pin, ZHEP_MOBILE_TOKEN: token }).catch(() => {});
  return { pin, token };
}

export function getMobileToken() {
  return authState.token || String(process.env.ZHEP_MOBILE_TOKEN || '').trim();
}

export function getMobilePin() {
  return authState.pin || String(process.env.ZHEP_MOBILE_PIN || '').trim();
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function buildSessionCookie(token, isHttps = false) {
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=2592000'
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export function isRequestHttps(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https' || Boolean(req.headers['cf-ray']);
}

export function isLocalPcRequest(req) {
  const remote = String(req.socket?.remoteAddress || '');
  const isLoopbackIp = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (!isLoopbackIp) return false;

  // Tráfego vindo de túnel (Cloudflare / proxy reverso) conecta por 127.0.0.1 mas traz headers ou Host externo!
  if (req.headers['cf-ray'] || req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['x-forwarded-host']) {
    return false;
  }
  const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

export function isAuthorizedRequest(req, url) {
  if (isLocalPcRequest(req)) return { authorized: true, via: 'local' };

  const expected = getMobileToken();
  if (!expected) return { authorized: false, via: 'none' };

  const queryToken = url?.searchParams?.get('token') || '';
  if (queryToken && safeEqual(queryToken, expected)) {
    return { authorized: true, via: 'query_token', shouldSetCookie: true };
  }

  const cookies = parseCookies(req.headers.cookie || '');
  if (cookies[COOKIE_NAME] && safeEqual(cookies[COOKIE_NAME], expected)) {
    return { authorized: true, via: 'cookie' };
  }

  const authHeader = String(req.headers.authorization || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (safeEqual(bearer, expected)) return { authorized: true, via: 'bearer' };
  }

  return { authorized: false, via: 'none' };
}

export function getClientIp(req) {
  const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
  if (cfIp) return cfIp;
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (xff) return xff;
  return String(req.socket?.remoteAddress || 'unknown');
}

export function verifyPinAttempt(ip, pinInput) {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (failedPinAttempts.get(ip) || []).filter(ts => now - ts < windowMs);
  if (recent.length >= 8) {
    failedPinAttempts.set(ip, recent);
    return { ok: false, rateLimited: true, error: 'Muitas tentativas seguidas. Aguarde 1 minuto e tente novamente.' };
  }

  const expected = getMobilePin();
  const clean = String(pinInput || '').replace(/\D/g, '');
  if (expected && safeEqual(clean, expected)) {
    failedPinAttempts.delete(ip);
    return { ok: true, token: getMobileToken() };
  }

  recent.push(now);
  failedPinAttempts.set(ip, recent);
  return { ok: false, rateLimited: false, error: 'PIN incorreto. Veja o PIN de 6 dígitos na aba "Celular" do ZHEP Studio no PC.' };
}

export function getLanIps() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(ifaces)) {
    if (!Array.isArray(list) || VIRTUAL_IFACE_REGEX.test(name)) continue;
    for (const addr of list) {
      if (!addr || addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local sem DHCP
      const priority = addr.address.startsWith('192.168.') ? 1 : (addr.address.startsWith('10.') ? 2 : 3);
      candidates.push({ name, address: addr.address, priority });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates;
}

function getCloudflaredTargetPath(rootDir) {
  if (process.env.ZHEP_CLOUDFLARED_BIN) return process.env.ZHEP_CLOUDFLARED_BIN;
  if (process.platform === 'win32') {
    const driveRoot = path.parse(rootDir).root || 'E:\\';
    return path.join(driveRoot, 'dev', 'zhep', 'tools', 'cloudflared.exe');
  }
  return path.join(rootDir, 'tools', 'cloudflared');
}

async function resolveCloudflaredBinary(rootDir) {
  const customPath = getCloudflaredTargetPath(rootDir);
  try {
    await access(customPath);
    return customPath;
  } catch {}

  // Tenta encontrar no PATH do sistema
  const cmdName = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  const foundInPath = await new Promise(resolve => {
    const probe = spawn(cmdName, ['--version'], { stdio: 'ignore', windowsHide: true });
    probe.on('error', () => resolve(null));
    probe.on('exit', code => resolve(code === 0 ? cmdName : null));
  });
  if (foundInPath) return foundInPath;
  return null;
}

async function downloadCloudflared(targetPath) {
  let asset = '';
  if (process.platform === 'win32') {
    asset = process.arch === 'arm64' ? 'cloudflared-windows-arm64.exe' : 'cloudflared-windows-amd64.exe';
  } else if (process.platform === 'linux') {
    asset = process.arch === 'arm64' ? 'cloudflared-linux-arm64' : 'cloudflared-linux-amd64';
  } else if (process.platform === 'darwin') {
    throw new Error('No macOS, instale cloudflared via "brew install cloudflared".');
  } else {
    throw new Error(`Plataforma ${process.platform} não suportada para download automático do cloudflared.`);
  }

  const downloadUrl = `https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}`;
  await mkdir(path.dirname(targetPath), { recursive: true });
  const res = await fetch(downloadUrl, {
    redirect: 'follow',
    signal: AbortSignal.timeout(90_000),
    headers: { 'User-Agent': 'ZHEP-Studio/0.9.0' }
  });
  if (!res.ok || !res.body) {
    throw new Error(`Não foi possível baixar o componente gratuito de acesso remoto (HTTP ${res.status}).`);
  }
  const tmpPath = `${targetPath}.download`;
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmpPath));
  const { rename } = await import('node:fs/promises');
  await rename(tmpPath, targetPath);
  if (process.platform !== 'win32') await chmod(targetPath, 0o755);
  return targetPath;
}

export async function startMobileTunnel({ rootDir, port, onPublicUrl = null }) {
  if (tunnelState.running && tunnelState.url) {
    return { ok: true, alreadyRunning: true, url: tunnelState.url, info: getMobileAccessInfo(port) };
  }
  if (tunnelState.starting) {
    return { ok: false, starting: true, error: 'O acesso 4G/5G já está sendo inicializado...' };
  }

  tunnelState.starting = true;
  tunnelState.error = '';

  try {
    let bin = await resolveCloudflaredBinary(rootDir);
    if (!bin) {
      const target = getCloudflaredTargetPath(rootDir);
      bin = await downloadCloudflared(target);
    }
    tunnelState.binaryPath = bin;

    const publicUrl = await new Promise((resolve, reject) => {
      const args = ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'];
      const proc = spawn(bin, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true
      });
      tunnelState.proc = proc;

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { proc.kill(); } catch {}
          reject(new Error('Tempo esgotado aguardando o link HTTPS do túnel Cloudflare.'));
        }
      }, 28_000);

      const scan = chunk => {
        const text = chunk.toString('utf8');
        const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
        if (match && !settled) {
          settled = true;
          clearTimeout(timer);
          resolve(match[0]);
        }
      };

      proc.stdout.on('data', scan);
      proc.stderr.on('data', scan);
      proc.on('error', err => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
      proc.on('exit', code => {
        tunnelState.running = false;
        tunnelState.proc = null;
        tunnelState.url = '';
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`O túnel encerrou antes de conectar (código ${code ?? '?'}).`));
        }
      });
    });

    tunnelState.running = true;
    tunnelState.url = publicUrl;
    tunnelState.startedAt = new Date().toISOString();
    tunnelState.error = '';

    const info = getMobileAccessInfo(port);
    if (typeof onPublicUrl === 'function') {
      await onPublicUrl(info).catch(() => {});
    }
    return { ok: true, url: publicUrl, info };
  } catch (err) {
    tunnelState.error = err.message || 'Não foi possível ligar o túnel 4G/5G.';
    tunnelState.running = false;
    tunnelState.url = '';
    return { ok: false, error: tunnelState.error, info: getMobileAccessInfo(port) };
  } finally {
    tunnelState.starting = false;
  }
}

export function stopMobileTunnel(port = 5050) {
  if (tunnelState.proc) {
    try { tunnelState.proc.kill(); } catch {}
  }
  tunnelState.proc = null;
  tunnelState.running = false;
  tunnelState.starting = false;
  tunnelState.url = '';
  tunnelState.startedAt = null;
  tunnelState.error = '';
  return { ok: true, info: getMobileAccessInfo(port) };
}

export function getActiveMobileLink(port = 5050) {
  const token = getMobileToken();
  if (tunnelState.running && tunnelState.url) {
    return `${tunnelState.url}/?token=${encodeURIComponent(token)}`;
  }
  const lan = getLanIps()[0];
  if (lan) {
    return `http://${lan.address}:${port}/?token=${encodeURIComponent(token)}`;
  }
  return '';
}

export function getMobileAccessInfo(port = 5050) {
  const token = getMobileToken();
  const pin = getMobilePin();
  const lanIps = getLanIps();
  const primaryLan = lanIps[0]?.address || '';
  const lanUrl = primaryLan ? `http://${primaryLan}:${port}` : '';
  const lanAuthUrl = lanUrl && token ? `${lanUrl}/?token=${encodeURIComponent(token)}` : lanUrl;
  const tunnelUrl = tunnelState.running ? tunnelState.url : '';
  const tunnelAuthUrl = tunnelUrl && token ? `${tunnelUrl}/?token=${encodeURIComponent(token)}` : '';

  const activeUrl = tunnelUrl || lanUrl;
  const activeAuthUrl = tunnelAuthUrl || lanAuthUrl;

  let lanQrSvg = '';
  let tunnelQrSvg = '';
  try { if (lanAuthUrl) lanQrSvg = generateQrSvg(lanAuthUrl); } catch {}
  try { if (tunnelAuthUrl) tunnelQrSvg = generateQrSvg(tunnelAuthUrl); } catch {}

  return {
    pin,
    lanIp: primaryLan,
    lanUrl,
    lanAuthUrl,
    lanQrSvg,
    allLanUrls: lanIps.map(item => ({ name: item.name, url: `http://${item.address}:${port}` })),
    tunnel: {
      running: tunnelState.running,
      starting: tunnelState.starting,
      url: tunnelUrl,
      authUrl: tunnelAuthUrl,
      qrSvg: tunnelQrSvg,
      startedAt: tunnelState.startedAt,
      error: tunnelState.error
    },
    activeMode: tunnelUrl ? 'tunnel_4g' : (lanUrl ? 'wifi_lan' : 'local_only'),
    activeUrl,
    activeAuthUrl,
    activeQrSvg: tunnelQrSvg || lanQrSvg
  };
}
