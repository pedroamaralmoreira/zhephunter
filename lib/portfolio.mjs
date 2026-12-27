// Portfólio oficial da ZHEP DEV + pontuação e geração de abordagem limpa (BR e Internacional).
// Apresenta APENAS o portfólio oficial da ZHEP DEV (sem forçar rótulos/cases individuais em cada lead).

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
      'oficina', 'mecanica', 'auto center', 'autocenter', 'automotivo', 'automotiva',
      'funilaria', 'estetica automotiva', 'diesel', 'nautica', 'embarcacao', 'barco',
      'motor', 'borracharia', 'pneu', 'carros', 'veiculos', 'frota', 'frotas', 'autopecas',
      'auto repair', 'car repair', 'mechanic', 'body shop', 'detailing', 'tire'
    ]
  },
  {
    id: 'biovia',
    name: 'BIOVIA',
    url: 'https://www.biovia.com.br/',
    segment: 'Engenharia, indústria e serviços técnicos',
    offer: 'Presença digital institucional e sistema sob medida para operação técnica',
    keywords: [
      'engenharia', 'industria', 'industrial', 'construtora', 'obra', 'obras',
      'laboratorio', 'ambiental', 'topografia', 'metalurgica', 'usinagem',
      'logistica', 'energia', 'solar', 'arquitetura', 'tecnico', 'b2b', 'fabrica',
      'roofing', 'plumbing', 'hvac', 'construction', 'contractor', 'engineering', 'electrician', 'landscaping'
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
      'furniture', 'jewelry', 'bakery', 'restaurant', 'store'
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
      'dental', 'dentist', 'clinic', 'med spa', 'chiropractor', 'law firm', 'real estate', 'salon', 'barber'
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

export function buildDraftMessage({
  name,
  source = 'manual',
  reason = '',
  evidence = [],
  budget = '',
  jobTitle = '',
  lang = 'pt',
  market = 'br'
}) {
  const portfolioUrl = getPortfolioUrl();
  const isEnglish = String(lang || '').toLowerCase() === 'en' || source === 'upwork' || (market === 'intl' && lang !== 'pt');
  const filteredEvidence = Array.isArray(evidence)
    ? evidence.find(item => !/^(Contato público|Public contact|Vaga |Job |Upwork job|Original link|Link original|Budget:|Orçamento informado:)/i.test(item))
    : '';
  const primaryEvidence = filteredEvidence || (source === 'workana' || source === 'upwork' ? '' : reason);

  if (source === 'workana' || source === 'upwork') {
    const titleLabel = jobTitle || name;
    if (isEnglish) {
      const budgetNote = budget ? ` within your expected budget (${budget})` : '';
      return [
        `Hi! I reviewed "${titleLabel}" and it aligns closely with what we build at ZHEP DEV (portfolio: ${portfolioUrl}).`,
        `We deliver clean, high-converting web apps and sites with clear milestones and fast turnaround${budgetNote}.`,
        primaryEvidence ? `Key point I noticed in your brief: ${primaryEvidence}` : null,
        'I can map out a quick technical plan before we begin. Would you like to align on the scope?'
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

  if (isEnglish) {
    return [
      `Hi ${name} team!`,
      primaryEvidence ? `I was looking at your online presence and noticed a clear opportunity: ${primaryEvidence}` : null,
      `At ZHEP DEV we build fast, conversion-focused websites and custom systems tailored to local businesses — you can check our portfolio at ${portfolioUrl}.`,
      `Would you be open to a quick, tailored idea for ${name}?`
    ].filter(Boolean).join(' ');
  }

  return [
    `Olá, equipe da ${name}!`,
    primaryEvidence ? `Analisei a presença digital de vocês e notei um ponto objetivo: ${primaryEvidence}` : null,
    `Na ZHEP DEV criamos sites rápidos e sistemas sob medida focados em transformar visitas em pedidos reais de orçamento no WhatsApp (portfólio: ${portfolioUrl}).`,
    'Posso enviar uma ideia rápida aplicada ao negócio de vocês?'
  ].filter(Boolean).join(' ');
}

export function scoreLeadWithSignals({ reason = '', evidence = [], audit = null, source = 'manual', description = '' } = {}) {
  const text = normalizeText([reason, description, ...(evidence || [])].join(' '));
  const siteSignals = [
    'sem site', 'nao foi identificado um dominio', 'sem funil', 'sem pagina', 'formulario',
    'sem https', 'viewport', 'mobile', 'landing', 'site', 'wordpress', 'loja', 'rede social',
    'no standalone website', 'no valid https', 'missing mobile', 'slow initial', 'unreachable', 'social profile'
  ];
  const systemSignals = [
    'frotas', 'recorrente', 'orcamentos', 'varios tipos', 'rastreio', 'sistema', 'dashboard',
    'api', 'automacao', 'whatsapp', 'crm', 'check-in', 'painel', 'booking', 'scheduling', 'saas', 'portal'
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
