// Captação autorizada via Google Places API (sem scraping).
// Aplica o filtro técnico determinístico em cada empresa encontrada antes de qualquer uso de IA.

import { auditWebsite } from './site-audit.mjs';
import { matchPortfolioCase, buildDraftMessage, scoreLeadWithSignals } from './portfolio.mjs';

export async function captureFromGooglePlaces({ query, location = '', limit = 10, niche = '', campaignId = null, existingLeads = [] }) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    const error = new Error('GOOGLE_MAPS_API_KEY não configurada no .env. Configure a chave oficial do Google Places para captar empresas.');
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
    query: textQuery,
    found: places.length,
    createdCount: created.length,
    skippedCount: skipped.length,
    created,
    skipped
  };
}
