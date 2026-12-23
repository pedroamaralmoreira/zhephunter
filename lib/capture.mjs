// Captação autorizada de empresas:
// 1) OpenStreetMap (Nominatim viewbox + fallback Overpass) — 100% GRATUITO, sem chave de API e sem cartão.
// 2) Google Places API oficial — opcional quando GOOGLE_MAPS_API_KEY estiver configurada.
// Ambas aplicam o filtro técnico determinístico pré-IA antes de qualificar cada empresa.

import { auditWebsite } from './site-audit.mjs';
import { matchPortfolioCase, buildDraftMessage, scoreLeadWithSignals } from './portfolio.mjs';

const OSM_HEADERS = {
  'User-Agent': 'ZHEP-Studio/0.6.0 (https://github.com/pedroamaralmoreira/zhephunter)',
  Accept: 'application/json'
};

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function buildNominatimTerms(query) {
  const q = normalizeText(query);
  if (/oficina|mecanic|auto\b|autocenter|funilaria|pneu|nautic|estetica automotiva|autopeca|borracharia/.test(q)) {
    return ['car repair', 'car parts', query];
  }
  if (/engenharia|industri|construtor|obra|arquitet|metalurg|eletric|hidraulic|serralher/.test(q)) {
    return ['company', 'architect', query];
  }
  if (/loja|comercio|moda|roupa|calcad|moveis|eletronic|otica|joalher|presente|boutique|varejo/.test(q)) {
    return ['clothes', 'furniture', 'electronics', query];
  }
  if (/clinic|dentist|odont|medic|saude|estetic|salao|barbear|veterinar|pet|psicolog|fisioterap/.test(q)) {
    return ['clinic', 'dentist', 'beauty', query];
  }
  if (/restaur|padar|cafe|lanch|hamburg|pizz|bar\b|gastron|docer/.test(q)) {
    return ['restaurant', 'bakery', 'cafe', query];
  }
  if (/evento|escol|faculd|univers|academ|curso|hotel|pousad/.test(q)) {
    return ['fitness centre', 'hotel', 'school', query];
  }
  return [query];
}

