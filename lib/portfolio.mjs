// Portfólio oficial da ZHEP DEV + pontuação e geração de abordagem nativa por país (BR + Internacional).
// Apresenta APENAS o portfólio oficial da ZHEP DEV (sem forçar rótulos/cases individuais em cada lead).

import { resolveCountryProfile } from './countries.mjs';

export const DEFAULT_PORTFOLIO_URL = 'https://zhep-dev.vercel.app';

export function getPortfolioUrl() {
  const configured = String(process.env.ZHEP_PORTFOLIO_URL || '').trim();
  return configured || DEFAULT_PORTFOLIO_URL;
}

export const PORTFOLIO_CASES = [
  {
    id: 'amaral-auto-nautica',
    name: 'Amaral Auto & Náutica',
    url: 'https://amaralsite.vercel.app/',
    segment: 'Oficinas mecânicas e setor automotivo/náutico',
    offer: 'Site comercial com captação e triagem de orçamento no WhatsApp',
    keywords: [
      'oficina', 'mecanica', 'auto center', 'autocenter', 'automotivo', 'automotiva', 'automovel',
      'funilaria', 'estetica automotiva', 'diesel', 'nautica', 'embarcacao', 'barco',
      'motor', 'borracharia', 'pneu', 'carros', 'veiculos', 'frota', 'frotas', 'autopecas',
      'auto repair', 'car repair', 'car garage', 'mechanic', 'body shop', 'detailing', 'tire',
      'taller mecanico', 'garage automobile', 'kfz werkstatt', 'autofficina'
    ]
  },
  {
    id: 'biovia',
    name: 'BIOVIA',
    url: 'https://www.biovia.com.br/',
    segment: 'Engenharia, indústria e serviços técnicos',
    offer: 'Presença digital institucional e sistema sob medida para operação técnica',
    keywords: [
      'engenharia', 'industria', 'industrial', 'construtora', 'obra', 'obras', 'remodelacoes',
      'laboratorio', 'ambiental', 'topografia', 'metalurgica', 'usinagem',
      'logistica', 'energia', 'solar', 'arquitetura', 'tecnico', 'b2b', 'fabrica',
      'roofing', 'plumbing', 'plumber', 'hvac', 'construction', 'contractor', 'engineering',
      'electrician', 'landscaping', 'builder', 'canalizador', 'reformas', 'fontanero',
      'plombier', 'couvreur', 'sanitar', 'heizung', 'dachdecker', 'idraulico', 'ristrutturazioni'
    ]
  },
  {
    id: 'tamarrado-shop',
    name: 'Tamarrado Shop',
    url: 'https://tamarradoshop.vercel.app/',
    segment: 'Comércio, lojas e e-commerce',
    offer: 'Loja virtual ou catálogo rápido integrado a pedidos e WhatsApp',
    keywords: [
      'loja', 'comercio', 'varejo', 'ecommerce', 'e-commerce', 'shop', 'shopping',
      'catalogo', 'produto', 'produtos', 'moda', 'roupa', 'boutique', 'mercado',
      'distribuidora', 'papelaria', 'moveis', 'pet shop', 'farmacia', 'otica', 'restaurante',
      'furniture', 'jewelry', 'bakery', 'restaurant', 'store', 'tienda', 'negozio'
    ]
  },
  {
    id: 'pibic-check',
    name: 'PIBIC Check',
    segment: 'Eventos, instituições e credenciamento',
    offer: 'Plataforma de inscrições, check-in digital e controle de participantes',
    keywords: [
      'evento', 'eventos', 'instituicao', 'institucional', 'universidade', 'faculdade',
      'escola', 'congresso', 'simposio', 'seminario', 'feira', 'check-in', 'checkin',
      'credenciamento', 'inscricao', 'inscricoes', 'certificado', 'associacao', 'ong', 'palestra',
      'conference', 'event', 'academy', 'school', 'fitness', 'gym'
    ]
  },
  {
    id: 'ceag',
    name: 'CEAG',
    segment: 'Atendimento automatizado e triagem inteligente',
    offer: 'Fluxo de atendimento automatizado, triagem e agendamento via WhatsApp/web',
    keywords: [
      'atendimento', 'automatizado', 'automacao', 'whatsapp', 'chatbot', 'bot',
      'triagem', 'suporte', 'sac', 'agendamento', 'clinica', 'odontologia',
      'consultorio', 'estetica', 'imobiliaria', 'advocacia', 'contabilidade', 'crm', 'ia', 'agente',
      'dental', 'dentist', 'clinic', 'med spa', 'chiropractor', 'law firm', 'real estate', 'salon', 'barber',
      'dentaria', 'abogado', 'dentiste', 'beaute', 'zahnarzt', 'kosmetik', 'dentista', 'estetico'
    ]
  }
];

