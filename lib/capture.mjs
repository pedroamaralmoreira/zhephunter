// Captação autorizada 100% GRATUITA (Brasil + Internacional) com filtro rigoroso de "Apenas Potenciais Clientes":
// 1) Google Maps (Demo Key 100/dia grátis) -> Serper.dev Google Maps (2.500 grátis) -> OpenStreetMap Nominatim (ilimitado)
// 2) Seleção nativa por país (BR, US, PT, GB, CA, ES, AU, IE, FR, DE, IT, MX, AE) com idioma e cultura local na abordagem
// 3) Rejeita redes/franquias/bancos/concessionárias/órgãos públicos, nomes genéricos e sites já modernos e otimizados
// 4) Link gratuito "Ver no Google Maps" automático em todo lead

import { auditWebsite } from './site-audit.mjs';
import { matchPortfolioCase, buildDraftMessage, scoreLeadWithSignals } from './portfolio.mjs';
import { resolveCountryProfile, formatSearchLocation, detectExplicitAddressCountry } from './countries.mjs';
import { classifyPhoneNumber, extractSocialChannelsFromUrl } from './outreach-channels.mjs';

const OSM_HEADERS = {
  'User-Agent': 'ZHEP-Studio/0.9.4 (https://zhep-dev.vercel.app)',
  Accept: 'application/json'
};

const GENERIC_PLACEHOLDER_NAMES = new Set([
  'car repair', 'auto repair', 'car garage', 'mechanic', 'dentist', 'dental', 'clinic', 'doctor',
  'restaurant', 'cafe', 'bakery', 'shop', 'store', 'boutique', 'salon', 'barber',
  'plumber', 'electrician', 'roofing', 'lawyer', 'accountant', 'pharmacy', 'hotel',
  'oficina', 'mecanica', 'oficina mecanica', 'oficina automovel', 'auto eletrica', 'borracharia', 'loja',
  'clinica', 'dentista', 'restaurante', 'padaria', 'barbearia', 'salao', 'farmacia',
  'mercado', 'supermercado', 'estacionamento', 'posto', 'banco', 'escola', 'hospital',
  'taller', 'taller mecanico', 'fontanero', 'abogado', 'clinica dental',
  'garage', 'garage automobile', 'dentiste', 'plombier', 'boulangerie',
  'werkstatt', 'kfz werkstatt', 'zahnarzt', 'autofficina', 'idraulico'
]);

