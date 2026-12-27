// Filtro técnico determinístico (Node puro, zero tokens de IA).
// Verifica conectividade HTTP/HTTPS, tempo de resposta, sinais mobile, CTA real (BR + Intl multi-idioma),
// detecta domínios institucionais/franquias/WAF, trata redes sociais/diretórios como "sem site próprio",
// detecta domínios estacionados/expirados e extrai WhatsApp/telefone/e-mail públicos da homepage.

const DEFAULT_TIMEOUT_MS = 8000;

const INSTITUTIONAL_TLD_REGEX = /\.(gov|gov\.[a-z]{2}|gob\.[a-z]{2}|gouv\.[a-z]{2}|mil|mil\.[a-z]{2}|edu|edu\.[a-z]{2}|ac\.uk|leg\.br|jus\.br|mp\.br|def\.br|tc\.br|int)$/i;
const FRANCHISE_LOCATOR_PATH_REGEX = /\/(lojas|unidades|filiais|agencias|stores|locations|branches|clinics|dealers|store-locator|find-a-location|tiendas|sucursales|filialen|magasins)\/[a-z0-9-]+/i;
const SOCIAL_OR_DIRECTORY_HOSTS = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|linktr\.ee|bio\.site|beacons\.ai|taplink\.cc|lnk\.bio|heylink\.me|tiktok\.com|linkedin\.com|x\.com|twitter\.com|youtube\.com|wa\.me|whatsapp\.com|t\.me|ifood\.com\.br|anota\.ai|goomer\.app|yelp\.com|tripadvisor\.com|doctoralia\.com\.br|doctoralia\.es|doctolib\.fr|doctolib\.de|booksy\.com|fresha\.com|business\.site|sites\.google\.com|g\.page)$/i;
const PARKED_OR_SUSPENDED_REGEX = /(domain for sale|buy this domain|this domain is parked|account suspended|site em constru[çc][ãa]o|website expired|hugedomains|sedoparking|afternic|dan\.com|p[áa]gina em manuten[çc][ãa]o|en construcci[óo]n|site en construction|baustelle|in costruzione)/i;
const MODERN_SPA_REGEX = /(__NEXT_DATA__|__NUXT__|cdn\.shopify\.com|webflow\.com|framer\.com|squarespace\.com|gatsby-focus-wrapper)/i;
const WAF_BLOCK_REGEX = /(just a moment|attention required!\s*\|\s*cloudflare|checking your browser|enable javascript and cookies to continue|access denied.*akamai|incapsula incident)/i;

