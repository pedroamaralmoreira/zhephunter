// Captação autorizada 100% GRATUITA (Brasil + Internacional) com filtro rigoroso de "Apenas Potenciais Clientes":
// 1) OpenStreetMap Nominatim global (zero chave, zero cartão, funciona em BR, EUA, UK, Canadá, Europa, Austrália)
// 2) Link gratuito "Ver no Google Maps" automático em todo lead (reviews, fotos e WhatsApp em 1 clique sem pagar API)
// 3) Rejeita redes/franquias/bancos/concessionárias/órgãos públicos, nomes genéricos e sites já modernos e otimizados
// 4) Google Places API oficial segue suportada como opcional caso GOOGLE_MAPS_API_KEY seja informada

import { auditWebsite } from './site-audit.mjs';
import { matchPortfolioCase, buildDraftMessage, scoreLeadWithSignals } from './portfolio.mjs';

const OSM_HEADERS = {
  'User-Agent': 'ZHEP-Studio/0.8.0 (https://zhep-dev.vercel.app)',
  Accept: 'application/json'
};

const GENERIC_PLACEHOLDER_NAMES = new Set([
  'car repair', 'auto repair', 'mechanic', 'dentist', 'dental', 'clinic', 'doctor',
  'restaurant', 'cafe', 'bakery', 'shop', 'store', 'boutique', 'salon', 'barber',
  'plumber', 'electrician', 'roofing', 'lawyer', 'accountant', 'pharmacy', 'hotel',
  'oficina', 'mecanica', 'oficina mecanica', 'auto eletrica', 'borracharia', 'loja',
  'clinica', 'dentista', 'restaurante', 'padaria', 'barbearia', 'salao', 'farmacia',
  'mercado', 'supermercado', 'estacionamento', 'posto', 'banco', 'escola', 'hospital'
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
  /\b(walmart|target|costco|home depot|lowe'?s|cvs|walgreens|rite aid|kroger|publix|safeway|whole foods|trader joe|aldi|lidl|tesco|sainsbury|asda|morrisons|boots|waitrose|marks & spencer)\b/i,
  /\b(chase bank|bank of america|wells fargo|citibank|capital one|hsbc|barclays|lloyds|natwest|td bank|rbc royal|scotiabank|bmo|pnc bank)\b/i,
  /\b(mcdonald'?s|burger king|subway|starbucks|kfc|wendy'?s|domino'?s|pizza hut|taco bell|chipotle|dunkin|popeyes|chick-fil-a|five guys|panera|tim hortons|costa coffee|pret a manger|greggs)\b/i,
  /\b(autozone|o'?reilly|advance auto|napa auto|pep boys|jiffy lube|firestone|goodyear|midas|meineke|valvoline|carmax|kwik fit|halfords|maaco|safelite|discount tire)\b/i,
  /\b(best buy|apple store|ikea|7-eleven|circle k|chevron|exxon|mobil|texaco|fedex|ups store|usps|royal mail|post office|nhs|city hall|county court)\b/i,
  // Concessionárias oficiais de montadoras
  /\b(bmw|mercedes-benz|mercedes|toyota|honda|ford|chevrolet|volkswagen|audi|porsche|lexus|nissan|hyundai|kia|jeep|volvo|subaru|mazda|dodge|chrysler|land rover|jaguar|fiat|renault|peugeot|citroen|dealership|concessionaria)\b/i,
  // Entidades culturais, religiosas, parques, ONGs e associações (não são clientes comerciais típicos)
  /\b(museu|museum|igreja|church|paroquia|capela|catedral|templo|teatro|theatre|theater|cinema|parque municipal|monumento|memorial|cemiterio|biblioteca|estadio|sindicato|associacao|fundacao|centro cultural|casa de cultura)\b/i
];

const INTL_LOCATION_REGEX = /\b(usa|u\.s\.a\.|united states|uk|u\.k\.|united kingdom|england|scotland|wales|canada|australia|ireland|portugal|spain|espanha|germany|alemanha|france|franca|italy|italia|netherlands|holanda|switzerland|suica|uae|dubai|miami|austin|new york|nyc|los angeles|orlando|tampa|dallas|houston|chicago|seattle|boston|atlanta|san diego|san francisco|denver|phoenix|las vegas|london|manchester|birmingham|edinburgh|toronto|vancouver|montreal|calgary|sydney|melbourne|brisbane|dublin|lisbon|lisboa|porto|madrid|barcelona|berlin|munich|paris|amsterdam|zurich)\b|,\s*(fl|tx|ca|ny|wa|il|ga|ma|co|az|nv|nc|nj|pa|oh|va|on|bc|qc|nsw|vic)\b/i;
const PT_INTL_REGEX = /\b(portugal|lisbon|lisboa|porto|braga|coimbra|faro|aveiro|setubal|leiria|funchal)\b/i;

export function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function detectMarketAndLanguage(location = '', explicitMarket = 'auto') {
  const loc = normalizeText(location);
  const mode = String(explicitMarket || 'auto').toLowerCase().trim();
  if (mode === 'br') return { market: 'br', lang: 'pt' };
  if (mode === 'intl') {
    return { market: 'intl', lang: PT_INTL_REGEX.test(loc) ? 'pt' : 'en' };
  }
  if (INTL_LOCATION_REGEX.test(loc) && !/\b(brasil|brazil)\b/i.test(loc)) {
    return { market: 'intl', lang: PT_INTL_REGEX.test(loc) ? 'pt' : 'en' };
  }
  return { market: 'br', lang: 'pt' };
}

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

export function isPotentialClient(audit) {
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
  if (!audit.hasWebsite) return { qualified: true, reason: 'Sem site próprio (alto potencial).' };
  if (!audit.reachable) return { qualified: true, reason: 'Site atual fora do ar ou estacionado.' };
  if ((audit.issueCount ?? 0) >= 1) return { qualified: true, reason: `${audit.issueCount} gargalo(s) técnico(s) detectado(s).` };
  return { qualified: false, reason: 'Já possui site moderno, rápido, HTTPS, mobile e com conversão ativa.' };
}

function buildNominatimTerms(query) {
  const q = normalizeText(query);
  if (/oficina|mecanic|auto\b|autocenter|funilaria|pneu|nautic|estetica automotiva|autopeca|borracharia|auto repair|car repair|body shop|detailing/.test(q)) {
    return ['car repair', 'car parts', query];
  }
  if (/engenharia|industri|construtor|obra|arquitet|metalurg|eletric|hidraulic|serralher|roofing|plumb|hvac|contractor|landscap|construction/.test(q)) {
    return ['plumber', 'electrician', 'architect', 'company', query];
  }
  if (/loja|comercio|moda|roupa|calcad|moveis|eletronic|otica|joalher|presente|boutique|varejo|furniture|jewelry|clothes/.test(q)) {
    return ['clothes', 'furniture', 'jewelry', query];
  }
  if (/clinic|dentist|odont|medic|saude|estetic|salao|barbear|veterinar|pet|psicolog|fisioterap|med spa|chiropract|beauty|hair/.test(q)) {
    return ['dentist', 'clinic', 'beauty', 'hairdresser', query];
  }
  if (/advoc|advogad|contabil|imobiliar|law firm|lawyer|attorney|accountant|real estate/.test(q)) {
    return ['lawyer', 'accountant', 'estate agent', query];
  }
  if (/restaur|padar|cafe|lanch|hamburg|pizz|bar\b|gastron|docer|bakery/.test(q)) {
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
  limit = 10,
  niche = '',
  campaignId = null,
  existingLeads = [],
  market: requestedMarket = 'auto',
  onlyPotentials = true,
  capturedBy = 'hunter'
}) {
  const cleanQuery = String(query || '').trim();
  const cleanLocation = String(location || '').trim();
  if (!cleanQuery || !cleanLocation) {
    const error = new Error('Informe o nicho e a cidade (ex.: "oficina mecânica" em "Itajaí SC" ou "dentist" em "Miami, USA").');
    error.statusCode = 422;
    throw error;
  }

  const { market, lang } = detectMarketAndLanguage(cleanLocation, requestedMarket);
  const isEn = lang === 'en';
  const maxResults = Math.max(1, Math.min(20, Number(limit) || 10));
  const nominatimBase = (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
  const locQuery = market === 'br' && !/brasil|brazil/i.test(cleanLocation)
    ? `${cleanLocation}, Brasil`
    : cleanLocation;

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
    const error = new Error(`Cidade "${cleanLocation}" não encontrada no mapa aberto. Tente cidade + estado/país (ex.: Itajaí SC ou Miami, USA).`);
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
    const addressText = formatNominatimAddress(item.address, cleanLocation);
    const googleMapsUrl = buildGoogleMapsSearchUrl(name, cleanLocation);
    const osmUrl = item.lat && item.lon
      ? `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}#map=18/${item.lat}/${item.lon}`
      : '';

    const audit = await auditWebsite(website || null, { timeoutMs: 4500, lang });
    const finalPhone = phone || audit.detectedPhone || '';
    const finalEmail = extra['contact:email'] || extra.email || audit.detectedEmail || '';

    // 2) Filtro rigoroso "Apenas Potenciais Clientes" — descarta quem já tem site moderno e otimizado
    if (onlyPotentials) {
      const pot = isPotentialClient(audit);
      if (!pot.qualified) {
        rejected.push({ name, reason: pot.reason });
        continue;
      }
    }

    const evidence = [...audit.evidence];
    if (finalPhone) evidence.unshift(isEn ? `Public contact listed: ${finalPhone}.` : `Contato público identificado: ${finalPhone}.`);
    if (finalEmail) evidence.push(isEn ? `Public email found: ${finalEmail}.` : `E-mail público identificado: ${finalEmail}.`);
    if (extra['contact:instagram'] || extra.instagram) {
      evidence.push(isEn ? `Instagram listed: ${extra['contact:instagram'] || extra.instagram}.` : `Instagram listado: ${extra['contact:instagram'] || extra.instagram}.`);
    }

    const reason = !audit.hasWebsite
      ? (isEn
        ? (audit.socialOnlyUrl ? 'Only uses a social link — no standalone website.' : 'Local business listed with no own website.')
        : (audit.socialOnlyUrl ? 'Usa apenas link de rede social, sem site próprio.' : 'Empresa local sem site próprio identificado.'))
      : audit.opportunityLevel === 'alta'
        ? (isEn ? 'Current website has critical technical/mobile gaps.' : 'Site atual apresenta gargalos técnicos/mobile com alto potencial.')
        : (isEn ? 'Website has clear room to improve conversion & lead capture.' : 'Site com espaço claro para melhorar conversão e orçamento.');

    const portfolioMatch = matchPortfolioCase({ name, niche: niche || cleanQuery, reason, evidence });
    const scored = scoreLeadWithSignals({ reason, evidence, audit, source: 'openstreetmap' });
    const message = buildDraftMessage({ name, source: 'openstreetmap', reason, evidence, lang, market });
    const now = new Date().toISOString();

    const lead = {
      id: crypto.randomUUID(),
      externalId: extId,
      campaignId,
      name,
      location: addressText,
      market,
      lang,
      source: 'openstreetmap',
      capturedBy,
      website: audit.socialOnlyUrl ? '' : website,
      url: googleMapsUrl || osmUrl,
      googleMapsUrl,
      phone: finalPhone,
      email: finalEmail,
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
    market,
    lang,
    onlyPotentials: Boolean(onlyPotentials),
    query: `${cleanQuery} · ${cleanLocation}`,
    found: rawPlaces.length,
    createdCount: created.length,
    skippedCount: skipped.length,
    rejectedNonPotentialCount: rejected.length,
    created,
    skipped,
    rejected
  };
}

export async function captureFromGooglePlaces({
  query,
  location = '',
  limit = 10,
  niche = '',
  campaignId = null,
  existingLeads = [],
  market: requestedMarket = 'auto',
  onlyPotentials = true
}) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    const error = new Error('GOOGLE_MAPS_API_KEY não configurada no .env. Use a captação 100% gratuita (OpenStreetMap + link Google Maps) ou adicione sua chave Google.');
    error.statusCode = 400;
    throw error;
  }

  const textQuery = [query, location].filter(Boolean).join(' ').trim();
  if (!textQuery) {
    const error = new Error('Informe o termo de busca (query) ou nicho e localidade.');
    error.statusCode = 422;
    throw error;
  }

  const { market, lang } = detectMarketAndLanguage(location || query, requestedMarket);
  const isEn = lang === 'en';
  const maxResultCount = Math.max(1, Math.min(20, Number(limit) || 10));
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.websiteUri,places.nationalPhoneNumber,places.rating,places.userRatingCount,places.googleMapsUri'
    },
    body: JSON.stringify({
      textQuery,
      languageCode: isEn ? 'en' : 'pt-BR',
      maxResultCount
    })
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Falha ao consultar Google Places API.');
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
    const name = place.displayName?.text?.trim();
    if (!name) continue;
    if (existingKeys.has(`id:${place.id}`) || existingKeys.has(`name:${name.toLowerCase()}`)) {
      skipped.push({ name, reason: 'Já cadastrado no Radar.' });
      continue;
    }

    const brandCheck = isNonProspectBrand(name, place.websiteUri || '');
    if (brandCheck.blocked) {
      rejected.push({ name, reason: brandCheck.reason });
      continue;
    }

    const audit = await auditWebsite(place.websiteUri || null, { lang });
    if (onlyPotentials) {
      const pot = isPotentialClient(audit);
      if (!pot.qualified) {
        rejected.push({ name, reason: pot.reason });
        continue;
      }
    }

    const evidence = [...audit.evidence];
    if (place.rating && place.userRatingCount) {
      evidence.unshift(
        isEn
          ? `Google profile with ${place.userRatingCount} reviews (${place.rating}★).`
          : `Perfil no Google com ${place.userRatingCount} avaliações e nota ${place.rating}.`
      );
    }

    const reason = !audit.hasWebsite
      ? (isEn ? 'Active Google business without its own website.' : 'Negócio ativo no Google sem site próprio.')
      : audit.opportunityLevel === 'alta'
        ? (isEn ? 'Current site has technical/mobile issues.' : 'Site atual apresenta gargalos técnicos/mobile com alto potencial.')
        : (isEn ? 'Opportunity to boost conversion and lead capture.' : 'Oportunidade de melhorar conversão e funil de orçamento.');

    const portfolioMatch = matchPortfolioCase({ name, niche: niche || query, reason, evidence });
    const scored = scoreLeadWithSignals({ reason, evidence, audit, source: 'google_places' });
    const message = buildDraftMessage({ name, source: 'google_places', reason, evidence, lang, market });
    const now = new Date().toISOString();
    const googleMapsUrl = place.googleMapsUri || buildGoogleMapsSearchUrl(name, location);

    const lead = {
      id: crypto.randomUUID(),
      externalId: place.id,
      campaignId,
      name,
      location: place.formattedAddress || location || 'Não informada',
      market,
      lang,
      source: 'google_places',
      website: audit.socialOnlyUrl ? '' : (place.websiteUri || ''),
      url: googleMapsUrl,
      googleMapsUrl,
      phone: place.nationalPhoneNumber || '',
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
    existingKeys.add(`id:${place.id}`);
    existingKeys.add(`name:${name.toLowerCase()}`);
  }

  return {
    provider: 'google_places',
    market,
    lang,
    onlyPotentials: Boolean(onlyPotentials),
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