const NON_PROSPECT_BRAND_PATTERNS = [
  // Bancos, órgãos públicos e redes grandes (BR)
  /\b(banco do brasil|bradesco|itau|santander|caixa economica|sicredi|sicoob|nubank|banrisul|safra)\b/i,
  /\b(correios|prefeitura|secretaria municipal|camara municipal|tribunal|policia|detran|receita federal|inss)\b/i,
  /\b(hospital municipal|hospital regional|escola estadual|escola municipal|colegio estadual|universidade federal|ubs|upa)\b/i,
  /\b(carrefour|atacadao|assai|bistek|angeloni|fort atacadista|kompr[aã]o|havan|renner|riachuelo|c&a|americanas|magalu|magazine luiza|casas bahia|leroy merlin|decathlon)\b/i,
  /\b(droga raia|drogasil|panvel|pague menos|drogaria sao paulo|o boticario|cacau show|natura|boticario)\b/i,
  /\b(localiza|movida|unidas|shell|ipiranga|petrobras|br mania|posto br)\b/i,
  // Redes, bancos, varejistas e franquias globais (Internacional)
  /\b(walmart|target|costco|home depot|lowe'?s|cvs|walgreens|rite aid|kroger|publix|safeway|whole foods|trader joe|aldi|lidl|tesco|sainsbury|asda|morrisons|boots|waitrose|marks & spencer|mercadona|el corte ingles|continente|pingo doce|auchan|monoprix|rewe|edeka|esselunga)\b/i,
  /\b(chase bank|bank of america|wells fargo|citibank|capital one|hsbc|barclays|lloyds|natwest|td bank|rbc royal|scotiabank|bmo|pnc bank|bbva|caixabank|bnp paribas|societe generale|deutsche bank|commerzbank|unicredit|intesa sanpaolo|millennium bcp|novo banco)\b/i,
  /\b(mcdonald'?s|burger king|subway|starbucks|kfc|wendy'?s|domino'?s|pizza hut|taco bell|chipotle|dunkin|popeyes|chick-fil-a|five guys|panera|tim hortons|costa coffee|pret a manger|greggs)\b/i,
  /\b(autozone|o'?reilly|advance auto|napa auto|pep boys|jiffy lube|firestone|goodyear|midas|meineke|valvoline|carmax|kwik fit|halfords|maaco|safelite|discount tire|norauto|feu vert|atu|carglass|euromaster)\b/i,
  /\b(best buy|apple store|ikea|7-eleven|circle k|chevron|exxon|mobil|texaco|fedex|ups store|usps|royal mail|post office|nhs|city hall|county court|ayuntamiento|mairie|rathaus|comune di)\b/i,
  // Concessionárias oficiais de montadoras
  /\b(bmw|mercedes-benz|mercedes|toyota|honda|ford|chevrolet|volkswagen|audi|porsche|lexus|nissan|hyundai|kia|jeep|volvo|subaru|mazda|dodge|chrysler|land rover|jaguar|fiat|renault|peugeot|citroen|seat|skoda|opel|dealership|concessionaria|concesionario)\b/i,
  // Entidades culturais, religiosas, parques, ONGs e associações (não são clientes comerciais típicos)
  /\b(museu|museum|museo|musee|igreja|church|iglesia|eglise|kirche|chiesa|paroquia|capela|catedral|templo|teatro|theatre|theater|cinema|parque municipal|monumento|memorial|cemiterio|biblioteca|estadio|sindicato|associacao|fundacao|centro cultural|casa de cultura)\b/i
];

const CAPTURE_COPY = {
  'pt-BR': {
    mapsRating: (count, rating) => `Perfil no Google Maps com ${count} avaliações e nota ${rating}.`,
    category: c => `Categoria: ${c}.`,
    phone: p => `Contato público identificado: ${p}.`,
    email: e => `E-mail público identificado: ${e}.`,
    instagram: i => `Instagram listado: ${i}.`,
    noSiteMaps: 'Negócio ativo no Google Maps sem site próprio.',
    socialMaps: 'Usa apenas rede social no Google Maps, sem site próprio.',
    noSiteOsm: 'Empresa local sem site próprio identificado.',
    socialOsm: 'Usa apenas link de rede social, sem site próprio.',
    highGaps: 'Site atual apresenta gargalos técnicos/mobile com alto potencial.',
    mediumGaps: 'Site com espaço claro para melhorar conversão e orçamento.'
  },
  'pt-PT': {
    mapsRating: (count, rating) => `Perfil no Google Maps com ${count} avaliações (${rating}★).`,
    category: c => `Categoria: ${c}.`,
    phone: p => `Contacto público identificado: ${p}.`,
    email: e => `E-mail público identificado: ${e}.`,
    instagram: i => `Instagram listado: ${i}.`,
    noSiteMaps: 'Empresa ativa no Google Maps sem site próprio.',
    socialMaps: 'Usa apenas rede social no Google Maps, sem site próprio.',
    noSiteOsm: 'Empresa local sem site próprio identificado.',
    socialOsm: 'Usa apenas link de rede social, sem site próprio.',
    highGaps: 'O site atual apresenta falhas técnicas ou de telemóvel com elevado potencial.',
    mediumGaps: 'Oportunidade clara para melhorar a conversão e os pedidos de orçamento.'
  },
  en: {
    mapsRating: (count, rating) => `Google Maps profile with ${count} reviews (${rating}★).`,
    category: c => `Category: ${c}.`,
    phone: p => `Public contact listed: ${p}.`,
    email: e => `Public email found: ${e}.`,
    instagram: i => `Instagram listed: ${i}.`,
    noSiteMaps: 'Active Google Maps business without its own website.',
    socialMaps: 'Only uses a social link on Google Maps — no standalone website.',
    noSiteOsm: 'Local business listed with no own website.',
    socialOsm: 'Only uses a social link — no standalone website.',
    highGaps: 'Current website has critical technical/mobile gaps.',
    mediumGaps: 'Website has clear room to improve conversion & lead capture.'
  },
  es: {
    mapsRating: (count, rating) => `Perfil en Google Maps con ${count} reseñas (${rating}★).`,
    category: c => `Categoría: ${c}.`,
    phone: p => `Contacto público encontrado: ${p}.`,
    email: e => `Correo público encontrado: ${e}.`,
    instagram: i => `Instagram listado: ${i}.`,
    noSiteMaps: 'Negocio activo en Google Maps sin sitio web propio.',
    socialMaps: 'Solo enlaza a una red social en Google Maps, sin web propia.',
    noSiteOsm: 'Negocio local sin sitio web propio identificado.',
    socialOsm: 'Solo utiliza una red social, sin sitio web propio.',
    highGaps: 'La web actual presenta fallos técnicos o móviles con gran margen de mejora.',
    mediumGaps: 'Oportunidad clara para mejorar la conversión y la captación de clientes.'
  },
  fr: {
    mapsRating: (count, rating) => `Fiche Google Maps avec ${count} avis (${rating}★).`,
    category: c => `Catégorie : ${c}.`,
    phone: p => `Contact public trouvé : ${p}.`,
    email: e => `Email public trouvé : ${e}.`,
    instagram: i => `Instagram listé : ${i}.`,
    noSiteMaps: 'Entreprise active sur Google Maps sans site web propre.',
    socialMaps: 'Utilise uniquement un réseau social sur Google Maps, sans site propre.',
    noSiteOsm: 'Entreprise locale sans site web propre identifié.',
    socialOsm: 'Utilise uniquement un lien social, sans site web propre.',
    highGaps: 'Le site actuel présente des freins techniques ou mobiles importants.',
    mediumGaps: 'Opportunité claire d’améliorer la conversion et les demandes de devis.'
  },
  de: {
    mapsRating: (count, rating) => `Google-Maps-Profil mit ${count} Bewertungen (${rating}★).`,
    category: c => `Kategorie: ${c}.`,
    phone: p => `Öffentlicher Kontakt gefunden: ${p}.`,
    email: e => `Öffentliche E-Mail gefunden: ${e}.`,
    instagram: i => `Instagram gelistet: ${i}.`,
    noSiteMaps: 'Aktives Unternehmen auf Google Maps ohne eigene Website.',
    socialMaps: 'Verlinkt auf Google Maps nur auf Social Media statt auf eine eigene Website.',
    noSiteOsm: 'Lokales Unternehmen ohne eigene Website gefunden.',
    socialOsm: 'Nutzt nur ein Social-Media-Profil ohne eigene Website.',
    highGaps: 'Aktuelle Website hat deutliche Technik- oder Mobil-Schwächen.',
    mediumGaps: 'Klares Potenzial für mehr Anfragen und bessere Konversion.'
  },
  it: {
    mapsRating: (count, rating) => `Profilo Google Maps con ${count} recensioni (${rating}★).`,
    category: c => `Categoria: ${c}.`,
    phone: p => `Contatto pubblico trovato: ${p}.`,
    email: e => `Email pubblica trovata: ${e}.`,
    instagram: i => `Instagram indicato: ${i}.`,
    noSiteMaps: 'Attività attiva su Google Maps senza un proprio sito web.',
    socialMaps: 'Usa solo un profilo social su Google Maps, senza sito proprio.',
    noSiteOsm: 'Attività locale senza un sito web proprio identificato.',
    socialOsm: 'Usa solo un link social, senza un sito web proprio.',
    highGaps: 'Il sito attuale presenta criticità tecniche o mobile con alto potenziale.',
    mediumGaps: 'Spazio chiaro per migliorare conversioni e richieste di preventivo.'
  }
};

export function getCaptureCopy(profile = null) {
  if (profile?.locale === 'pt-PT') return CAPTURE_COPY['pt-PT'];
  const lang = String(profile?.lang || 'pt').toLowerCase();
  return CAPTURE_COPY[lang] || CAPTURE_COPY['pt-BR'];
}

export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function detectMarketAndLanguage(location = '', explicitMarket = 'auto', explicitCountry = '') {
  const profile = resolveCountryProfile({ country: explicitCountry, location, market: explicitMarket });
  return { market: profile.market, lang: profile.lang };
}

export { resolveCountryProfile, formatSearchLocation };

export function buildGoogleMapsSearchUrl(name = '', location = '') {
  const q = [name, location].filter(Boolean).join(' ').trim();
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}

export function isNonProspectBrand(name = '', website = '') {
  const cleanName = normalizeText(name).trim();
  if (!cleanName || cleanName.length < 3) return { blocked: true, reason: 'Nome muito curto ou inválido.' };
  if (GENERIC_PLACEHOLDER_NAMES.has(cleanName)) {
    return { blocked: true, reason: 'Nome genérico de categoria sem nome real da empresa.' };
  }
  const combined = `${cleanName} ${normalizeText(website)}`;
  for (const pattern of NON_PROSPECT_BRAND_PATTERNS) {
    if (pattern.test(combined)) {
      return { blocked: true, reason: 'Grande rede, franquia, banco, concessionária ou entidade não-comercial.' };
    }
  }
  return { blocked: false, reason: '' };
}

export function isOsmNonProspectMeta(item = {}) {
  const extra = item.extratags || {};
  if (extra['brand:wikidata'] || extra['operator:wikidata'] || extra['network:wikidata'] || extra.brand) {
    return { blocked: true, reason: 'Marca de rede ou franquia identificada no mapa (tag brand/wikidata).' };
  }
  if (extra.government || extra.diplomatic || extra.military || extra.disused || extra.abandoned) {
    return { blocked: true, reason: 'Órgão público ou estabelecimento inativo.' };
  }
  const opType = normalizeText(extra['operator:type'] || '');
  if (['public', 'government', 'municipal', 'state', 'federal', 'military', 'religious', 'ngo', 'charity'].includes(opType)) {
    return { blocked: true, reason: 'Entidade pública, religiosa ou sem fins lucrativos.' };
  }
  const osmType = normalizeText(item.type || '');
  const blockedTypes = new Set([
    'bank', 'atm', 'townhall', 'courthouse', 'police', 'fire_station', 'post_office', 'embassy',
    'place_of_worship', 'library', 'hospital', 'university', 'college', 'school', 'fuel', 'fast_food',
    'supermarket', 'hypermarket', 'department_store', 'mall', 'parking', 'bus_station',
    'museum', 'attraction', 'artwork', 'memorial', 'monument', 'viewpoint', 'gallery',
    'theatre', 'cinema', 'community_centre', 'park', 'playground', 'grave_yard'
  ]);
  if (blockedTypes.has(osmType)) {
    return { blocked: true, reason: `Categoria não-alvo (${osmType}).` };
  }
  return { blocked: false, reason: '' };
}

export function isPotentialClient(audit, { onlyWithoutWebsite = true } = {}) {
  if (!audit) return { qualified: true, reason: 'Sem auditoria prévia.' };
  if (audit.qualified === false) {
    const reasons = {
      public_domain: 'Domínio institucional/governamental.',
      franchise_locator_url: 'URL de rede/franquia com localizador de unidades.',
      bot_protected_site: 'Site protegido por WAF/Cloudflare.',
      modern_site_already_optimized: 'Já possui site moderno, rápido, HTTPS, mobile e com conversão ativa.'
    };
    return { qualified: false, reason: reasons[audit.rejectReason] || 'Não se encaixa no perfil de potencial cliente.' };
  }
  if (!audit.hasWebsite) {
    return {
      qualified: true,
      reason: audit.socialOnlyUrl ? 'Usa apenas rede social, sem site próprio (alto potencial).' : 'Sem site próprio (alto potencial).'
    };
  }
  if (!audit.reachable) return { qualified: true, reason: 'Site atual fora do ar ou estacionado.' };
  if (onlyWithoutWebsite) {
    return { qualified: false, reason: 'Já possui site próprio ativo (filtro: somente empresas sem site).' };
  }
  if (!audit.https || !audit.mobileFriendly || audit.opportunityType === 'slow_site' || audit.opportunityType === 'broken_site') {
    return { qualified: true, reason: `${audit.issueCount || 1} gargalo(s) técnico(s) real(is) detectado(s).` };
  }
  return { qualified: false, reason: 'Já possui site ativo com HTTPS e mobile funcionando.' };
}

function buildNominatimTerms(query) {
  const q = normalizeText(query);
  if (/oficina|mecanic|auto\b|autocenter|automovel|funilaria|pneu|nautic|estetica automotiva|autopeca|borracharia|auto repair|car repair|car garage|body shop|detailing|taller|garage automobile|werkstatt|autofficina/.test(q)) {
    return ['car repair', 'car parts', query];
  }
  if (/engenharia|industri|construtor|obra|remodelac|arquitet|metalurg|eletric|hidraulic|canalizador|serralher|roofing|plumb|hvac|contractor|landscap|construction|builder|reformas|fontanero|plombier|couvreur|sanitar|heizung|dachdecker|idraulico|ristrutturazioni/.test(q)) {
    return ['plumber', 'electrician', 'architect', 'company', query];
  }
  if (/loja|comercio|moda|roupa|calcad|moveis|eletronic|otica|joalher|presente|boutique|varejo|furniture|jewelry|clothes|tienda|negozio/.test(q)) {
    return ['clothes', 'furniture', 'jewelry', query];
  }
  if (/clinic|dentist|odont|dentaria|medic|saude|estetic|salao|barbear|veterinar|pet|psicolog|fisioterap|med spa|chiropract|beauty|hair|dentiste|beaute|zahnarzt|kosmetik|physio/.test(q)) {
    return ['dentist', 'clinic', 'beauty', 'hairdresser', query];
  }
  if (/advoc|advogad|contabil|imobiliar|law firm|lawyer|attorney|accountant|real estate|abogado|avocat|rechtsanwalt|avvocato/.test(q)) {
    return ['lawyer', 'accountant', 'estate agent', query];
  }
  if (/restaur|padar|cafe|lanch|hamburg|pizz|bar\b|gastron|docer|bakery|boulangerie/.test(q)) {
    return ['restaurant', 'bakery', 'cafe', query];
  }
  if (/evento|escol|faculd|univers|academ|curso|hotel|pousad|fitness|gym/.test(q)) {
    return ['fitness centre', 'hotel', 'school', query];
  }
  return [query];
}

function formatNominatimAddress(addr = {}, fallbackLocation = '') {
  const street = addr.road || addr.pedestrian || '';
  const num = addr.house_number ? `, ${addr.house_number}` : '';
  const suburb = addr.suburb || addr.neighbourhood || addr.quarter || '';
  const city = addr.city || addr.town || addr.municipality || addr.village || '';
  const country = addr.country_code ? String(addr.country_code).toUpperCase() : '';
  const parts = [street ? `${street}${num}` : '', suburb, city, country && country !== 'BR' ? country : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : (fallbackLocation || 'Não informada');
}

function normalizeWebsite(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (val.includes('.')) return `https://${val}`;
  return '';
}

function normalizePhone(tags = {}) {
  const raw = tags['contact:whatsapp'] || tags.whatsapp || tags.phone || tags['contact:phone'] || '';
  return String(raw).split(';')[0].trim();
}

export async function captureFromOpenStreetMap({
  query,
  location = '',
  country = '',
  limit = 10,
  niche = '',
  campaignId = null,
  existingLeads = [],
  market: requestedMarket = 'auto',
  onlyPotentials = true,
  onlyWithoutWebsite = true,
  capturedBy = 'hunter'
}) {
  const cleanQuery = String(query || '').trim();
  const cleanLocation = String(location || '').trim();
  if (!cleanQuery || !cleanLocation) {
    const error = new Error('Informe o nicho e a cidade (ex.: "oficina mecânica" em "Itajaí SC" ou "dentist" em "Miami, FL").');
    error.statusCode = 422;
    throw error;
  }

  const profile = resolveCountryProfile({ country, location: cleanLocation, market: requestedMarket });
  const { market, lang, locale } = profile;
  const copy = getCaptureCopy(profile);
  const maxResults = Math.max(1, Math.min(20, Number(limit) || 10));
  const nominatimBase = (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
  const locQuery = formatSearchLocation(cleanLocation, profile);

  const nomRes = await fetch(
    `${nominatimBase}/search?q=${encodeURIComponent(locQuery)}&format=json&limit=1`,
    { headers: OSM_HEADERS, signal: AbortSignal.timeout(12_000) }
  );
  if (!nomRes.ok) {
    const error = new Error('Serviço gratuito de mapas (OpenStreetMap) indisponível agora. Tente novamente em alguns segundos.');
    error.statusCode = 502;
    throw error;
  }
  const nomList = await nomRes.json();
  const cityPlace = Array.isArray(nomList) ? nomList[0] : null;
  if (!cityPlace?.boundingbox) {
    const error = new Error(`Cidade "${cleanLocation}" (${profile.name}) não encontrada no mapa aberto. Tente outra cidade.`);
    error.statusCode = 404;
    throw error;
  }

  const [south, north, west, east] = cityPlace.boundingbox;
  const minLat = Number(south) - 0.35;
  const maxLat = Number(north) + 0.35;
  const minLon = Number(west) - 0.35;
  const maxLon = Number(east) + 0.35;
  const viewbox = `${west},${north},${east},${south}`;
  const terms = [...new Set(buildNominatimTerms(cleanQuery))];

  const rawPlaces = [];
  const seenPlaceIds = new Set();
  const isLocalFixture = /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(nominatimBase);

  for (let idx = 0; idx < terms.length; idx++) {
    const term = terms[idx];
    if (rawPlaces.length >= maxResults * 4) break;
    if (idx > 0 && !isLocalFixture) {
      await new Promise(resolve => setTimeout(resolve, 1100));
    }
    try {
      const url = `${nominatimBase}/search?q=${encodeURIComponent(term)}&viewbox=${encodeURIComponent(viewbox)}&bounded=1&format=jsonv2&addressdetails=1&extratags=1&limit=${Math.min(35, maxResults * 4)}`;
      const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) continue;
      const list = await res.json();
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const key = `${item.osm_type || 'node'}:${item.osm_id || item.place_id}`;
        if (seenPlaceIds.has(key)) continue;
        // Garante que o resultado realmente pertence à região pesquisada (evita vazamento de outros países)
        const lat = Number(item.lat);
        const lon = Number(item.lon);
        if (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(minLat)) {
          if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) continue;
        }
        seenPlaceIds.add(key);
        rawPlaces.push(item);
      }
    } catch {
      // continua para o próximo termo
    }
  }

  const existingKeys = new Set(
    existingLeads.flatMap(lead => [
      lead.externalId ? `id:${lead.externalId}` : null,
      lead.name ? `name:${lead.name.toLowerCase().trim()}` : null
    ]).filter(Boolean)
  );

  const created = [];
  const skipped = [];
  const rejected = [];

  for (const item of rawPlaces) {
    if (created.length >= maxResults) break;
    const name = String(item.name || '').trim();
    if (!name || name.length < 2) continue;

    const extId = `osm:${item.osm_type || 'node'}:${item.osm_id || item.place_id}`;
    if (existingKeys.has(`id:${extId}`) || existingKeys.has(`name:${name.toLowerCase()}`)) {
      skipped.push({ name, reason: 'Já cadastrado no Radar.' });
      continue;
    }

    // 0) Filtro Gate 0: metadados OSM (brand/wikidata/government/operator:type/categorias não-alvo)
    const osmMetaCheck = isOsmNonProspectMeta(item);
    if (osmMetaCheck.blocked) {
      rejected.push({ name, reason: osmMetaCheck.reason });
      continue;
    }

    const extra = item.extratags || {};
    const website = normalizeWebsite(extra.website || extra['contact:website'] || extra.url);

    // 1) Filtro Gate 1: anti-redes/franquias/bancos/concessionárias/genéricos
    const brandCheck = isNonProspectBrand(name, website);
    if (brandCheck.blocked) {
      rejected.push({ name, reason: brandCheck.reason });
      continue;
    }

    const phone = normalizePhone(extra);
    const addressText = formatNominatimAddress(item.address, locQuery);
    const googleMapsUrl = buildGoogleMapsSearchUrl(name, locQuery);
    const osmUrl = item.lat && item.lon
      ? `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}#map=18/${item.lat}/${item.lon}`
      : '';

    const audit = await auditWebsite(website || null, { timeoutMs: 4500, lang, locale });
    const finalPhone = phone || audit.detectedPhone || '';
    const finalEmail = extra['contact:email'] || extra.email || audit.detectedEmail || '';

    // 2) Filtro rigoroso "Apenas Potenciais Clientes" — por padrão só aceita quem NÃO tem site próprio ativo
    if (onlyPotentials) {
      const pot = isPotentialClient(audit, { onlyWithoutWebsite });
      if (!pot.qualified) {
        rejected.push({ name, reason: pot.reason });
        continue;
      }
    }

    const evidence = [...audit.evidence];
    if (finalPhone) evidence.unshift(copy.phone(finalPhone));
    if (finalEmail) evidence.push(copy.email(finalEmail));
    if (extra['contact:instagram'] || extra.instagram) {
      evidence.push(copy.instagram(extra['contact:instagram'] || extra.instagram));
    }

    const reason = !audit.hasWebsite
      ? (audit.socialOnlyUrl ? copy.socialOsm : copy.noSiteOsm)
      : audit.opportunityLevel === 'alta'
        ? copy.highGaps
        : copy.mediumGaps;

    const portfolioMatch = matchPortfolioCase({ name, niche: niche || cleanQuery, reason, evidence });
    const scored = scoreLeadWithSignals({ reason, evidence, audit, source: 'openstreetmap' });
    const message = buildDraftMessage({
      name,
      source: 'openstreetmap',
      reason,
      evidence,
      lang,
      locale,
      country: profile.code,
      location: addressText,
      market
    });
    const now = new Date().toISOString();
    const phoneMeta = classifyPhoneNumber(finalPhone, profile.code);
    const socialFromUrl = extractSocialChannelsFromUrl(audit.socialOnlyUrl || website || '');
    const rawIg = String(extra['contact:instagram'] || extra.instagram || '').trim();
    const rawFb = String(extra['contact:facebook'] || extra.facebook || '').trim();
    const instagramUrl = socialFromUrl.instagramUrl || (rawIg ? (/^https?:\/\//i.test(rawIg) ? rawIg : `https://www.instagram.com/${rawIg.replace(/^@/, '')}/`) : '');
    const facebookUrl = socialFromUrl.facebookUrl || (rawFb ? (/^https?:\/\//i.test(rawFb) ? rawFb : `https://www.facebook.com/${rawFb.replace(/^@/, '')}`) : '');
    const linkedinUrl = socialFromUrl.linkedinUrl || '';

    const lead = {
      id: crypto.randomUUID(),
      externalId: extId,
      campaignId,
      name,
      location: addressText,
      country: profile.code,
      locale,
      market,
      lang,
      source: 'openstreetmap',
      capturedBy,
      website: audit.socialOnlyUrl ? '' : website,
      url: googleMapsUrl || osmUrl,
      googleMapsUrl,
      phone: finalPhone,
      phoneType: phoneMeta.kind,
      whatsappLikely: phoneMeta.whatsappLikely,
      email: finalEmail,
      instagramUrl,
      facebookUrl,
      linkedinUrl,
      portfolioCase: portfolioMatch.caseName,
      audit,
      ...scored,
      reason,
      status: 'Novo',
      evidence,
      message,
      alerta_enviado_em: null,
      createdAt: now,
      updatedAt: now
    };

    created.push(lead);
    existingKeys.add(`id:${extId}`);
    existingKeys.add(`name:${name.toLowerCase()}`);
  }

  return {
    provider: 'openstreetmap',
    country: profile.code,
    locale,
    market,
    lang,
    onlyPotentials: Boolean(onlyPotentials),
    onlyWithoutWebsite: Boolean(onlyWithoutWebsite),
    query: `${cleanQuery} · ${locQuery}`,
    found: rawPlaces.length,
    createdCount: created.length,
    skippedCount: skipped.length,
    rejectedNonPotentialCount: rejected.length,
    created,
    skipped,
    rejected
  };
}

function unwrapGoogleRedirectUrl(rawUrl) {
  const val = normalizeWebsite(rawUrl);
  if (!val) return '';
  try {
    const parsed = new URL(val);
    if (/google\./i.test(parsed.hostname) && (parsed.pathname.includes('/goto') || parsed.pathname.includes('/url'))) {
      const target = parsed.searchParams.get('url') || parsed.searchParams.get('q');
      if (target && /^https?:\/\//i.test(target)) return target.trim();
    }
  } catch {}
  return val;
}

export async function captureFromGooglePlaces({
  query,
  location = '',
  country = '',
  limit = 10,
  niche = '',
  campaignId = null,
  existingLeads = [],
  market: requestedMarket = 'auto',
  onlyPotentials = true,
  onlyWithoutWebsite = true,
  capturedBy = 'hunter'
}) {
  const apiKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
  if (!apiKey) {
    const error = new Error('GOOGLE_MAPS_API_KEY não configurada. Cole sua Google Maps Demo Key grátis na aba Config.');
    error.statusCode = 400;
    throw error;
  }

  const cleanQuery = String(query || '').trim();
  const cleanLocation = String(location || '').trim();
  if (!cleanQuery && !cleanLocation) {
    const error = new Error('Informe o termo de busca (query) ou nicho e localidade.');
    error.statusCode = 422;
    throw error;
  }

  const profile = resolveCountryProfile({ country, location: cleanLocation || cleanQuery, market: requestedMarket });
  const { market, lang, locale } = profile;
  const copy = getCaptureCopy(profile);
  const searchLocation = cleanLocation ? formatSearchLocation(cleanLocation, profile) : '';
  const textQuery = [cleanQuery, searchLocation].filter(Boolean).join(' ').trim();

  const maxResults = Math.max(1, Math.min(20, Number(limit) || 10));
  // Ao filtrar somente empresas SEM site, pede 20 resultados na mesma chamada (1 crédito) para sobrar mais leads reais sem site
  const fetchCount = onlyPotentials && onlyWithoutWebsite ? 20 : maxResults;
  const endpoint = process.env.GOOGLE_PLACES_API_URL || 'https://places.googleapis.com/v1/places:searchText';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.websiteUri,places.nationalPhoneNumber,places.internationalPhoneNumber,places.rating,places.userRatingCount,places.googleMapsUri'
    },
    body: JSON.stringify({
      textQuery,
      languageCode: profile.googleLang,
      maxResultCount: fetchCount
    }),
    signal: AbortSignal.timeout(15_000)
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload?.error?.message || `Falha ao consultar Google Places API (HTTP ${response.status}).`);
    err.statusCode = response.status === 429 ? 429 : 502;
    throw err;
  }

  const places = Array.isArray(payload.places) ? payload.places : [];
  const existingKeys = new Set(
    existingLeads.flatMap(lead => [
      lead.externalId ? `id:${lead.externalId}` : null,
      lead.name ? `name:${lead.name.toLowerCase().trim()}` : null
    ]).filter(Boolean)
  );

  const created = [];
  const skipped = [];
  const rejected = [];

  for (const place of places) {
    if (created.length >= maxResults) break;
    const name = place.displayName?.text?.trim();
    if (!name) continue;
    const extId = `gmaps:${place.id}`;
    if (existingKeys.has(`id:${extId}`) || existingKeys.has(`id:${place.id}`) || existingKeys.has(`name:${name.toLowerCase()}`)) {
      skipped.push({ name, reason: 'Já cadastrado no Radar.' });
      continue;
    }

    const address = place.formattedAddress || searchLocation || cleanLocation || 'Não informada';
    // Evita vazamento de empresas de outro país (ex.: busca em Portugal trazendo endereço do Brasil)
    const explicitAddrCountry = detectExplicitAddressCountry(place.formattedAddress || '');
    if (explicitAddrCountry && explicitAddrCountry !== profile.code) {
      rejected.push({ name, reason: `Endereço fora do país selecionado (${explicitAddrCountry} ≠ ${profile.code}).` });
      continue;
    }

    const cleanWebsite = unwrapGoogleRedirectUrl(place.websiteUri || '');
    const brandCheck = isNonProspectBrand(name, cleanWebsite);
    if (brandCheck.blocked) {
      rejected.push({ name, reason: brandCheck.reason });
      continue;
    }

    const audit = await auditWebsite(cleanWebsite || null, { timeoutMs: 4500, lang, locale });
    if (onlyPotentials) {
      const pot = isPotentialClient(audit, { onlyWithoutWebsite });
      if (!pot.qualified) {
        rejected.push({ name, reason: pot.reason });
        continue;
      }
    }

    const finalPhone = (place.internationalPhoneNumber || place.nationalPhoneNumber || audit.detectedPhone || '').trim();
    const finalEmail = (audit.detectedEmail || '').trim();

    const evidence = [...audit.evidence];
    if (place.rating && place.userRatingCount) {
      evidence.unshift(copy.mapsRating(place.userRatingCount, place.rating));
    }
    if (finalPhone) evidence.push(copy.phone(finalPhone));
    if (finalEmail) evidence.push(copy.email(finalEmail));

    const reason = !audit.hasWebsite
      ? (audit.socialOnlyUrl ? copy.socialMaps : copy.noSiteMaps)
      : audit.opportunityLevel === 'alta'
        ? copy.highGaps
        : copy.mediumGaps;

    const portfolioMatch = matchPortfolioCase({ name, niche: niche || cleanQuery, reason, evidence });
    const scored = scoreLeadWithSignals({ reason, evidence, audit, source: 'google_places' });
    const message = buildDraftMessage({
      name,
      source: 'google_places',
      reason,
      evidence,
      lang,
      locale,
      country: profile.code,
      location: address,
      market
    });
    const now = new Date().toISOString();
    const googleMapsUrl = place.googleMapsUri || buildGoogleMapsSearchUrl(name, address);
    const phoneMeta = classifyPhoneNumber(finalPhone, profile.code);
    const social = extractSocialChannelsFromUrl(audit.socialOnlyUrl || cleanWebsite || '');

    const lead = {
      id: crypto.randomUUID(),
      externalId: extId,
      campaignId,
      name,
      location: address,
      country: profile.code,
      locale,
      market,
      lang,
      source: 'google_places',
      capturedBy,
      website: audit.socialOnlyUrl ? '' : cleanWebsite,
      url: googleMapsUrl,
      googleMapsUrl,
      phone: finalPhone,
      phoneType: phoneMeta.kind,
      whatsappLikely: phoneMeta.whatsappLikely,
      email: finalEmail,
      instagramUrl: social.instagramUrl,
      facebookUrl: social.facebookUrl,
      linkedinUrl: social.linkedinUrl,
      rating: place.rating || null,
      reviewCount: place.userRatingCount || null,
      portfolioCase: portfolioMatch.caseName,
      audit,
      ...scored,
      reason,
      status: 'Novo',
      evidence,
      message,
      alerta_enviado_em: null,
      createdAt: now,
      updatedAt: now
    };

    created.push(lead);
    existingKeys.add(`id:${extId}`);
    existingKeys.add(`name:${name.toLowerCase()}`);
  }

  return {
    provider: 'google_places',
    country: profile.code,
    locale,
    market,
    lang,
    onlyPotentials: Boolean(onlyPotentials),
    onlyWithoutWebsite: Boolean(onlyWithoutWebsite),
    query: textQuery,
    found: places.length,
    createdCount: created.length,
    skippedCount: skipped.length,
    rejectedNonPotentialCount: rejected.length,
    created,
    skipped,
    rejected
  };
}

export async function captureFromSerperMaps({
  query,
  location = '',
  country = '',
  limit = 10,
  niche = '',
  campaignId = null,
  existingLeads = [],
  market: requestedMarket = 'auto',
  onlyPotentials = true,
  onlyWithoutWebsite = true,
  capturedBy = 'hunter'
}) {
  const apiKey = (process.env.SERPER_API_KEY || '').trim();
  if (!apiKey) {
    const error = new Error('SERPER_API_KEY não configurada. Cole sua chave gratuita do Serper.dev na aba Config.');
    error.statusCode = 400;
    throw error;
  }

  const cleanQuery = String(query || '').trim();
  const cleanLocation = String(location || '').trim();
  if (!cleanQuery && !cleanLocation) {
    const error = new Error('Informe o nicho e a cidade para buscar no Serper Maps.');
    error.statusCode = 422;
    throw error;
  }

  const profile = resolveCountryProfile({ country, location: cleanLocation || cleanQuery, market: requestedMarket });
  const { market, lang, locale, gl, hl } = profile;
  const copy = getCaptureCopy(profile);
  const searchLocation = cleanLocation ? formatSearchLocation(cleanLocation, profile) : '';
  const textQuery = [cleanQuery, searchLocation].filter(Boolean).join(' ').trim();

  const maxResults = Math.max(1, Math.min(20, Number(limit) || 10));
  const endpoint = process.env.SERPER_API_URL || 'https://google.serper.dev/maps';

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ q: textQuery, gl, hl }),
    signal: AbortSignal.timeout(15_000)
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload?.message || payload?.error || `Falha ao consultar Serper Maps (HTTP ${response.status}).`);
    err.statusCode = response.status === 429 ? 429 : 502;
    throw err;
  }

  const places = Array.isArray(payload.places) ? payload.places : [];
  const existingKeys = new Set(
    existingLeads.flatMap(lead => [
      lead.externalId ? `id:${lead.externalId}` : null,
      lead.name ? `name:${lead.name.toLowerCase().trim()}` : null
    ]).filter(Boolean)
  );

  const created = [];
  const skipped = [];
  const rejected = [];

  for (const place of places) {
    if (created.length >= maxResults) break;
    const name = String(place.title || place.name || '').trim();
    if (!name || name.length < 2) continue;

    const rawId = place.cid || place.placeId || `${name.toLowerCase()}:${place.address || ''}`;
    const extId = `serper:${rawId}`;
    if (existingKeys.has(`id:${extId}`) || existingKeys.has(`name:${name.toLowerCase()}`)) {
      skipped.push({ name, reason: 'Já cadastrado no Radar.' });
      continue;
    }

    const address = String(place.address || searchLocation || cleanLocation || 'Não informada').trim();
    const explicitAddrCountry = detectExplicitAddressCountry(place.address || '');
    if (explicitAddrCountry && explicitAddrCountry !== profile.code) {
      rejected.push({ name, reason: `Endereço fora do país selecionado (${explicitAddrCountry} ≠ ${profile.code}).` });
      continue;
    }

    const cleanWebsite = unwrapGoogleRedirectUrl(place.website || '');
    const brandCheck = isNonProspectBrand(name, cleanWebsite);
    if (brandCheck.blocked) {
      rejected.push({ name, reason: brandCheck.reason });
      continue;
    }

    const audit = await auditWebsite(cleanWebsite || null, { timeoutMs: 4500, lang, locale });
    if (onlyPotentials) {
      const pot = isPotentialClient(audit, { onlyWithoutWebsite });
      if (!pot.qualified) {
        rejected.push({ name, reason: pot.reason });
        continue;
      }
    }

    const finalPhone = String(place.phoneNumber || place.phone || audit.detectedPhone || '').trim();
    const finalEmail = String(audit.detectedEmail || '').trim();
    const rating = Number(place.rating) || null;
    const reviewCount = Number(place.ratingCount || place.reviews) || null;

    const evidence = [...audit.evidence];
    if (rating && reviewCount) {
      evidence.unshift(copy.mapsRating(reviewCount, rating));
    }
    if (place.type || place.category) {
      evidence.push(copy.category(place.type || place.category));
    }
    if (finalPhone) evidence.push(copy.phone(finalPhone));
    if (finalEmail) evidence.push(copy.email(finalEmail));

    const reason = !audit.hasWebsite
      ? (audit.socialOnlyUrl ? copy.socialMaps : copy.noSiteMaps)
      : audit.opportunityLevel === 'alta'
        ? copy.highGaps
        : copy.mediumGaps;

    const portfolioMatch = matchPortfolioCase({ name, niche: niche || place.type || cleanQuery, reason, evidence });
    const scored = scoreLeadWithSignals({ reason, evidence, audit, source: 'serper_maps' });
    const message = buildDraftMessage({
      name,
      source: 'serper_maps',
      reason,
      evidence,
      lang,
      locale,
      country: profile.code,
      location: address,
      market
    });
    const now = new Date().toISOString();
    const googleMapsUrl = place.cid
      ? `https://www.google.com/maps/?cid=${encodeURIComponent(String(place.cid))}`
      : buildGoogleMapsSearchUrl(name, address);
    const phoneMeta = classifyPhoneNumber(finalPhone, profile.code);
    const social = extractSocialChannelsFromUrl(audit.socialOnlyUrl || cleanWebsite || '');

    const lead = {
      id: crypto.randomUUID(),
      externalId: extId,
      campaignId,
      name,
      location: address,
      country: profile.code,
      locale,
      market,
      lang,
      source: 'serper_maps',
      capturedBy,
      website: audit.socialOnlyUrl ? '' : cleanWebsite,
      url: googleMapsUrl,
      googleMapsUrl,
      phone: finalPhone,
      phoneType: phoneMeta.kind,
      whatsappLikely: phoneMeta.whatsappLikely,
      email: finalEmail,
      instagramUrl: social.instagramUrl,
      facebookUrl: social.facebookUrl,
      linkedinUrl: social.linkedinUrl,
      rating,
      reviewCount,
      portfolioCase: portfolioMatch.caseName,
      audit,
      ...scored,
      reason,
      status: 'Novo',
      evidence,
      message,
      alerta_enviado_em: null,
      createdAt: now,
      updatedAt: now
    };

    created.push(lead);
    existingKeys.add(`id:${extId}`);
    existingKeys.add(`name:${name.toLowerCase()}`);
  }

  return {
    provider: 'serper_maps',
    country: profile.code,
    locale,
    market,
    lang,
    onlyPotentials: Boolean(onlyPotentials),
    onlyWithoutWebsite: Boolean(onlyWithoutWebsite),
    query: textQuery,
    found: places.length,
    createdCount: created.length,
    skippedCount: skipped.length,
    rejectedNonPotentialCount: rejected.length,
    created,
    skipped,
    rejected
  };
}

