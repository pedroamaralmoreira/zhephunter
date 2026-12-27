// Catálogo oficial de países suportados pela ZHEP DEV (captação localizada + abordagem nativa por país).

export const COUNTRIES = [
  {
    code: 'BR',
    flag: '🇧🇷',
    name: 'Brasil',
    shortName: 'Brasil',
    inPhrase: 'no Brasil',
    queryCountry: 'Brasil',
    market: 'br',
    lang: 'pt',
    locale: 'pt-BR',
    langLabel: 'Português (BR)',
    shortLang: 'PT-BR',
    gl: 'br',
    hl: 'pt-br',
    googleLang: 'pt-BR',
    dialCode: '55',
    phoneExample: '47 99999-9999',
    channelHint: 'WhatsApp e orçamentos',
    cities: ['Itajaí SC', 'Balneário Camboriú SC', 'Florianópolis SC', 'Joinville SC', 'Curitiba PR', 'São Paulo SP'],
    niches: [
      ['oficina mecânica', 'Oficinas'],
      ['clínica e dentista', 'Clínicas / Dentistas'],
      ['marcenaria e marmoraria', 'Marcenaria / Obras'],
      ['ar condicionado e energia solar', 'Ar / Solar'],
      ['estética e salão', 'Estética'],
      ['loja e comércio', 'Lojas']
    ],
    aliases: /\b(brasil|brazil|itajai|balneario camboriu|florianopolis|joinville|curitiba|sao paulo|rio de janeiro|salvador|belo horizonte|porto alegre|fortaleza|recife|brasilia|campinas|blumenau|chapeco)\b|\b(sc|pr|rs|sp|rj|mg|ba|pe|ce|df|go|es|pb|rn|al|se|ma|pi|pa|am|mt|ms|ro|to|ac|ap|rr)\b/i
  },
  {
    code: 'US',
    flag: '🇺🇸',
    name: 'Estados Unidos',
    shortName: 'EUA',
    inPhrase: 'nos Estados Unidos',
    queryCountry: 'USA',
    market: 'intl',
    lang: 'en',
    locale: 'en-US',
    langLabel: 'Inglês (US)',
    shortLang: 'EN-US',
    gl: 'us',
    hl: 'en',
    googleLang: 'en',
    dialCode: '1',
    phoneExample: '+1 305 555-0199',
    channelHint: 'Quote requests & calls',
    cities: ['Miami, FL', 'Austin, TX', 'Orlando, FL', 'Dallas, TX', 'Tampa, FL', 'New York, NY'],
    niches: [
      ['auto repair', 'Auto Repair'],
      ['dentist', 'Dentists'],
      ['plumber', 'Plumbing'],
      ['hvac', 'HVAC / AC'],
      ['roofing contractor', 'Roofing'],
      ['med spa', 'Med Spa / Clinics']
    ],
    aliases: /\b(usa|u\.s\.a\.|united states|estados unidos|miami|austin|orlando|tampa|dallas|houston|new york|nyc|los angeles|chicago|seattle|boston|atlanta|san diego|san francisco|denver|phoenix|las vegas|charlotte|nashville|fort lauderdale|boca raton)\b|,\s*(fl|tx|ca|ny|wa|il|ga|ma|co|az|nv|nc|nj|pa|oh|va|tn|or|ut|mn|mi|md)\b/i
  },
  {
    code: 'PT',
    flag: '🇵🇹',
    name: 'Portugal',
    shortName: 'Portugal',
    inPhrase: 'em Portugal',
    queryCountry: 'Portugal',
    market: 'intl',
    lang: 'pt',
    locale: 'pt-PT',
    langLabel: 'Português (PT)',
    shortLang: 'PT-PT',
    gl: 'pt',
    hl: 'pt-pt',
    googleLang: 'pt-PT',
    dialCode: '351',
    phoneExample: '+351 912 345 678',
    channelHint: 'Orçamentos e WhatsApp (PT-PT)',
    cities: ['Lisboa', 'Porto', 'Braga', 'Coimbra', 'Faro', 'Setúbal'],
    niches: [
      ['oficina automóvel', 'Oficinas'],
      ['clínica dentária', 'Clínicas Dentárias'],
      ['remodelações e obras', 'Remodelações'],
      ['canalizador e eletricista', 'Técnicos'],
      ['clínica estética', 'Estética'],
      ['restaurante', 'Restaurantes']
    ],
    aliases: /\b(portugal|lisboa|lisbon|braga|coimbra|faro|aveiro|setubal|leiria|funchal|cascais|sintra|almada|guimaraes|viseu|portimao)\b|\bporto\b(?!\s+(alegre|seguro|velho|belo|ferreira|feliz|real|nacional|rico|franco))/i
  },
  {
    code: 'GB',
    flag: '🇬🇧',
    name: 'Reino Unido',
    shortName: 'UK',
    inPhrase: 'no Reino Unido',
    queryCountry: 'UK',
    market: 'intl',
    lang: 'en',
    locale: 'en-GB',
    langLabel: 'Inglês (UK)',
    shortLang: 'EN-UK',
    gl: 'uk',
    hl: 'en',
    googleLang: 'en-GB',
    dialCode: '44',
    phoneExample: '+44 7700 900123',
    channelHint: 'Enquiries & bookings (UK)',
    cities: ['London', 'Manchester', 'Birmingham', 'Bristol', 'Leeds', 'Edinburgh'],
    niches: [
      ['car garage', 'Car Garages'],
      ['dental clinic', 'Dentists'],
      ['plumber', 'Plumbers'],
      ['roofing', 'Roofing'],
      ['builder', 'Builders'],
      ['beauty clinic', 'Clinics']
    ],
    aliases: /\b(uk|u\.k\.|united kingdom|reino unido|england|scotland|wales|london|manchester|birmingham|bristol|leeds|edinburgh|glasgow|liverpool|sheffield|brighton)\b/i
  },
  {
    code: 'CA',
    flag: '🇨🇦',
    name: 'Canadá',
    shortName: 'Canadá',
    inPhrase: 'no Canadá',
    queryCountry: 'Canada',
    market: 'intl',
    lang: 'en',
    locale: 'en-CA',
    langLabel: 'Inglês (CA)',
    shortLang: 'EN-CA',
    gl: 'ca',
    hl: 'en',
    googleLang: 'en',
    dialCode: '1',
    phoneExample: '+1 416 555-0199',
    channelHint: 'Quotes & bookings (CA)',
    cities: ['Toronto, ON', 'Vancouver, BC', 'Calgary, AB', 'Ottawa, ON', 'Montreal, QC'],
    niches: [
      ['auto repair', 'Auto Repair'],
      ['dentist', 'Dentists'],
      ['hvac', 'HVAC / Heating'],
      ['roofing', 'Roofing'],
      ['landscaping', 'Landscaping'],
      ['chiropractor', 'Clinics']
    ],
    aliases: /\b(canada|toronto|vancouver|calgary|ottawa|montreal|edmonton|winnipeg|mississauga)\b|,\s*(on|bc|ab|qc|mb|ns)\b/i
  },
  {
    code: 'ES',
    flag: '🇪🇸',
    name: 'Espanha',
    shortName: 'Espanha',
    inPhrase: 'na Espanha',
    queryCountry: 'Spain',
    market: 'intl',
    lang: 'es',
    locale: 'es-ES',
    langLabel: 'Espanhol (ES)',
    shortLang: 'ES',
    gl: 'es',
    hl: 'es',
    googleLang: 'es',
    dialCode: '34',
    phoneExample: '+34 612 345 678',
    channelHint: 'Presupuestos y WhatsApp (ES)',
    cities: ['Madrid', 'Barcelona', 'Valencia', 'Málaga', 'Sevilla', 'Bilbao'],
    niches: [
      ['taller mecánico', 'Talleres'],
      ['clínica dental', 'Clínicas Dentales'],
      ['reformas integrales', 'Reformas'],
      ['fontanero', 'Fontanería / Clima'],
      ['clínica estética', 'Estética'],
      ['abogado', 'Despachos']
    ],
    aliases: /\b(spain|espanha|espana|madrid|barcelona|valencia|malaga|sevilla|bilbao|zaragoza|alicante|murcia|palma)\b/i
  },
  {
    code: 'AU',
    flag: '🇦🇺',
    name: 'Austrália',
    shortName: 'Austrália',
    inPhrase: 'na Austrália',
    queryCountry: 'Australia',
    market: 'intl',
    lang: 'en',
    locale: 'en-AU',
    langLabel: 'Inglês (AU)',
    shortLang: 'EN-AU',
    gl: 'au',
    hl: 'en',
    googleLang: 'en-AU',
    dialCode: '61',
    phoneExample: '+61 412 345 678',
    channelHint: 'Enquiries & quotes (AU)',
    cities: ['Sydney, NSW', 'Melbourne, VIC', 'Brisbane, QLD', 'Perth, WA', 'Gold Coast, QLD'],
    niches: [
      ['mechanic', 'Mechanics'],
      ['dentist', 'Dentists'],
      ['plumber', 'Plumbers'],
      ['roofing', 'Roofing'],
      ['electrician', 'Electricians'],
      ['physio clinic', 'Clinics']
    ],
    aliases: /\b(australia|sydney|melbourne|brisbane|perth|adelaide|gold coast|canberra)\b|,\s*(nsw|vic|qld|wa|sa)\b/i
  },
  {
    code: 'IE',
    flag: '🇮🇪',
    name: 'Irlanda',
    shortName: 'Irlanda',
    inPhrase: 'na Irlanda',
    queryCountry: 'Ireland',
    market: 'intl',
    lang: 'en',
    locale: 'en-IE',
    langLabel: 'Inglês (IE)',
    shortLang: 'EN-IE',
    gl: 'ie',
    hl: 'en',
    googleLang: 'en',
    dialCode: '353',
    phoneExample: '+353 85 123 4567',
    channelHint: 'Enquiries & bookings (IE)',
    cities: ['Dublin', 'Cork', 'Galway', 'Limerick'],
    niches: [
      ['car mechanic', 'Mechanics'],
      ['dentist', 'Dentists'],
      ['plumber', 'Plumbers'],
      ['builder', 'Builders'],
      ['beauty clinic', 'Clinics']
    ],
    aliases: /\b(ireland|irlanda|dublin|cork|galway|limerick|waterford)\b/i
  },
  {
    code: 'FR',
    flag: '🇫🇷',
    name: 'França',
    shortName: 'França',
    inPhrase: 'na França',
    queryCountry: 'France',
    market: 'intl',
    lang: 'fr',
    locale: 'fr-FR',
    langLabel: 'Francês (FR)',
    shortLang: 'FR',
    gl: 'fr',
    hl: 'fr',
    googleLang: 'fr',
    dialCode: '33',
    phoneExample: '+33 6 12 34 56 78',
    channelHint: 'Demandes de devis (FR)',
    cities: ['Paris', 'Lyon', 'Marseille', 'Bordeaux', 'Toulouse', 'Nice'],
    niches: [
      ['garage automobile', 'Garages'],
      ['dentiste', 'Dentistes'],
      ['plombier', 'Plomberie'],
      ['couvreur', 'Toiture / Travaux'],
      ['institut de beauté', 'Beauté']
    ],
    aliases: /\b(france|franca|paris|lyon|marseille|bordeaux|toulouse|nice|nantes|lille|strasbourg)\b/i
  },
  {
    code: 'DE',
    flag: '🇩🇪',
    name: 'Alemanha',
    shortName: 'Alemanha',
    inPhrase: 'na Alemanha',
    queryCountry: 'Germany',
    market: 'intl',
    lang: 'de',
    locale: 'de-DE',
    langLabel: 'Alemão (DE)',
    shortLang: 'DE',
    gl: 'de',
    hl: 'de',
    googleLang: 'de',
    dialCode: '49',
    phoneExample: '+49 170 1234567',
    channelHint: 'Anfragen & Termine (DE)',
    cities: ['Berlin', 'München', 'Hamburg', 'Frankfurt', 'Köln'],
    niches: [
      ['KFZ Werkstatt', 'Werkstätten'],
      ['Zahnarzt', 'Zahnärzte'],
      ['Sanitär Heizung', 'Handwerk'],
      ['Dachdecker', 'Bau / Dach'],
      ['Kosmetikstudio', 'Studios']
    ],
    aliases: /\b(germany|alemanha|deutschland|berlin|munich|munchen|hamburg|frankfurt|koln|cologne|stuttgart|dusseldorf|zurich|switzerland|suica|vienna|austria)\b/i
  },
  {
    code: 'IT',
    flag: '🇮🇹',
    name: 'Itália',
    shortName: 'Itália',
    inPhrase: 'na Itália',
    queryCountry: 'Italy',
    market: 'intl',
    lang: 'it',
    locale: 'it-IT',
    langLabel: 'Italiano (IT)',
    shortLang: 'IT',
    gl: 'it',
    hl: 'it',
    googleLang: 'it',
    dialCode: '39',
    phoneExample: '+39 347 123 4567',
    channelHint: 'Preventivi e WhatsApp (IT)',
    cities: ['Milano', 'Roma', 'Torino', 'Bologna', 'Firenze'],
    niches: [
      ['autofficina', 'Officine'],
      ['dentista', 'Dentisti'],
      ['idraulico', 'Impianti'],
      ['ristrutturazioni', 'Edilizia'],
      ['centro estetico', 'Estetica']
    ],
    aliases: /\b(italy|italia|milano|milan|roma|rome|torino|turin|bologna|firenze|florence|napoli|naples|verona)\b/i
  },
  {
    code: 'MX',
    flag: '🇲🇽',
    name: 'México',
    shortName: 'México',
    inPhrase: 'no México',
    queryCountry: 'Mexico',
    market: 'intl',
    lang: 'es',
    locale: 'es-MX',
    langLabel: 'Espanhol (MX)',
    shortLang: 'ES-MX',
    gl: 'mx',
    hl: 'es',
    googleLang: 'es-419',
    dialCode: '52',
    phoneExample: '+52 55 1234 5678',
    channelHint: 'Cotizaciones por WhatsApp (MX)',
    cities: ['Ciudad de México', 'Monterrey', 'Guadalajara', 'Cancún', 'Querétaro'],
    niches: [
      ['taller mecánico', 'Talleres'],
      ['clínica dental', 'Dentistas'],
      ['arquitectura y construcción', 'Construcción'],
      ['aire acondicionado', 'Clima'],
      ['clínica estética', 'Estética']
    ],
    aliases: /\b(mexico|cdmx|ciudad de mexico|monterrey|guadalajara|cancun|queretaro|puebla|merida|tijuana|argentina|buenos aires|colombia|bogota|medellin|chile|santiago)\b/i
  },
  {
    code: 'AE',
    flag: '🇦🇪',
    name: 'Emirados Árabes (Dubai)',
    shortName: 'Dubai / UAE',
    inPhrase: 'nos Emirados Árabes',
    queryCountry: 'UAE',
    market: 'intl',
    lang: 'en',
    locale: 'en-AE',
    langLabel: 'Inglês (Dubai · WhatsApp)',
    shortLang: 'EN-UAE',
    gl: 'ae',
    hl: 'en',
    googleLang: 'en',
    dialCode: '971',
    phoneExample: '+971 50 123 4567',
    channelHint: 'WhatsApp & enquiries (Dubai)',
    cities: ['Dubai', 'Abu Dhabi', 'Sharjah'],
    niches: [
      ['auto repair', 'Auto Repair'],
      ['dental clinic', 'Dental Clinics'],
      ['interior design', 'Interior / Fit-out'],
      ['ac maintenance', 'AC / Maintenance'],
      ['aesthetic clinic', 'Aesthetics']
    ],
    aliases: /\b(uae|united arab emirates|emirados arabes|dubai|abu dhabi|sharjah)\b/i
  }
];

