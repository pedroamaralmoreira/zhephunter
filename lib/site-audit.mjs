// Filtro técnico determinístico (Node puro, zero tokens de IA).
// Verifica conectividade HTTP/HTTPS, tempo de resposta, sinais mobile, CTA real (BR + Intl),
// detecta domínios institucionais/franquias/WAF, trata redes sociais/diretórios como "sem site próprio",
// detecta domínios estacionados/expirados e extrai WhatsApp/telefone/e-mail públicos da homepage.

const DEFAULT_TIMEOUT_MS = 8000;

const INSTITUTIONAL_TLD_REGEX = /\.(gov|gov\.[a-z]{2}|gob\.[a-z]{2}|gouv\.[a-z]{2}|mil|mil\.[a-z]{2}|edu|edu\.[a-z]{2}|ac\.uk|leg\.br|jus\.br|mp\.br|def\.br|tc\.br|int)$/i;
const FRANCHISE_LOCATOR_PATH_REGEX = /\/(lojas|unidades|filiais|agencias|stores|locations|branches|clinics|dealers|store-locator|find-a-location)\/[a-z0-9-]+/i;
const SOCIAL_OR_DIRECTORY_HOSTS = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|linktr\.ee|bio\.site|beacons\.ai|taplink\.cc|lnk\.bio|heylink\.me|tiktok\.com|linkedin\.com|x\.com|twitter\.com|youtube\.com|wa\.me|whatsapp\.com|t\.me|ifood\.com\.br|anota\.ai|goomer\.app|yelp\.com|tripadvisor\.com|doctoralia\.com\.br|booksy\.com|fresha\.com|business\.site|sites\.google\.com|g\.page)$/i;
const PARKED_OR_SUSPENDED_REGEX = /(domain for sale|buy this domain|this domain is parked|account suspended|site em constru[çc][ãa]o|website expired|hugedomains|sedoparking|afternic|dan\.com|p[áa]gina em manuten[çc][ãa]o)/i;
const MODERN_SPA_REGEX = /(__NEXT_DATA__|__NUXT__|cdn\.shopify\.com|webflow\.com|framer\.com|squarespace\.com|gatsby-focus-wrapper)/i;
const WAF_BLOCK_REGEX = /(just a moment|attention required!\s*\|\s*cloudflare|checking your browser|enable javascript and cookies to continue|access denied.*akamai|incapsula incident)/i;

function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function classifyUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    if (INSTITUTIONAL_TLD_REGEX.test(host)) return 'institutional';
    if (SOCIAL_OR_DIRECTORY_HOSTS.test(host)) return 'social_only';
    if (FRANCHISE_LOCATOR_PATH_REGEX.test(parsed.pathname)) return 'franchise_locator';
    return 'website';
  } catch {
    return 'website';
  }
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
        'User-Agent': 'ZHEP-Hunter-Audit/1.0 (+https://zhep-dev.vercel.app)',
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
      html,
      cfMitigated: Boolean(response.headers.get('cf-mitigated') || response.headers.get('cf-ray'))
    };
  } finally {
    clearTimeout(timer);
  }
}