// Captação inteligente: tenta Google Maps (Demo/Standard) -> Serper Maps -> OpenStreetMap (fallback automático em caso de cota diária)
export async function captureBestProvider(params = {}) {
  const requested = String(params.provider || 'auto').toLowerCase().trim();
  if (requested === 'google' || requested === 'google_places') return await captureFromGooglePlaces(params);
  if (requested === 'serper' || requested === 'serper_maps') return await captureFromSerperMaps(params);
  if (requested === 'free' || requested === 'openstreetmap' || requested === 'osm') return await captureFromOpenStreetMap(params);

  const attempts = [];
  if ((process.env.GOOGLE_MAPS_API_KEY || '').trim()) attempts.push({ name: 'google_places', fn: captureFromGooglePlaces });
  if ((process.env.SERPER_API_KEY || '').trim()) attempts.push({ name: 'serper_maps', fn: captureFromSerperMaps });
  attempts.push({ name: 'openstreetmap', fn: captureFromOpenStreetMap });

  const fallbackErrors = [];
  for (const step of attempts) {
    try {
      const result = await step.fn(params);
      if (fallbackErrors.length) result.fallbackNotes = fallbackErrors;
      return result;
    } catch (err) {
      fallbackErrors.push(`${step.name}: ${err.message}`);
    }
  }
  throw new Error(fallbackErrors.join(' | ') || 'Nenhuma fonte de captação respondeu.');
}