export const COUNTRIES_BY_CODE = new Map(COUNTRIES.map(c => [c.code, c]));

function normalizeForMatch(value = '') {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getCountryByCode(code) {
  if (!code) return null;
  const upper = String(code).trim().toUpperCase();
  if (upper === 'UK') return COUNTRIES_BY_CODE.get('GB');
  return COUNTRIES_BY_CODE.get(upper) || null;
}

const EXPLICIT_BRAZIL_REGEX = /\b(brasil|brazil|porto alegre|porto seguro|porto velho|porto belo|itajai|balneario camboriu|florianopolis|joinville|curitiba|sao paulo|rio de janeiro|belo horizonte|salvador|fortaleza|recife|brasilia|blumenau|campinas|uberlandia|goiania|manaus|belem|vitoria|santos|sorocaba|ribeirao preto|londrina|maringa|caxias do sul)\b|\b\d{5}-\d{3}\b|\s-\s(sc|pr|rs|sp|rj|mg|ba|pe|ce|df|go|es|pb|rn|al|se|ma|pi|pa|am|mt|ms|ro|to|ac|ap|rr)(?:\s*,|\s+\d{5}|\s*$)|(?:,\s*|\s)(sp|rj|mg|rs|pr|ba|pe|ce|df|go|pb|rn|se|pi|am|ro|to|ac|ap|rr)(?:\s*,|\s+\d{5}|\s*$)/i;

const EXPLICIT_COUNTRY_ADDRESS_PATTERNS = [
  ['BR', /\b(brasil|brazil)\b|\b\d{5}-\d{3}\b/i],
  ['PT', /\bportugal\b|\b\d{4}-\d{3}\s+[a-z\u00C0-\u017F]/i],
  ['US', /\b(usa|u\.s\.a\.|united states|estados unidos)\b/i],
  ['GB', /\b(united kingdom|england|scotland|wales|\buk\b)\b/i],
  ['CA', /\bcanada\b/i],
  ['ES', /\b(spain|espana|espanha)\b/i],
  ['AU', /\baustralia\b/i],
  ['IE', /\b(ireland|irlanda)\b/i],
  ['FR', /\b(france|franca)\b/i],
  ['DE', /\b(germany|deutschland|alemanha)\b/i],
  ['IT', /\b(italy|italia)\b/i],
  ['MX', /\bmexico\b/i],
  ['AE', /\b(united arab emirates|\buae\b|dubai|abu dhabi)\b/i]
];

export function detectExplicitAddressCountry(address = '') {
  const norm = normalizeForMatch(address);
  if (!norm) return null;
  for (const [code, re] of EXPLICIT_COUNTRY_ADDRESS_PATTERNS) {
    if (re.test(norm)) return code;
  }
  if (EXPLICIT_BRAZIL_REGEX.test(norm)) return 'BR';
  return null;
}

export function resolveCountryProfile({ country = '', location = '', market = 'auto' } = {}) {
  const explicit = getCountryByCode(country);
  if (explicit) return explicit;

  const loc = normalizeForMatch(location);
  const mode = String(market || 'auto').toLowerCase().trim();

  if (mode === 'br') return COUNTRIES_BY_CODE.get('BR');

  const isExplicitBrazil = EXPLICIT_BRAZIL_REGEX.test(loc);
  if (isExplicitBrazil) return COUNTRIES_BY_CODE.get('BR');

  // Verifica países internacionais antes de cair no padrão BR/US
  if (loc) {
    const intlOrder = ['PT', 'ES', 'FR', 'DE', 'IT', 'GB', 'IE', 'CA', 'AU', 'MX', 'AE', 'US'];
    for (const code of intlOrder) {
      const item = COUNTRIES_BY_CODE.get(code);
      if (item && item.aliases.test(loc)) return item;
    }
  }

  if (mode === 'intl') return COUNTRIES_BY_CODE.get('US');
  return COUNTRIES_BY_CODE.get('BR');
}

const COUNTRY_NAME_PRESENT_REGEX = {
  BR: /\b(brasil|brazil)\b/i,
  US: /\b(usa|u\.s\.a\.|united states|estados unidos)\b/i,
  PT: /\bportugal\b/i,
  GB: /\b(uk|u\.k\.|united kingdom|england|scotland|wales|reino unido)\b/i,
  CA: /\bcanada\b/i,
  ES: /\b(spain|espanha|espana)\b/i,
  AU: /\baustralia\b/i,
  IE: /\b(ireland|irlanda)\b/i,
  FR: /\b(france|franca)\b/i,
  DE: /\b(germany|alemanha|deutschland)\b/i,
  IT: /\b(italy|italia)\b/i,
  MX: /\bmexico\b/i,
  AE: /\b(uae|united arab emirates|emirados)\b/i
};

export function formatSearchLocation(location = '', countryProfile = null) {
  const clean = String(location || '').trim();
  const profile = countryProfile || COUNTRIES_BY_CODE.get('BR');
  if (!clean) return `${profile.cities[0]}, ${profile.queryCountry}`;
  const norm = normalizeForMatch(clean);
  const presentRe = COUNTRY_NAME_PRESENT_REGEX[profile.code];
  if (presentRe && presentRe.test(norm)) return clean;
  return `${clean}, ${profile.queryCountry}`;
}

export function getPublicCountryCatalog() {
  return COUNTRIES.map(({ aliases, ...rest }) => rest);
}