function hasLeadContactForm(html) {
  const forms = html.match(/<form[\s\S]*?<\/form>/gi) || [];
  for (const form of forms) {
    if (/role=["']?search["']?|action=["'][^"']*search/i.test(form)) continue;
    const inputs = form.match(/<(input|textarea|select)\b[^>]*>/gi) || [];
    const nonSearchInputs = inputs.filter(tag => !/type=["']?(search|hidden|submit|button)["']?/i.test(tag));
    if (nonSearchInputs.length >= 1) return true;
  }
  return false;
}

function analyzeHtml(html) {
  const lower = html.toLowerCase();
  const hasViewport = /<meta[^>]+name=["']?viewport["']?[^>]*>/i.test(html);
  const hasResponsiveCss = /@media\s*\([^)]*(max-width|min-width)/i.test(html) || lower.includes('tailwind') || lower.includes('bootstrap');
  const hasWhatsAppCta = /(wa\.me\/|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp\.com\/send|whatsapp:\/\/|data-whatsapp|whatsapp-widget)/i.test(html);
  const hasBookingCta = /(calendly\.com|cal\.com|acuityscheduling|booksy\.com|fresha\.com|vagaro\.com|mindbodyonline|janeapp\.com|cliniko\.com|setmore\.com|simplybook|opentable\.com|zocdoc|doctoralia|servicetitan|housecallpro|jobber|square\.site\/appointments)/i.test(lower);
  const hasDirectContactCta = /(get a (free )?quote|request (a )?(quote|estimate|consultation)|book (now|online|appointment)|schedule (a )?(call|visit|consultation)|solicitar or[çc]amento|pedir or[çc]amento|agendar (consulta|hor[áa]rio|avalia[çc][ãa]o)|fale conosco|falar no whatsapp)/i.test(lower);
  const hasForm = hasLeadContactForm(html);
  const hasModernSpa = MODERN_SPA_REGEX.test(html);
  const parkedOrExpired = PARKED_OR_SUSPENDED_REGEX.test(html);
  const titleMatch = html.match(/<title[^>]*>([^<]{1,160})<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;

  // Extrai número público de WhatsApp ou telefone (wa.me, api.whatsapp.com, tel:) e email (mailto:)
  let detectedPhone = '';
  const waMatch = html.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\?[^"'<>]*phone=)(\+?\d{10,15})/i);
  if (waMatch) {
    detectedPhone = waMatch[1].startsWith('+') ? waMatch[1] : `+${waMatch[1]}`;
  } else {
    const telMatch = html.match(/href=["']tel:([^"']{8,24})["']/i);
    if (telMatch) detectedPhone = telMatch[1].replace(/[^\d+]/g, '');
  }
  let detectedEmail = '';
  const mailMatch = html.match(/href=["']mailto:([^"'?]{5,120})["']/i);
  if (mailMatch && !/example\.com|sentry\.io|wixpress/i.test(mailMatch[1])) {
    detectedEmail = mailMatch[1].trim();
  }

  return {
    title,
    mobileFriendly: hasViewport || hasResponsiveCss,
    hasViewport,
    hasWhatsAppCta,
    hasBookingOrContactCta: hasBookingCta || hasDirectContactCta,
    hasForm,
    hasModernSpa,
    parkedOrExpired,
    detectedPhone,
    detectedEmail
  };
}

export async function auditWebsite(rawUrl, options = {}) {
  const timeoutMs = Number(options.timeoutMs || DEFAULT_TIMEOUT_MS);
  const isEn = String(options.lang || 'pt').toLowerCase() === 'en';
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
      opportunityType: 'no_website',
      qualified: true,
      rejectReason: null,
      issueCount: 4,
      needsAiQualification: true,
      opportunityLevel: 'alta',
      evidence: [
        isEn
          ? 'No standalone website or custom domain was found for this business.'
          : 'Não foi identificado um domínio próprio ou site ativo para o negócio.'
      ]
    };
  }

  const urlKind = classifyUrl(normalized);
  if (urlKind === 'institutional' || urlKind === 'franchise_locator') {
    return {
      checkedAt: new Date().toISOString(),
      url: normalized,
      hasWebsite: true,
      reachable: true,
      https: normalized.startsWith('https://'),
      statusCode: null,
      responseTimeMs: null,
      mobileFriendly: true,
      hasWhatsAppCta: false,
      hasForm: false,
      opportunityType: 'rejected',
      qualified: false,
      rejectReason: urlKind === 'institutional' ? 'public_domain' : 'franchise_locator_url',
      issueCount: 0,
      needsAiQualification: false,
      opportunityLevel: 'baixa',
      evidence: [
        urlKind === 'institutional'
          ? 'Domínio institucional/governamental descartado automaticamente.'
          : 'URL de localizador de rede/franquia descartada automaticamente.'
      ]
    };
  }

  if (urlKind === 'social_only') {
    return {
      checkedAt: new Date().toISOString(),
      url: normalized,
      socialOnlyUrl: normalized,
      hasWebsite: false,
      reachable: false,
      https: true,
      statusCode: null,
      responseTimeMs: null,
      mobileFriendly: false,
      hasWhatsAppCta: false,
      hasForm: false,
      opportunityType: 'social_only',
      qualified: true,
      rejectReason: null,
      issueCount: 4,
      needsAiQualification: true,
      opportunityLevel: 'alta',
      evidence: [
        isEn
          ? `Business only links to a social/directory profile (${normalized}) instead of its own website.`
          : `Link principal aponta apenas para rede social/diretório (${normalized}), sem site próprio.`
      ]
    };
  }

  let result = null;
  let errorMessage = null;
  let usedHttpFallback = false;

  try {
    result = await fetchWithTiming(normalized, timeoutMs);
  } catch (err) {
    errorMessage = err?.name === 'AbortError'
      ? (isEn ? `Timeout above ${timeoutMs}ms.` : `Timeout acima de ${timeoutMs}ms.`)
      : (err?.message || (isEn ? 'HTTPS connection failure.' : 'Falha de conexão HTTPS.'));
    if (normalized.startsWith('https://')) {
      const httpUrl = normalized.replace(/^https:\/\//i, 'http://');
      try {
        result = await fetchWithTiming(httpUrl, timeoutMs);
        usedHttpFallback = true;
        errorMessage = null;
      } catch (httpErr) {
        errorMessage = httpErr?.name === 'AbortError'
          ? (isEn ? `Timeout above ${timeoutMs}ms.` : `Timeout acima de ${timeoutMs}ms.`)
          : (httpErr?.message || errorMessage);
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
      opportunityType: 'broken_site',
      qualified: true,
      rejectReason: null,
      issueCount: 4,
      needsAiQualification: true,
      opportunityLevel: 'alta',
      evidence: [
        isEn
          ? `Listed website (${normalized}) is unreachable or returning a connection error: ${errorMessage}`
          : `Site informado (${normalized}) indisponível ou com erro técnico: ${errorMessage}`
      ]
    };
  }

  // Guarda anti-WAF/Cloudflare: não classificar site protegido por Cloudflare como "fora do ar"
  if ([403, 429, 503].includes(result.status) && (result.cfMitigated || WAF_BLOCK_REGEX.test(result.html))) {
    return {
      checkedAt: new Date().toISOString(),
      url: normalized,
      finalUrl: result.finalUrl,
      hasWebsite: true,
      reachable: true,
      https: result.finalUrl.startsWith('https://'),
      statusCode: result.status,
      responseTimeMs: result.elapsedMs,
      mobileFriendly: true,
      hasWhatsAppCta: false,
      hasForm: false,
      opportunityType: 'rejected',
      qualified: false,
      rejectReason: 'bot_protected_site',
      issueCount: 0,
      needsAiQualification: false,
      opportunityLevel: 'baixa',
      evidence: ['Site protegido por firewall anti-bot (WAF/Cloudflare) — descartado para evitar falso positivo.']
    };
  }

  const https = result.finalUrl.startsWith('https://') && !usedHttpFallback;
  const htmlSignals = analyzeHtml(result.html);
  const slow = result.elapsedMs > 3000;
  const hasConversionCta = htmlSignals.hasWhatsAppCta || htmlSignals.hasForm || htmlSignals.hasBookingOrContactCta;
  const evidence = [];

  if (htmlSignals.parkedOrExpired) {
    evidence.push(
      isEn
        ? 'Domain appears parked, expired, or under construction.'
        : 'Domínio aparece estacionado, expirado ou "em construção".'
    );
  }
  if (!result.ok) {
    evidence.push(
      isEn
        ? `Website returned HTTP status ${result.status} (${result.elapsedMs} ms).`
        : `Site respondeu com status HTTP ${result.status} (${result.elapsedMs} ms).`
    );
  } else {
    evidence.push(
      isEn
        ? `Website reachable (${https ? 'HTTPS' : 'HTTP without SSL'}) in ${result.elapsedMs} ms.`
        : `Site acessível (${https ? 'HTTPS' : 'HTTP sem SSL'}) em ${result.elapsedMs} ms.`
    );
  }
  if (!https) {
    evidence.push(
      isEn
        ? 'No valid HTTPS/SSL certificate (browser security warning).'
        : 'Site sem HTTPS válido (alerta de segurança no navegador).'
    );
  }
  if (slow) {
    evidence.push(
      isEn
        ? `Slow initial response (${result.elapsedMs} ms), hurting mobile conversions.`
        : `Tempo de resposta lento (${result.elapsedMs} ms), prejudicando conversão mobile.`
    );
  }
  if (!htmlSignals.mobileFriendly) {
    evidence.push(
      isEn
        ? 'Missing mobile viewport / responsive layout signals.'
        : 'Não foi identificada meta viewport ou adaptação mobile clara.'
    );
  }
  if (!hasConversionCta && !htmlSignals.hasModernSpa) {
    evidence.push(
      isEn
        ? 'No clear quote/booking CTA or contact form detected on the homepage.'
        : 'Sem CTA evidente de WhatsApp ou formulário de orçamento na página inicial.'
    );
  }

  const issueCount =
    (!result.ok || htmlSignals.parkedOrExpired ? 3 : 0) +
    (!https ? 2 : 0) +
    (slow ? 1 : 0) +
    (!htmlSignals.mobileFriendly ? 2 : 0) +
    (!hasConversionCta && !htmlSignals.hasModernSpa ? 1 : 0);

  const opportunityType = (!result.ok || htmlSignals.parkedOrExpired)
    ? 'broken_site'
    : !https
      ? 'no_https'
      : !htmlSignals.mobileFriendly
        ? 'not_mobile'
        : slow
          ? 'slow_site'
          : (!hasConversionCta && !htmlSignals.hasModernSpa)
            ? 'no_cta'
            : 'modern_site';

  const qualified = issueCount >= 1;
  const opportunityLevel = issueCount >= 3 ? 'alta' : issueCount >= 1 ? 'media' : 'baixa';

  return {
    checkedAt: new Date().toISOString(),
    url: normalized,
    finalUrl: result.finalUrl,
    hasWebsite: true,
    reachable: result.ok && !htmlSignals.parkedOrExpired,
    https,
    statusCode: result.status,
    responseTimeMs: result.elapsedMs,
    title: htmlSignals.title,
    mobileFriendly: htmlSignals.mobileFriendly,
    hasViewport: htmlSignals.hasViewport,
    hasWhatsAppCta: htmlSignals.hasWhatsAppCta,
    hasBookingOrContactCta: htmlSignals.hasBookingOrContactCta,
    hasForm: htmlSignals.hasForm,
    hasModernSpa: htmlSignals.hasModernSpa,
    parkedOrExpired: htmlSignals.parkedOrExpired,
    detectedPhone: htmlSignals.detectedPhone || '',
    detectedEmail: htmlSignals.detectedEmail || '',
    opportunityType,
    qualified,
    rejectReason: qualified ? null : 'modern_site_already_optimized',
    issueCount,
    opportunityLevel,
    needsAiQualification: qualified,
    evidence
  };
}