export function normalizeText(value = '') {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function matchPortfolioCase({ name = '', niche = '', reason = '', description = '', evidence = [], offer = '' } = {}) {
  const haystack = normalizeText([name, niche, reason, description, offer, ...(Array.isArray(evidence) ? evidence : [])].join(' '));

  let best = null;
  for (const item of PORTFOLIO_CASES) {
    const matchedKeywords = item.keywords.filter(keyword => haystack.includes(keyword));
    const score = matchedKeywords.length;
    if (!best || score > best.score) {
      best = { item, score, matchedKeywords };
    }
  }

  if (best && best.score > 0) {
    return {
      caseId: best.item.id,
      caseName: best.item.name,
      segment: best.item.segment,
      recommendedOffer: best.item.offer,
      matchedKeywords: best.matchedKeywords
    };
  }

  const fallback = haystack.includes('sistema') || haystack.includes('api') || haystack.includes('saas') ? PORTFOLIO_CASES[4] : PORTFOLIO_CASES[2];
  return {
    caseId: fallback.id,
    caseName: fallback.name,
    segment: fallback.segment,
    recommendedOffer: fallback.offer,
    matchedKeywords: []
  };
}

const METADATA_EVIDENCE_PREFIX = /^(Contato público|Contacto público|Public contact|Contact public|Öffentlicher Kontakt|Contatto pubblico|Perfil no Google Maps|Google Maps profile|Perfil en Google Maps|Fiche Google Maps|Google-Maps-Profil|Profilo Google Maps|E-mail|Email|Correo público|Instagram|Categoria:|Category:|Categoría:|Catégorie:|Kategorie:|Vaga |Job |Upwork job|Original link|Link original|Budget:|Orçamento informado:)/i;

function resolveOutreachVariant({ country = '', locale = '', lang = '', market = 'br', source = 'manual', location = '' } = {}) {
  if (source === 'upwork') return { lang: 'en', countryCode: country ? String(country).toUpperCase() : 'US' };
  if (source === 'workana') return { lang: 'pt', countryCode: country ? String(country).toUpperCase() : 'BR' };

  const explicitCountry = String(country || '').trim().toUpperCase();
  if (explicitCountry) {
    const prof = resolveCountryProfile({ country: explicitCountry, location, market });
    return { lang: prof.lang, countryCode: prof.code };
  }

  const normLocale = String(locale || '').toLowerCase();
  if (normLocale === 'pt-pt') return { lang: 'pt', countryCode: 'PT' };
  if (normLocale === 'es-es') return { lang: 'es', countryCode: 'ES' };
  if (normLocale === 'es-mx') return { lang: 'es', countryCode: 'MX' };
  if (normLocale === 'fr-fr') return { lang: 'fr', countryCode: 'FR' };
  if (normLocale === 'de-de') return { lang: 'de', countryCode: 'DE' };
  if (normLocale === 'it-it') return { lang: 'it', countryCode: 'IT' };
  if (normLocale === 'en-gb') return { lang: 'en', countryCode: 'GB' };
  if (normLocale === 'en-ae') return { lang: 'en', countryCode: 'AE' };

  const normLang = String(lang || '').toLowerCase();
  if (['es', 'fr', 'de', 'it'].includes(normLang)) {
    const map = { es: 'ES', fr: 'FR', de: 'DE', it: 'IT' };
    return { lang: normLang, countryCode: map[normLang] };
  }
  if (normLang === 'en' || (market === 'intl' && normLang !== 'pt')) {
    const prof = location ? resolveCountryProfile({ location, market: 'intl' }) : null;
    return { lang: 'en', countryCode: prof && prof.lang === 'en' ? prof.code : 'US' };
  }
  if (market === 'intl' && normLang === 'pt') {
    return { lang: 'pt', countryCode: 'PT' };
  }
  if (location) {
    const prof = resolveCountryProfile({ location, market });
    return { lang: prof.lang, countryCode: prof.code };
  }
  return { lang: 'pt', countryCode: 'BR' };
}

export function buildDraftMessage({
  name,
  source = 'manual',
  reason = '',
  evidence = [],
  budget = '',
  jobTitle = '',
  lang = 'pt',
  locale = '',
  country = '',
  location = '',
  market = 'br'
}) {
  const portfolioUrl = getPortfolioUrl();
  const variant = resolveOutreachVariant({ country, locale, lang, market, source, location });
  const filteredEvidence = Array.isArray(evidence)
    ? evidence.find(item => !METADATA_EVIDENCE_PREFIX.test(item))
    : '';
  const primaryEvidence = filteredEvidence || (source === 'workana' || source === 'upwork' ? '' : reason);

  if (source === 'workana' || source === 'upwork') {
    const titleLabel = jobTitle || name;
    if (variant.lang === 'en') {
      const budgetNote = budget ? ` within your expected budget (${budget})` : '';
      return [
        `Hi! I reviewed "${titleLabel}" and it aligns closely with what we build at ZHEP DEV (portfolio: ${portfolioUrl}).`,
        `We deliver clean, high-converting web apps and sites with clear milestones and fast turnaround${budgetNote}.`,
        primaryEvidence ? `Key point I noticed in your brief: ${primaryEvidence}` : null,
        'I can map out a quick technical plan before we begin. Would you like to align on the scope?'
      ].filter(Boolean).join(' ');
    }
    if (variant.lang === 'es') {
      const budgetNote = budget ? ` dentro del presupuesto previsto (${budget})` : '';
      return [
        `¡Hola! Revisé los detalles del proyecto "${titleLabel}" y encaja muy bien con lo que desarrollamos en ZHEP DEV (portafolio: ${portfolioUrl}).`,
        `Trabajamos con entregas claras, código limpio y enfoque en resultados rápidos${budgetNote}.`,
        primaryEvidence ? `Punto clave que noté en el alcance: ${primaryEvidence}` : null,
        'Puedo proponer un plan técnico con hitos claros antes de empezar. ¿Alineamos los detalles?'
      ].filter(Boolean).join(' ');
    }

    const budgetNote = budget ? ` dentro da faixa prevista (${budget})` : '';
    return [
      `Olá! Li os detalhes do projeto "${titleLabel}" e ele combina muito com o que entregamos na ZHEP DEV (portfólio: ${portfolioUrl}).`,
      `Trabalhamos com entregas enxutas, código limpo e foco em resultado rápido${budgetNote}.`,
      primaryEvidence ? `Ponto que chamou atenção no escopo: ${primaryEvidence}` : null,
      'Posso dividir o projeto em marcos claros e já te apresentar um plano técnico objetivo antes de começarmos. Podemos alinhar os detalhes?'
    ].filter(Boolean).join(' ');
  }

  // Abordagem culturalmente adaptada ao país e idioma do potencial cliente (mostrando APENAS o portfólio ZHEP DEV)
  switch (variant.countryCode) {
    case 'PT':
      return [
        `Olá, equipa da ${name}!`,
        primaryEvidence ? `Estive a analisar a vossa presença online e reparei numa oportunidade clara: ${primaryEvidence}` : null,
        `Na ZHEP DEV criamos sites rápidos e soluções web à medida para transformar pesquisas locais em pedidos de orçamento reais no telemóvel e WhatsApp (portfólio: ${portfolioUrl}).`,
        `Posso partilhar uma ideia rápida pensada para a ${name}?`
      ].filter(Boolean).join(' ');

    case 'ES':
      return [
        `¡Hola, equipo de ${name}!`,
        primaryEvidence ? `Estuve revisando vuestra presencia online y detecté una oportunidad clara: ${primaryEvidence}` : null,
        `En ZHEP DEV diseñamos webs rápidas y sistemas a medida enfocados en convertir búsquedas locales en solicitudes reales de presupuesto y contactos por WhatsApp (portafolio: ${portfolioUrl}).`,
        `¿Os gustaría que os envíe una idea breve aplicada a ${name}?`
      ].filter(Boolean).join(' ');

    case 'MX':
      return [
        `¡Hola, equipo de ${name}!`,
        primaryEvidence ? `Estuve revisando su presencia digital y noté una oportunidad clara: ${primaryEvidence}` : null,
        `En ZHEP DEV creamos sitios web rápidos y sistemas a la medida enfocados en convertir búsquedas locales en cotizaciones reales por WhatsApp (portafolio: ${portfolioUrl}).`,
        `¿Les gustaría que les comparta una idea rápida pensada para ${name}?`
      ].filter(Boolean).join(' ');

    case 'FR':
      return [
        `Bonjour à l'équipe de ${name},`,
        primaryEvidence ? `j'ai consulté votre présence en ligne et remarqué une opportunité concrète : ${primaryEvidence}` : null,
        `Chez ZHEP DEV, nous créons des sites web rapides et des outils sur mesure conçus pour transformer les recherches locales en demandes de devis qualifiées (portfolio : ${portfolioUrl}).`,
        `Seriez-vous ouverts à recevoir une courte idée adaptée à ${name} ?`
      ].filter(Boolean).join(' ');

    case 'DE':
      return [
        `Hallo Team von ${name},`,
        primaryEvidence ? `ich habe mir Ihren Online-Auftritt angesehen und ein klares Potenzial bemerkt: ${primaryEvidence}` : null,
        `Bei ZHEP DEV entwickeln wir schnelle, moderne Websites und maßgeschneiderte Web-Lösungen, die lokale Suchanfragen in konkrete Kundenanfragen und Termine verwandeln (Portfolio: ${portfolioUrl}).`,
        `Darf ich Ihnen eine kurze, unverbindliche Idee für ${name} zusenden?`
      ].filter(Boolean).join(' ');

    case 'IT':
      return [
        `Ciao team di ${name}!`,
        primaryEvidence ? `Ho dato un'occhiata alla vostra presenza online e ho notato un'opportunità concreta: ${primaryEvidence}` : null,
        `In ZHEP DEV realizziamo siti web veloci e soluzioni su misura pensate per trasformare le ricerche locali in richieste di preventivo e contatti su WhatsApp (portfolio: ${portfolioUrl}).`,
        `Posso inviarvi una breve idea pensata per ${name}?`
      ].filter(Boolean).join(' ');

    case 'GB':
    case 'IE':
    case 'AU':
      return [
        `Hi ${name} team!`,
        primaryEvidence ? `I came across your online presence and spotted a clear opportunity: ${primaryEvidence}` : null,
        `At ZHEP DEV we build fast, modern websites and custom web systems designed to turn local searches into real enquiries and bookings — you can view our portfolio at ${portfolioUrl}.`,
        `Would you be open to a quick idea tailored to ${name}?`
      ].filter(Boolean).join(' ');

    case 'AE':
      return [
        `Hello ${name} team!`,
        primaryEvidence ? `I reviewed your online presence and noticed a clear opportunity: ${primaryEvidence}` : null,
        `At ZHEP DEV we build fast, premium websites and custom digital workflows built to turn local searches into direct WhatsApp and online enquiries — you can view our portfolio at ${portfolioUrl}.`,
        `Would you be open to a quick idea tailored for ${name}?`
      ].filter(Boolean).join(' ');

    case 'US':
    case 'CA':
      return [
        `Hi ${name} team!`,
        primaryEvidence ? `I was looking at your online presence and noticed a clear opportunity: ${primaryEvidence}` : null,
        `At ZHEP DEV we build fast, high-converting websites and custom booking/quote systems tailored to local businesses — you can check our portfolio at ${portfolioUrl}.`,
        `Would you be open to a quick, tailored idea for ${name}?`
      ].filter(Boolean).join(' ');

    case 'BR':
    default:
      return [
        `Olá, equipe da ${name}!`,
        primaryEvidence ? `Analisei a presença digital de vocês e notei um ponto objetivo: ${primaryEvidence}` : null,
        `Na ZHEP DEV criamos sites rápidos e sistemas sob medida focados em transformar visitas em pedidos reais de orçamento no WhatsApp (portfólio: ${portfolioUrl}).`,
        'Posso enviar uma ideia rápida aplicada ao negócio de vocês?'
      ].filter(Boolean).join(' ');
  }
}

export function scoreLeadWithSignals({ reason = '', evidence = [], audit = null, source = 'manual', description = '' } = {}) {
  const text = normalizeText([reason, description, ...(evidence || [])].join(' '));
  const siteSignals = [
    'sem site', 'nao foi identificado um dominio', 'sem funil', 'sem pagina', 'formulario',
    'sem https', 'viewport', 'mobile', 'landing', 'site', 'wordpress', 'loja', 'rede social',
    'no standalone website', 'no valid https', 'missing mobile', 'slow initial', 'unreachable', 'social profile',
    'sin sitio web', 'sin web propia', 'pas de site web', 'keine eigene website', 'nessun sito web'
  ];
  const systemSignals = [
    'frotas', 'recorrente', 'orcamentos', 'varios tipos', 'rastreio', 'sistema', 'dashboard',
    'api', 'automacao', 'whatsapp', 'crm', 'check-in', 'painel', 'booking', 'scheduling', 'saas', 'portal',
    'presupuesto', 'cotizacion', 'devis', 'termine', 'preventivo'
  ];

  let site = Math.min(98, 54 + siteSignals.filter(s => text.includes(s)).length * 10);
  let system = Math.min(92, 36 + systemSignals.filter(s => text.includes(s)).length * 10);

  if (audit) {
    if (!audit.hasWebsite || !audit.reachable) site = Math.max(site, 92);
    if (audit.hasWebsite && !audit.https) site = Math.min(98, site + 10);
    if (audit.hasWebsite && !audit.mobileFriendly) site = Math.min(98, site + 10);
    if (audit.hasWebsite && audit.reachable && audit.https && audit.mobileFriendly && (audit.hasWhatsAppCta || audit.hasBookingOrContactCta)) {
      site = Math.min(site, 52);
    }
  }

  if (source === 'workana' || source === 'upwork') {
    const score = Math.max(site, system, 74);
    return {
      site,
      system,
      score,
      tag: system >= site ? 'Proposta sistema' : 'Proposta web'
    };
  }

  return {
    site,
    system,
    score: Math.max(site, system),
    tag: system > site ? 'Sistema avaliado' : 'Site recomendado'
  };
}