const AUDIT_COPY = {
  'pt-BR': {
    noWebsite: 'Não foi identificado um domínio próprio ou site ativo para o negócio.',
    socialOnly: url => `Link principal aponta apenas para rede social/diretório (${url}), sem site próprio.`,
    timeout: ms => `Timeout acima de ${ms}ms.`,
    httpsFail: 'Falha de conexão HTTPS.',
    unreachable: (url, err) => `Site informado (${url}) indisponível ou com erro técnico: ${err}`,
    parked: 'Domínio aparece estacionado, expirado ou "em construção".',
    httpStatus: (st, ms) => `Site respondeu com status HTTP ${st} (${ms} ms).`,
    reachable: (https, ms) => `Site acessível (${https ? 'HTTPS' : 'HTTP sem SSL'}) em ${ms} ms.`,
    noHttps: 'Site sem HTTPS válido (alerta de segurança no navegador).',
    slow: ms => `Tempo de resposta lento (${ms} ms), prejudicando conversão mobile.`,
    noMobile: 'Não foi identificada meta viewport ou adaptação mobile clara.',
    noCta: 'Sem CTA evidente de WhatsApp ou formulário de orçamento na página inicial.'
  },
  'pt-PT': {
    noWebsite: 'Não foi identificado um domínio próprio ou site ativo para a empresa.',
    socialOnly: url => `O link principal aponta apenas para uma rede social/diretório (${url}), sem site próprio.`,
    timeout: ms => `Tempo limite ultrapassado (${ms}ms).`,
    httpsFail: 'Falha de ligação HTTPS.',
    unreachable: (url, err) => `O site indicado (${url}) está indisponível ou com erro técnico: ${err}`,
    parked: 'O domínio parece estacionado, expirado ou em manutenção.',
    httpStatus: (st, ms) => `O site respondeu com erro HTTP ${st} (${ms} ms).`,
    reachable: (https, ms) => `Site acessível (${https ? 'HTTPS' : 'HTTP sem SSL'}) em ${ms} ms.`,
    noHttps: 'Site sem certificado HTTPS válido (aviso de segurança no navegador).',
    slow: ms => `Tempo de resposta lento (${ms} ms), prejudicando contactos no telemóvel.`,
    noMobile: 'Falta adaptação clara para telemóvel (meta viewport ausente).',
    noCta: 'Sem botão evidente de pedido de orçamento ou WhatsApp na página inicial.'
  },
  en: {
    noWebsite: 'No standalone website or custom domain was found for this business.',
    socialOnly: url => `Business only links to a social/directory profile (${url}) instead of its own website.`,
    timeout: ms => `Timeout above ${ms}ms.`,
    httpsFail: 'HTTPS connection failure.',
    unreachable: (url, err) => `Listed website (${url}) is unreachable or returning a connection error: ${err}`,
    parked: 'Domain appears parked, expired, or under construction.',
    httpStatus: (st, ms) => `Website returned HTTP status ${st} (${ms} ms).`,
    reachable: (https, ms) => `Website reachable (${https ? 'HTTPS' : 'HTTP without SSL'}) in ${ms} ms.`,
    noHttps: 'No valid HTTPS/SSL certificate (browser security warning).',
    slow: ms => `Slow initial response (${ms} ms), hurting mobile conversions.`,
    noMobile: 'Missing mobile viewport / responsive layout signals.',
    noCta: 'No clear quote/booking CTA or contact form detected on the homepage.'
  },
  es: {
    noWebsite: 'No se encontró un sitio web propio ni dominio activo para este negocio.',
    socialOnly: url => `El enlace principal solo apunta a una red social/directorio (${url}), sin sitio web propio.`,
    timeout: ms => `Tiempo de espera superado (${ms}ms).`,
    httpsFail: 'Fallo de conexión HTTPS.',
    unreachable: (url, err) => `La web indicada (${url}) no está disponible o devuelve un error técnico: ${err}`,
    parked: 'El dominio parece estacionado, caducado o en construcción.',
    httpStatus: (st, ms) => `La web devolvió un error HTTP ${st} (${ms} ms).`,
    reachable: (https, ms) => `Web accesible (${https ? 'HTTPS' : 'HTTP sin SSL'}) en ${ms} ms.`,
    noHttps: 'Sin certificado HTTPS válido (aviso de seguridad en el navegador).',
    slow: ms => `Tiempo de respuesta lento (${ms} ms), afectando las conversiones móviles.`,
    noMobile: 'Falta adaptación clara para móviles (meta viewport ausente).',
    noCta: 'No se detectó un botón claro de presupuesto, WhatsApp o formulario en la portada.'
  },
  fr: {
    noWebsite: 'Aucun site web propre ni nom de domaine actif n’a été identifié pour cette entreprise.',
    socialOnly: url => `Le lien principal mène uniquement vers un réseau social/annuaire (${url}), sans site web propre.`,
    timeout: ms => `Délai d’attente dépassé (${ms}ms).`,
    httpsFail: 'Échec de connexion HTTPS.',
    unreachable: (url, err) => `Le site indiqué (${url}) est inaccessible ou renvoie une erreur technique : ${err}`,
    parked: 'Le domaine semble expiré, garé ou en construction.',
    httpStatus: (st, ms) => `Le site a renvoyé le statut HTTP ${st} (${ms} ms).`,
    reachable: (https, ms) => `Site accessible (${https ? 'HTTPS' : 'HTTP sans SSL'}) en ${ms} ms.`,
    noHttps: 'Absence de certificat HTTPS valide (avertissement de sécurité navigateur).',
    slow: ms => `Temps de réponse lent (${ms} ms), pénalisant les demandes sur mobile.`,
    noMobile: 'Absence de balise viewport / d’adaptation mobile claire.',
    noCta: 'Aucun appel à l’action clair (devis ou formulaire de contact) détecté sur l’accueil.'
  },
  de: {
    noWebsite: 'Für dieses Unternehmen wurde keine eigene Website oder aktive Domain gefunden.',
    socialOnly: url => `Der Hauptlink verweist nur auf ein Social-Media-Profil/Verzeichnis (${url}) statt auf eine eigene Website.`,
    timeout: ms => `Zeitüberschreitung über ${ms}ms.`,
    httpsFail: 'HTTPS-Verbindungsfehler.',
    unreachable: (url, err) => `Die angegebene Website (${url}) ist nicht erreichbar oder meldet einen Fehler: ${err}`,
    parked: 'Die Domain wirkt geparkt, abgelaufen oder im Aufbau.',
    httpStatus: (st, ms) => `Die Website lieferte HTTP-Status ${st} (${ms} ms).`,
    reachable: (https, ms) => `Website erreichbar (${https ? 'HTTPS' : 'HTTP ohne SSL'}) in ${ms} ms.`,
    noHttps: 'Kein gültiges HTTPS/SSL-Zertifikat (Sicherheitswarnung im Browser).',
    slow: ms => `Langsame Ladezeit (${ms} ms), was mobile Anfragen bremst.`,
    noMobile: 'Kein eindeutiges Mobile-Viewport- oder Responsive-Signal erkannt.',
    noCta: 'Kein klarer Button für Angebotsanfragen, Termine oder Kontaktformular auf der Startseite.'
  },
  it: {
    noWebsite: 'Non è stato trovato un sito web proprio o un dominio attivo per questa attività.',
    socialOnly: url => `Il link principale rimanda solo a un profilo social/directory (${url}), senza un sito web proprio.`,
    timeout: ms => `Timeout oltre ${ms}ms.`,
    httpsFail: 'Errore di connessione HTTPS.',
    unreachable: (url, err) => `Il sito indicato (${url}) non è raggiungibile o restituisce un errore: ${err}`,
    parked: 'Il dominio sembra parcheggiato, scaduto o in costruzione.',
    httpStatus: (st, ms) => `Il sito ha restituito lo stato HTTP ${st} (${ms} ms).`,
    reachable: (https, ms) => `Sito raggiungibile (${https ? 'HTTPS' : 'HTTP senza SSL'}) in ${ms} ms.`,
    noHttps: 'Nessun certificato HTTPS valido (avviso di sicurezza nel browser).',
    slow: ms => `Tempo di risposta lento (${ms} ms), penalizzante su mobile.`,
    noMobile: 'Mancano segnali chiari di ottimizzazione mobile (meta viewport assente).',
    noCta: 'Nessuna CTA chiara per preventivo, WhatsApp o modulo di contatto in homepage.'
  }
};