function formatNominatimAddress(addr = {}, fallbackLocation = '') {
  const street = addr.road || addr.pedestrian || '';
  const num = addr.house_number ? `, ${addr.house_number}` : '';
  const suburb = addr.suburb || addr.neighbourhood || addr.quarter || '';
  const city = addr.city || addr.town || addr.municipality || '';
  const parts = [street ? `${street}${num}` : '', suburb, city].filter(Boolean);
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

export async function captureFromOpenStreetMap({ query, location = '', limit = 10, niche = '', campaignId = null, existingLeads = [] }) {
  const cleanQuery = String(query || '').trim();
  const cleanLocation = String(location || '').trim();
  if (!cleanQuery || !cleanLocation) {
    const error = new Error('Informe o nicho e a cidade (ex.: "oficina mecânica" em "Itajaí SC").');
    error.statusCode = 422;
    throw error;
  }

  const maxResults = Math.max(1, Math.min(20, Number(limit) || 10));
  const nominatimBase = (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
  const locQuery = /brasil|brazil/i.test(cleanLocation) ? cleanLocation : `${cleanLocation}, Brasil`;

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
    const error = new Error(`Cidade "${cleanLocation}" não encontrada no mapa aberto. Tente informar cidade + UF (ex.: Itajaí SC).`);
    error.statusCode = 404;
    throw error;
  }

  const [south, north, west, east] = cityPlace.boundingbox;
  // viewbox no Nominatim: left(west), top(north), right(east), bottom(south)
  const viewbox = `${west},${north},${east},${south}`;
  const terms = [...new Set(buildNominatimTerms(cleanQuery))];

  const rawPlaces = [];
  const seenPlaceIds = new Set();

  for (const term of terms) {
    if (rawPlaces.length >= maxResults * 2) break;
    try {
      const url = `${nominatimBase}/search?q=${encodeURIComponent(term)}&viewbox=${encodeURIComponent(viewbox)}&bounded=1&format=jsonv2&addressdetails=1&extratags=1&limit=${Math.min(25, maxResults * 2)}`;
      const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) continue;
      const list = await res.json();
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const key = `${item.osm_type || 'node'}:${item.osm_id || item.place_id}`;
        if (seenPlaceIds.has(key)) continue;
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

  for (const item of rawPlaces) {
    if (created.length >= maxResults) break;
    const name = String(item.name || '').trim();
    if (!name || name.length < 2) continue;

    const extId = `osm:${item.osm_type || 'node'}:${item.osm_id || item.place_id}`;
    if (existingKeys.has(`id:${extId}`) || existingKeys.has(`name:${name.toLowerCase()}`)) {
      skipped.push({ name, reason: 'Já cadastrado no Radar.' });
      continue;
    }

    const extra = item.extratags || {};
    const website = normalizeWebsite(extra.website || extra['contact:website'] || extra.url);
    const phone = normalizePhone(extra);
    const mapUrl = item.lat && item.lon
      ? `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}#map=18/${item.lat}/${item.lon}`
      : '';

    const audit = await auditWebsite(website || null, { timeoutMs: 4500 });
    const evidence = [...audit.evidence];
    if (phone) evidence.unshift(`Contato público identificado: ${phone}.`);
    if (extra['contact:instagram'] || extra.instagram) {
      evidence.push(`Instagram listado: ${extra['contact:instagram'] || extra.instagram}.`);
    }

    const reason = !audit.hasWebsite
      ? 'Empresa local listada no mapa sem site próprio identificado.'
      : audit.opportunityLevel === 'alta'
        ? 'Site atual apresenta gargalos técnicos/mobile com alto potencial de melhoria.'
        : 'Oportunidade de melhorar conversão e funil de orçamento.';

    const portfolioMatch = matchPortfolioCase({ name, niche: niche || cleanQuery, reason, evidence });
    const scored = scoreLeadWithSignals({ reason, evidence, audit, source: 'openstreetmap' });
    const message = buildDraftMessage({ name, source: 'openstreetmap', reason, evidence, portfolioMatch });
    const now = new Date().toISOString();

    const lead = {
      id: crypto.randomUUID(),
      externalId: extId,
      campaignId,
      name,
      location: formatNominatimAddress(item.address, cleanLocation),
      source: 'openstreetmap',
      website,
      url: mapUrl,
      phone,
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
    query: `${cleanQuery} · ${cleanLocation}`,
    found: rawPlaces.length,
    createdCount: created.length,
    skippedCount: skipped.length,
    created,
    skipped
  };
}

export async function captureFromGooglePlaces({ query, location = '', limit = 10, niche = '', campaignId = null, existingLeads = [] }) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    const error = new Error('GOOGLE_MAPS_API_KEY não configurada no .env. Use a captação gratuita (OpenStreetMap) ou adicione sua chave Google.');
    error.statusCode = 400;
    throw error;
  }

  const textQuery = [query, location].filter(Boolean).join(' ').trim();
  if (!textQuery) {
    const error = new Error('Informe o termo de busca (query) ou nicho e localidade.');
    error.statusCode = 422;
    throw error;
  }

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
      languageCode: 'pt-BR',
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

  for (const place of places) {
    const name = place.displayName?.text?.trim();
    if (!name) continue;
    if (existingKeys.has(`id:${place.id}`) || existingKeys.has(`name:${name.toLowerCase()}`)) {
      skipped.push({ name, reason: 'Já cadastrado no Radar.' });
      continue;
    }

    const audit = await auditWebsite(place.websiteUri || null);
    const evidence = [...audit.evidence];
    if (place.rating && place.userRatingCount) {
      evidence.unshift(`Perfil no Google com ${place.userRatingCount} avaliações e nota ${place.rating}.`);
    }

    const reason = !audit.hasWebsite
      ? 'Negócio ativo no Google sem site próprio.'
      : audit.opportunityLevel === 'alta'
        ? 'Site atual apresenta gargalos técnicos/mobile com alto potencial de melhoria.'
        : 'Oportunidade de melhorar conversão e funil de orçamento.';

    const portfolioMatch = matchPortfolioCase({ name, niche: niche || query, reason, evidence });
    const scored = scoreLeadWithSignals({ reason, evidence, audit, source: 'google_places' });
    const message = buildDraftMessage({ name, source: 'google_places', reason, evidence, portfolioMatch });
    const now = new Date().toISOString();

    const lead = {
      id: crypto.randomUUID(),
      externalId: place.id,
      campaignId,
      name,
      location: place.formattedAddress || location || 'Não informada',
      source: 'google_places',
      website: place.websiteUri || '',
      url: place.googleMapsUri || '',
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
    query: textQuery,
    found: places.length,
    createdCount: created.length,
    skippedCount: skipped.length,
    created,
    skipped
  };
}
