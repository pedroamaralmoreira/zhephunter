// Catálogo oficial de cases da ZHEP DEV + qualificação e geração determinística de rascunho.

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
      'motor', 'borracharia', 'pneu', 'carros', 'veiculos', 'frota', 'frotas', 'autopecas'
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
      'logistica', 'energia', 'solar', 'arquitetura', 'tecnico', 'b2b', 'fabrica'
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
      'distribuidora', 'papelaria', 'moveis', 'pet shop', 'farmacia', 'otica', 'restaurante'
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
      'credenciamento', 'inscricao', 'inscricoes', 'certificado', 'associacao', 'ong', 'palestra'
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
      'consultorio', 'estetica', 'imobiliaria', 'advocacia', 'contabilidade', 'crm', 'ia', 'agente'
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

  // Fallback seguro quando não há palavra-chave direta: CEAG para automação/sistema ou Tamarrado Shop para comercial.
  const fallback = haystack.includes('sistema') || haystack.includes('api') ? PORTFOLIO_CASES[4] : PORTFOLIO_CASES[2];
  return {
    caseId: fallback.id,
    caseName: fallback.name,
    segment: fallback.segment,
    recommendedOffer: fallback.offer,
    matchedKeywords: []
  };
}

export function buildDraftMessage({ name, source = 'manual', reason = '', evidence = [], portfolioMatch, budget = '', jobTitle = '' }) {
  const caseName = portfolioMatch?.caseName || 'nosso portfólio';
  const primaryEvidence = Array.isArray(evidence) && evidence.length > 0 ? evidence[0] : reason;
  const portfolioUrl = (process.env.ZHEP_PORTFOLIO_URL || '').trim();
  const portfolioHint = portfolioUrl ? ` (portfólio: ${portfolioUrl})` : '';

  if (source === 'workana' || source === 'upwork') {
    const titleLabel = jobTitle || name;
    const budgetNote = budget ? ` dentro da faixa prevista (${budget})` : '';
    return [
      `Olá! Li os detalhes do projeto "${titleLabel}" e ele tem ótima aderência com o que entregamos na ZHEP DEV${portfolioHint}.`,
      `Temos experiência direta em soluções semelhantes — como o case ${caseName} — com foco em entrega enxuta, código limpo e resultado rápido${budgetNote}.`,
      primaryEvidence ? `Ponto que chamou atenção no escopo: ${primaryEvidence}` : null,
      'Posso dividir a entrega em marcos claros e já te apresentar um plano técnico objetivo antes de começarmos. Podemos alinhar os detalhes?'
    ].filter(Boolean).join(' ');
  }

  return [
    `Olá, equipe da ${name}!`,
    primaryEvidence ? `Analisei a presença digital de vocês e notei um ponto objetivo: ${primaryEvidence}` : null,
    `Na ZHEP DEV desenvolvemos soluções sob medida para esse cenário (como o case ${caseName}${portfolioHint}), focadas em transformar visitas em pedidos reais de orçamento no WhatsApp.`,
    'Posso enviar uma ideia rápida aplicada ao negócio de vocês?'
  ].filter(Boolean).join(' ');
}

export function scoreLeadWithSignals({ reason = '', evidence = [], audit = null, source = 'manual', description = '' } = {}) {
  const text = normalizeText([reason, description, ...(evidence || [])].join(' '));
  const siteSignals = ['sem site', 'nao foi identificado um dominio', 'sem funil', 'sem pagina', 'formulario', 'sem https', 'viewport', 'mobile', 'landing', 'site', 'wordpress', 'loja'];
  const systemSignals = ['frotas', 'recorrente', 'orcamentos', 'varios tipos', 'rastreio', 'sistema', 'dashboard', 'api', 'automacao', 'whatsapp', 'crm', 'check-in', 'painel'];

  let site = Math.min(98, 52 + siteSignals.filter(s => text.includes(s)).length * 11);
  let system = Math.min(92, 34 + systemSignals.filter(s => text.includes(s)).length * 10);

  if (audit) {
    if (!audit.hasWebsite || !audit.reachable) site = Math.max(site, 90);
    if (audit.hasWebsite && !audit.https) site = Math.min(98, site + 10);
    if (audit.hasWebsite && !audit.mobileFriendly) site = Math.min(98, site + 10);
    if (audit.hasWebsite && audit.reachable && audit.https && audit.mobileFriendly && audit.hasWhatsAppCta) {
      site = Math.min(site, 58);
    }
  }

  if (source === 'workana' || source === 'upwork') {
    const score = Math.max(site, system, 72);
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