function getAuditCopy(options = {}) {
  const loc = String(options.locale || '').toLowerCase();
  if (loc === 'pt-pt') return AUDIT_COPY['pt-PT'];
  const lang = String(options.lang || 'pt').toLowerCase();
  if (AUDIT_COPY[lang]) return AUDIT_COPY[lang];
  return AUDIT_COPY['pt-BR'];
}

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
  const hasBookingCta = /(calendly\.com|cal\.com|acuityscheduling|booksy\.com|fresha\.com|vagaro\.com|mindbodyonline|janeapp\.com|cliniko\.com|setmore\.com|simplybook|opentable\.com|zocdoc|doctoralia|doctolib|servicetitan|housecallpro|jobber|square\.site\/appointments)/i.test(lower);
  const hasDirectContactCta = /(get a (free )?quote|request (a )?(quote|estimate|consultation)|book (now|online|appointment)|schedule (a )?(call|visit|consultation)|solicitar or[çc]amento|pedir or[çc]amento|agendar (consulta|hor[áa]rio|avalia[çc][ãa]o)|marcar consulta|fale conosco|falar no whatsapp|pedir presupuesto|solicitar presupuesto|pedir cita|reservar cita|demander un devis|devis gratuit|prendre rendez-vous|angebot anfordern|termin vereinbaren|termin buchen|richiedi preventivo|preventivo gratuito|prenota appuntamento)/i.test(lower);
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
  const copy = getAuditCopy(options);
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
      evidence: [copy.noWebsite]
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
      evidence: [copy.socialOnly(normalized)]
    };
  }

  let result = null;
  let errorMessage = null;
  let usedHttpFallback = false;

  try {
    result = await fetchWithTiming(normalized, timeoutMs);
  } catch (err) {
    errorMessage = err?.name === 'AbortError'
      ? copy.timeout(timeoutMs)
      : (err?.message || copy.httpsFail);
    if (normalized.startsWith('https://')) {
      const httpUrl = normalized.replace(/^https:\/\//i, 'http://');
      try {
        result = await fetchWithTiming(httpUrl, timeoutMs);
        usedHttpFallback = true;
        errorMessage = null;
      } catch (httpErr) {
        errorMessage = httpErr?.name === 'AbortError'
          ? copy.timeout(timeoutMs)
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
      evidence: [copy.unreachable(normalized, errorMessage)]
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

  if (htmlSignals.parkedOrExpired) evidence.push(copy.parked);
  if (!result.ok) evidence.push(copy.httpStatus(result.status, result.elapsedMs));
  else evidence.push(copy.reachable(https, result.elapsedMs));
  if (!https) evidence.push(copy.noHttps);
  if (slow) evidence.push(copy.slow(result.elapsedMs));
  if (!htmlSignals.mobileFriendly) evidence.push(copy.noMobile);
  if (!hasConversionCta && !htmlSignals.hasModernSpa) evidence.push(copy.noCta);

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
