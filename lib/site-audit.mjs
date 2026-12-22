// Filtro técnico determinístico (Node puro, zero tokens de IA).
// Verifica conectividade HTTP/HTTPS, tempo de resposta, sinais mobile e CTA de contato.

const DEFAULT_TIMEOUT_MS = 8000;

function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

async function fetchWithTiming(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = performance.now();
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'ZHEP-Hunter-Audit/1.0 (+https://zhep.dev)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'
      }
    });
    const elapsedMs = Math.round(performance.now() - startedAt);
    const contentType = response.headers.get('content-type') || '';
    let html = '';
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      const text = await response.text();
      html = text.slice(0, 120_000);
    }
    return {
      ok: response.ok,
      status: response.status,
      finalUrl: response.url || url,
      elapsedMs,
      html
    };
  } finally {
    clearTimeout(timer);
  }
}

function analyzeHtml(html) {
  const lower = html.toLowerCase();
  const hasViewport = /<meta[^>]+name=["']?viewport["']?[^>]*>/i.test(html);
  const hasResponsiveCss = /@media\s*\([^)]*(max-width|min-width)/i.test(html) || lower.includes('tailwind') || lower.includes('bootstrap');
  const hasWhatsAppCta = /(wa\.me\/|api\.whatsapp\.com|whatsapp)/i.test(html);
  const hasForm = /<form[\s>]/i.test(html);
  const titleMatch = html.match(/<title[^>]*>([^<]{1,160})<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;

  return {
    title,
    mobileFriendly: hasViewport || hasResponsiveCss,
    hasViewport,
    hasWhatsAppCta,
    hasForm
  };
}

export async function auditWebsite(rawUrl, options = {}) {
  const timeoutMs = Number(options.timeoutMs || DEFAULT_TIMEOUT_MS);
  const normalized = normalizeUrl(rawUrl);

  if (!normalized) {
    return {
      checkedAt: new Date().toISOString(),
      hasWebsite: false,
      reachable: false,
      https: false,
      statusCode: null,
      responseTimeMs: null,
      mobileFriendly: false,
      hasWhatsAppCta: false,
      hasForm: false,
      needsAiQualification: true,
      opportunityLevel: 'alta',
      evidence: ['Não foi identificado um domínio próprio ou site ativo para o negócio.']
    };
  }

  let result = null;
  let errorMessage = null;
  let usedHttpFallback = false;

  try {
    result = await fetchWithTiming(normalized, timeoutMs);
  } catch (err) {
    errorMessage = err?.name === 'AbortError' ? `Timeout acima de ${timeoutMs}ms.` : (err?.message || 'Falha de conexão HTTPS.');
    // Se falhou em HTTPS padrão, testa fallback HTTP para detectar site sem SSL válido.
    if (normalized.startsWith('https://')) {
      const httpUrl = normalized.replace(/^https:\/\//i, 'http://');
      try {
        result = await fetchWithTiming(httpUrl, timeoutMs);
        usedHttpFallback = true;
        errorMessage = null;
      } catch (httpErr) {
        errorMessage = httpErr?.name === 'AbortError' ? `Timeout acima de ${timeoutMs}ms.` : (httpErr?.message || errorMessage);
      }
    }
  }

  if (!result) {
    return {
      checkedAt: new Date().toISOString(),
      url: normalized,
      hasWebsite: true,
      reachable: false,
      https: false,
      statusCode: null,
      responseTimeMs: null,
      mobileFriendly: false,
      hasWhatsAppCta: false,
      hasForm: false,
      error: errorMessage,
      needsAiQualification: true,
      opportunityLevel: 'alta',
      evidence: [`Site informado (${normalized}) indisponível ou com erro técnico: ${errorMessage}`]
    };
  }

  const https = result.finalUrl.startsWith('https://') && !usedHttpFallback;
  const htmlSignals = analyzeHtml(result.html);
  const slow = result.elapsedMs > 2500;
  const evidence = [];

  if (!result.ok) {
    evidence.push(`Site respondeu com status HTTP ${result.status} (${result.elapsedMs} ms).`);
  } else {
    evidence.push(`Site acessível (${https ? 'HTTPS' : 'HTTP sem SSL'}) em ${result.elapsedMs} ms.`);
  }
  if (!https) evidence.push('Site sem HTTPS válido (alerta de segurança no navegador).');
  if (slow) evidence.push(`Tempo de resposta lento (${result.elapsedMs} ms), prejudicando conversão mobile.`);
  if (!htmlSignals.mobileFriendly) evidence.push('Não foi identificada meta viewport ou adaptação mobile clara.');
  if (!htmlSignals.hasWhatsAppCta && !htmlSignals.hasForm) {
    evidence.push('Sem CTA evidente de WhatsApp ou formulário de orçamento na página inicial.');
  } else if (!htmlSignals.hasWhatsAppCta) {
    evidence.push('Há formulário genérico, sem atalho direto para orçamento no WhatsApp.');
  }

  const issueCount =
    (!result.ok ? 2 : 0) +
    (!https ? 2 : 0) +
    (slow ? 1 : 0) +
    (!htmlSignals.mobileFriendly ? 2 : 0) +
    (!htmlSignals.hasWhatsAppCta ? 1 : 0);

  const opportunityLevel = issueCount >= 3 ? 'alta' : issueCount >= 1 ? 'media' : 'baixa';

  return {
    checkedAt: new Date().toISOString(),
    url: normalized,
    finalUrl: result.finalUrl,
    hasWebsite: true,
    reachable: result.ok,
    https,
    statusCode: result.status,
    responseTimeMs: result.elapsedMs,
    title: htmlSignals.title,
    mobileFriendly: htmlSignals.mobileFriendly,
    hasViewport: htmlSignals.hasViewport,
    hasWhatsAppCta: htmlSignals.hasWhatsAppCta,
    hasForm: htmlSignals.hasForm,
    issueCount,
    opportunityLevel,
    // Só aciona IA quando há sinal técnico concreto de oportunidade (economiza tokens)
    needsAiQualification: issueCount >= 1,
    evidence
  };
}
