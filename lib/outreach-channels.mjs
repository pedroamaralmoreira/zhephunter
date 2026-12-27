// Classificação real de telefones (Fixo vs Celular/WhatsApp por país),
// geração de abordagens nativas por canal (E-mail, Instagram/FB DM, WhatsApp, LinkedIn)
// e descoberta gratuita de E-mail + Redes Sociais via Serper Google Search (sem scraping abusivo).

import { resolveCountryProfile } from './countries.mjs';
import { getPortfolioUrl, buildDraftMessage } from './portfolio.mjs';

// Adoção comercial de WhatsApp para prospecção B2B por país
export const WHATSAPP_ADOPTION_BY_COUNTRY = {
  BR: 'high',
  PT: 'high',
  ES: 'high',
  MX: 'high',
  IT: 'high',
  AE: 'high',
  GB: 'medium',
  IE: 'medium',
  DE: 'medium',
  FR: 'medium',
  AU: 'medium',
  US: 'low',
  CA: 'low'
};

export function getWhatsAppAdoption(countryCode = 'BR') {
  return WHATSAPP_ADOPTION_BY_COUNTRY[String(countryCode || 'BR').toUpperCase()] || 'medium';
}

function stripDialPrefix(digits, dialCode) {
  if (!digits) return '';
  let d = digits;
  if (d.startsWith('00')) d = d.slice(2);
  if (dialCode && d.startsWith(dialCode) && d.length > dialCode.length + 6) {
    return d.slice(dialCode.length);
  }
  return d;
}

/**
 * Classifica um número de telefone de forma honesta por país:
 * - mobile: celular real (WhatsApp provável em países high/medium)
 * - landline: telefone fixo (ex.: +55 75 3622-9879 ou +351 21 242 8080) -> NÃO marcar como WhatsApp!
 * - toll_free: 0800 / 800 / 4004 -> sem WhatsApp
 * - phone: número válido sem distinção por prefixo (ex.: EUA/Canadá +1 ou México +52)
 * - none: sem número válido
 */
export function classifyPhoneNumber(rawPhone = '', countryCode = 'BR') {
  const clean = String(rawPhone || '').trim();
  const digits = clean.replace(/\D/g, '');
  if (digits.length < 8) {
    return {
      kind: 'none',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Sem telefone',
      shortBadge: '',
      hint: 'Use Buscar E-mail e Redes ou Google Maps para encontrar contato.'
    };
  }

  const code = String(countryCode || 'BR').toUpperCase();
  const profile = resolveCountryProfile({ country: code });
  const adoption = getWhatsAppAdoption(profile.code);
  const national = stripDialPrefix(digits, profile.dialCode);

  if (profile.code === 'BR') {
    if (/^(0800|0300|400[34])/.test(national)) {
      return {
        kind: 'toll_free',
        whatsappLikely: false,
        smsLikely: false,
        label: 'Central 0800 / 4004',
        shortBadge: 'Central',
        hint: 'Número de central — prefira E-mail, Instagram DM ou LinkedIn.'
      };
    }
    // Celular BR: DDD (2 dígitos) + 9 + 8 dígitos = 11 dígitos (ou 9 dígitos sem DDD)
    if ((national.length === 11 && /^[1-9]{2}9\d{8}$/.test(national)) || (national.length === 9 && /^9\d{8}$/.test(national))) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular · provável WhatsApp',
        shortBadge: 'Celular/WA',
        hint: 'Número celular brasileiro — ótimo para abordagem no WhatsApp.'
      };
    }
    // Fixo BR: DDD (2 dígitos) + [2-5] + 7 dígitos = 10 dígitos (ou 8 dígitos começando com 2-5)
    if ((national.length === 10 && /^[1-9]{2}[2-5]\d{7}$/.test(national)) || (national.length === 8 && /^[2-5]\d{7}$/.test(national))) {
      return {
        kind: 'landline',
        whatsappLikely: false,
        smsLikely: false,
        label: 'Telefone fixo',
        shortBadge: 'Tel. fixo',
        hint: 'Número fixo (muitos não têm WhatsApp). Busque Instagram DM, E-mail ou Facebook.'
      };
    }
  }

  if (profile.code === 'PT') {
    const n = national.replace(/^0+/, '');
    if (/^9[1236]\d{7}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Telemóvel · provável WhatsApp',
        shortBadge: 'Telemóvel/WA',
        hint: 'Telemóvel português — funciona bem via WhatsApp ou chamada.'
      };
    }
    if (/^(2\d{8}|800|707|808)/.test(n)) {
      return {
        kind: 'landline',
        whatsappLikely: false,
        smsLikely: false,
        label: 'Telefone fixo (PT)',
        shortBadge: 'Tel. fixo',
        hint: 'Número fixo português (começa com 2) — prefira E-mail, Instagram DM ou Facebook.'
      };
    }
  }

  if (profile.code === 'ES') {
    const n = national.replace(/^0+/, '');
    if (/^[67]\d{8}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Móvil · provável WhatsApp',
        shortBadge: 'Celular/WA',
        hint: 'Celular espanhol (6xx/7xx) — ótimo para WhatsApp.'
      };
    }
    if (/^[89]\d{8}$/.test(n)) {
      return {
        kind: 'landline',
        whatsappLikely: false,
        smsLikely: false,
        label: 'Telefone fixo (ES)',
        shortBadge: 'Tel. fixo',
        hint: 'Número fixo espanhol (8xx/9xx) — prefira E-mail, Instagram DM ou Facebook.'
      };
    }
  }

  if (profile.code === 'GB') {
    const n = national.replace(/^0+/, '');
    if (/^7\d{9}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular UK (SMS / WhatsApp)',
        shortBadge: 'Celular UK',
        hint: 'Celular britânico — no Reino Unido, E-mail e Instagram/LinkedIn costumam converter melhor que WhatsApp frio.'
      };
    }
    return {
      kind: 'landline',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Telefone fixo (UK)',
      shortBadge: 'Tel. fixo',
      hint: 'Telefone fixo britânico (01/02/03/08) — aborde por E-mail, Instagram DM ou LinkedIn.'
    };
  }

  if (profile.code === 'IE') {
    const n = national.replace(/^0+/, '');
    if (/^8[35679]\d{7}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular Irlanda (SMS / WA)',
        shortBadge: 'Celular IE',
        hint: 'Celular irlandês — bom para SMS/WhatsApp, além de E-mail e Instagram.'
      };
    }
    return {
      kind: 'landline',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Telefone fixo (IE)',
      shortBadge: 'Tel. fixo',
      hint: 'Fixo irlandês — aborde por E-mail, Instagram DM ou Facebook.'
    };
  }

  if (profile.code === 'FR') {
    const n = national.replace(/^0+/, '');
    if (/^[67]\d{8}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular França (06/07)',
        shortBadge: 'Celular FR',
        hint: 'Celular francês — na França, E-mail e Instagram DM são os canais mais bem aceitos.'
      };
    }
    return {
      kind: 'landline',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Telefone fixo (FR)',
      shortBadge: 'Tel. fixo',
      hint: 'Fixo francês (01–05/09) — aborde por E-mail, Instagram DM ou LinkedIn.'
    };
  }

  if (profile.code === 'DE') {
    const n = national.replace(/^0+/, '');
    if (/^1[567]\d{7,10}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular Alemanha',
        shortBadge: 'Celular DE',
        hint: 'Celular alemão — na Alemanha, E-mail profissional e LinkedIn têm melhor resposta que WhatsApp frio.'
      };
    }
    return {
      kind: 'landline',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Telefone fixo (DE)',
      shortBadge: 'Tel. fixo',
      hint: 'Fixo alemão — aborde por E-mail profissional ou LinkedIn.'
    };
  }

  if (profile.code === 'IT') {
    const n = national;
    if (/^3\d{8,9}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular Itália · provável WhatsApp',
        shortBadge: 'Celular/WA',
        hint: 'Celular italiano (3xx) — WhatsApp e Instagram funcionam muito bem na Itália.'
      };
    }
    return {
      kind: 'landline',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Telefone fixo (IT)',
      shortBadge: 'Tel. fixo',
      hint: 'Fixo italiano (começa com 0) — aborde por E-mail, Instagram DM ou Facebook.'
    };
  }

  if (profile.code === 'AU') {
    const n = national.replace(/^0+/, '');
    if (/^4\d{8}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular Austrália (SMS / WA)',
        shortBadge: 'Celular AU',
        hint: 'Celular australiano — SMS, E-mail e Instagram DM funcionam muito bem.'
      };
    }
    return {
      kind: 'landline',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Telefone fixo (AU)',
      shortBadge: 'Tel. fixo',
      hint: 'Fixo australiano — aborde por E-mail, Instagram DM ou Facebook.'
    };
  }

  if (profile.code === 'AE') {
    const n = national.replace(/^0+/, '');
    if (/^5[024568]\d{7}$/.test(n)) {
      return {
        kind: 'mobile',
        whatsappLikely: true,
        smsLikely: true,
        label: 'Celular Dubai · WhatsApp ativo',
        shortBadge: 'Celular/WA',
        hint: 'Celular dos Emirados (05x) — WhatsApp é o canal #1 em Dubai.'
      };
    }
    return {
      kind: 'landline',
      whatsappLikely: false,
      smsLikely: false,
      label: 'Telefone fixo (UAE)',
      shortBadge: 'Tel. fixo',
      hint: 'Fixo dos Emirados (04/02) — busque E-mail, Instagram DM ou celular 05x.'
    };
  }

  if (profile.code === 'US' || profile.code === 'CA') {
    const n = national.length === 11 && national.startsWith('1') ? national.slice(1) : national;
    if (/^(800|833|844|855|866|877|888)\d{7}$/.test(n)) {
      return {
        kind: 'toll_free',
        whatsappLikely: false,
        smsLikely: false,
        label: 'Toll-Free US/CA (sem WhatsApp)',
        shortBadge: 'Toll-Free',
        hint: 'Número 800 comercial — aborde por E-mail (Gmail), Instagram DM, Facebook ou LinkedIn.'
      };
    }
    return {
      kind: 'phone',
      whatsappLikely: false,
      smsLikely: true,
      label: `Telefone ${profile.shortName} (WhatsApp raro)`,
      shortBadge: `Tel. ${profile.shortName}`,
      hint: 'Empresas nos EUA/Canadá quase não usam WhatsApp comercial. Priorize E-mail (Gmail), Instagram DM, Facebook ou LinkedIn!'
    };
  }

  if (profile.code === 'MX') {
    if (/^800\d{7}$/.test(national)) {
      return {
        kind: 'toll_free',
        whatsappLikely: false,
        smsLikely: false,
        label: 'Número 800 (MX)',
        shortBadge: 'Central',
        hint: 'Linha 800 — aborde por E-mail, Instagram DM ou Facebook.'
      };
    }
    return {
      kind: 'phone',
      whatsappLikely: true,
      smsLikely: true,
      label: 'Telefone México (WA comum)',
      shortBadge: 'Tel/WA',
      hint: 'No México o WhatsApp é muito usado, mas vale conferir ou abordar via Instagram/E-mail.'
    };
  }

  return {
    kind: 'phone',
    whatsappLikely: adoption === 'high',
    smsLikely: true,
    label: 'Telefone comercial',
    shortBadge: 'Tel.',
    hint: 'Confirme se o número possui WhatsApp ou use E-mail / Instagram DM.'
  };
}

export function extractSocialChannelsFromUrl(rawUrl = '') {
  const val = String(rawUrl || '').trim();
  const res = { instagramUrl: '', facebookUrl: '', linkedinUrl: '' };
  if (!/^https?:\/\//i.test(val)) return res;
  try {
    const parsed = new URL(val);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname || '';
    if (/(^|\.)instagram\.com$/i.test(host) && !/^\/(p|reel|tv|explore|accounts)\b/i.test(pathname)) {
      res.instagramUrl = val;
    } else if (/(^|\.)(facebook\.com|fb\.com|m\.facebook\.com)$/i.test(host) && !/^\/(sharer|share|login|watch|marketplace)\b/i.test(pathname)) {
      res.facebookUrl = val;
    } else if (/(^|\.)linkedin\.com$/i.test(host)) {
      res.linkedinUrl = val;
    }
  } catch {}
  return res;
}

export function getRecommendedChannel(lead = {}) {
  const profile = resolveCountryProfile({ country: lead.country, location: lead.location, market: lead.market });
  const adoption = getWhatsAppAdoption(profile.code);
  const phoneInfo = classifyPhoneNumber(lead.phone || '', profile.code);

  const hasEmail = Boolean(lead.email && String(lead.email).includes('@'));
  const hasInstagram = Boolean(lead.instagramUrl);
  const hasFacebook = Boolean(lead.facebookUrl);
  const hasLinkedin = Boolean(lead.linkedinUrl);

  // Países onde WhatsApp é raro (EUA, Canadá) ou médio (UK, DE, FR, AU, IE): prioriza E-mail -> Instagram -> Facebook -> LinkedIn -> SMS/WA
  if (adoption === 'low' || adoption === 'medium') {
    if (hasEmail) return 'email';
    if (hasInstagram) return 'instagram';
    if (hasFacebook) return 'facebook';
    if (hasLinkedin) return 'linkedin';
    if (adoption === 'medium' && phoneInfo.whatsappLikely) return 'whatsapp';
    return 'email';
  }

  // Países WhatsApp-first (BR, PT, ES, MX, IT, AE): WhatsApp SOMENTE se for celular real! Se for fixo ou sem telefone, vai direto pra Instagram/E-mail/Facebook!
  if (phoneInfo.whatsappLikely) return 'whatsapp';
  if (hasInstagram) return 'instagram';
  if (hasEmail) return 'email';
  if (hasFacebook) return 'facebook';
  if (hasLinkedin) return 'linkedin';
  return 'instagram';
}

const METADATA_EVIDENCE_PREFIX = /^(Contato público|Contacto público|Public contact|Contact public|Öffentlicher Kontakt|Contatto pubblico|Perfil no Google Maps|Google Maps profile|Perfil en Google Maps|Fiche Google Maps|Google-Maps-Profil|Profilo Google Maps|E-mail|Email|Correo público|Instagram|Categoria:|Category:|Categoría:|Catégorie:|Kategorie:|Vaga |Job |Upwork job|Original link|Link original|Budget:|Orçamento informado:)/i;

function pickPrimaryEvidence(lead = {}) {
  const ev = Array.isArray(lead.evidence) ? lead.evidence.find(item => !METADATA_EVIDENCE_PREFIX.test(item)) : '';
  return ev || lead.reason || '';
}

/**
 * Gera abordagem sob medida para o CANAL escolhido + PAÍS do cliente
 * (Cold Email com assunto, DM curta de Instagram/Facebook, mensagem B2B de LinkedIn ou WhatsApp).
 * Mostra APENAS o portfólio oficial da ZHEP DEV (https://zhep-dev.vercel.app).
 */
export function buildChannelCopy(lead = {}, channel = 'whatsapp') {
  const profile = resolveCountryProfile({ country: lead.country, location: lead.location, market: lead.market });
  const portfolioUrl = getPortfolioUrl();
  const name = lead.name || 'sua empresa';
  const evidence = pickPrimaryEvidence(lead);
  const ch = String(channel || 'whatsapp').toLowerCase();

  if (ch === 'whatsapp') {
    return {
      channel: 'whatsapp',
      subject: '',
      body: buildDraftMessage({
        name,
        source: lead.source || 'manual',
        reason: lead.reason || '',
        evidence: lead.evidence || [],
        budget: lead.budget || '',
        lang: lead.lang || profile.lang,
        locale: lead.locale || profile.locale,
        country: profile.code,
        location: lead.location || '',
        market: profile.market
      })
    };
  }

  // === COLD EMAIL (estruturado, profissional, com Assunto nativo — ideal para EUA/UK/Europa e empresas com telefone fixo) ===
  if (ch === 'email') {
    switch (profile.code) {
      case 'PT':
        return {
          channel: 'email',
          subject: `Ideia rápida para gerar mais pedidos de orçamento — ${name}`,
          body: [
            `Olá, equipa da ${name},`,
            '',
            `Encontrei o vosso negócio no Google Maps e reparei num ponto objetivo: ${evidence || 'ainda não existe um site próprio dedicado a converter pesquisas locais em pedidos de orçamento.'}`,
            '',
            `Na ZHEP DEV criamos sites rápidos e soluções web à medida para empresas locais aumentarem os contactos qualificados (portfólio: ${portfolioUrl}).`,
            '',
            `Posso enviar uma ideia curta pensada especificamente para a ${name}, sem compromisso?`,
            '',
            'Cumprimentos,',
            `${process.env.ZHEP_OWNER_NAME || 'Pedro'} · ZHEP DEV`
          ].join('\n')
        };

      case 'ES':
      case 'MX': {
        const isMx = profile.code === 'MX';
        return {
          channel: 'email',
          subject: isMx ? `Idea rápida para generar más cotizaciones — ${name}` : `Idea breve para captar más presupuestos — ${name}`,
          body: [
            `Hola, equipo de ${name},`,
            '',
            isMx
              ? `Encontré su negocio en Google Maps y noté una oportunidad clara: ${evidence || 'aún no cuentan con un sitio web propio enfocado en captar cotizaciones locales.'}`
              : `Encontré vuestro negocio en Google Maps y detecté una oportunidad clara: ${evidence || 'todavía no contáis con una web propia enfocada en captar solicitudes de presupuesto.'}`,
            '',
            isMx
              ? `En ZHEP DEV creamos sitios web rápidos y sistemas a la medida para negocios locales (portafolio: ${portfolioUrl}).`
              : `En ZHEP DEV diseñamos webs rápidas y sistemas a medida para negocios locales (portafolio: ${portfolioUrl}).`,
            '',
            isMx
              ? `¿Les gustaría que les comparta una idea breve aplicada a ${name}, sin compromiso?`
              : `¿Os gustaría que os envíe una idea breve aplicada a ${name}, sin compromiso?`,
            '',
            'Un saludo,',
            `${process.env.ZHEP_OWNER_NAME || 'Pedro'} · ZHEP DEV`
          ].join('\n')
        };
      }

      case 'FR':
        return {
          channel: 'email',
          subject: `Une courte idée web pour ${name}`,
          body: [
            `Bonjour à l'équipe de ${name},`,
            '',
            `En consultant votre fiche locale, j'ai remarqué une opportunité concrète : ${evidence || 'vous n’avez pas encore de site web dédié pour transformer les recherches locales en demandes de devis.'}`,
            '',
            `Chez ZHEP DEV, nous concevons des sites web rapides et des outils sur mesure pour les entreprises locales (portfolio : ${portfolioUrl}).`,
            '',
            `Seriez-vous ouverts à recevoir une courte proposition adaptée à ${name}, sans engagement ?`,
            '',
            'Bien cordialement,',
            `${process.env.ZHEP_OWNER_NAME || 'Pedro'} · ZHEP DEV`
          ].join('\n')
        };

      case 'DE':
        return {
          channel: 'email',
          subject: `Kurze Website-Idee für ${name}`,
          body: [
            `Hallo Team von ${name},`,
            '',
            `mir ist bei Ihrer lokalen Präsenz ein klares Potenzial aufgefallen: ${evidence || 'es gibt aktuell keine eigene Website, die lokale Suchanfragen gezielt in Kundenanfragen verwandelt.'}`,
            '',
            `Bei ZHEP DEV entwickeln wir schnelle, moderne Websites und maßgeschneiderte Web-Lösungen für lokale Unternehmen (Portfolio: ${portfolioUrl}).`,
            '',
            `Darf ich Ihnen eine kurze, unverbindliche Idee für ${name} zusenden?`,
            '',
            'Viele Grüße,',
            `${process.env.ZHEP_OWNER_NAME || 'Pedro'} · ZHEP DEV`
          ].join('\n')
        };

      case 'IT':
        return {
          channel: 'email',
          subject: `Una breve idea web per ${name}`,
          body: [
            `Ciao team di ${name},`,
            '',
            `ho visto la vostra attività su Google Maps e ho notato un'opportunità concreta: ${evidence || 'manca ancora un sito web proprio pensato per trasformare le ricerche locali in richieste di preventivo.'}`,
            '',
            `In ZHEP DEV realizziamo siti web veloci e soluzioni su misura per attività locali (portfolio: ${portfolioUrl}).`,
            '',
            `Posso inviarvi una breve idea pensata per ${name}, senza impegno?`,
            '',
            'Un saluto,',
            `${process.env.ZHEP_OWNER_NAME || 'Pedro'} · ZHEP DEV`
          ].join('\n')
        };

      case 'GB':
      case 'IE':
      case 'AU':
      case 'AE':
      case 'US':
      case 'CA': {
        const ukStyle = ['GB', 'IE', 'AU'].includes(profile.code);
        const goalPhrase = profile.code === 'AE'
          ? 'direct WhatsApp and online enquiries'
          : ukStyle
            ? 'local enquiries and bookings'
            : 'quote requests and booked jobs';
        return {
          channel: 'email',
          subject: `Quick website idea for ${name}`,
          body: [
            `Hi ${name} team,`,
            '',
            `I came across ${name} on Google Maps and noticed a clear opportunity: ${evidence || 'there is currently no standalone website turning local searches into direct leads.'}`,
            '',
            `At ZHEP DEV, we build fast, conversion-focused websites and custom booking/quote tools built specifically to drive ${goalPhrase} — you can check our portfolio here: ${portfolioUrl}`,
            '',
            `Would you be open to me sending over a quick, no-strings idea tailored to ${name}?`,
            '',
            'Best,',
            `${process.env.ZHEP_OWNER_NAME || 'Pedro'} · ZHEP DEV`
          ].join('\n')
        };
      }

      case 'BR':
      default:
        return {
          channel: 'email',
          subject: `Ideia rápida para gerar mais orçamentos — ${name}`,
          body: [
            `Olá, equipe da ${name},`,
            '',
            `Encontrei vocês no Google Maps e notei um ponto objetivo: ${evidence || 'ainda não existe um site próprio focado em transformar pesquisas locais em pedidos de orçamento.'}`,
            '',
            `Na ZHEP DEV desenvolvemos sites rápidos e sistemas sob medida focados em conversão real para empresas locais (portfólio: ${portfolioUrl}).`,
            '',
            `Posso enviar uma ideia rápida aplicada ao negócio de vocês, sem compromisso?`,
            '',
            'Abraço,',
            `${process.env.ZHEP_OWNER_NAME || 'Pedro'} · ZHEP DEV`
          ].join('\n')
        };
    }
  }

  // === INSTAGRAM / FACEBOOK DM (curta, humana, direta — muito maior taxa de resposta em DM!) ===
  if (ch === 'instagram' || ch === 'facebook') {
    switch (profile.code) {
      case 'PT':
        return {
          channel: ch,
          subject: '',
          body: `Olá, equipa da ${name}! Vi o vosso perfil e notei que ainda não têm site próprio para captar pedidos de orçamento pelo Google. Na ZHEP DEV criamos sites rápidos à medida (${portfolioUrl}). Posso enviar-vos uma ideia curta para a ${name}?`
        };
      case 'ES':
        return {
          channel: ch,
          subject: '',
          body: `¡Hola, equipo de ${name}! Vi vuestro perfil y noté que aún no tenéis web propia para captar presupuestos desde Google. En ZHEP DEV diseñamos webs rápidas a medida (${portfolioUrl}). ¿Os puedo enviar una idea breve para ${name}?`
        };
      case 'MX':
        return {
          channel: ch,
          subject: '',
          body: `¡Hola, equipo de ${name}! Vi su perfil y noté que aún no tienen sitio web propio para captar cotizaciones desde Google. En ZHEP DEV creamos sitios rápidos a la medida (${portfolioUrl}). ¿Les comparto una idea breve para ${name}?`
        };
      case 'FR':
        return {
          channel: ch,
          subject: '',
          body: `Bonjour à l'équipe de ${name} ! J'ai vu votre profil et remarqué que vous n'avez pas encore de site web dédié pour capter des demandes de devis depuis Google. Chez ZHEP DEV nous créons des sites rapides sur mesure (${portfolioUrl}). Puis-je vous partager une courte idée ?`
        };
      case 'DE':
        return {
          channel: ch,
          subject: '',
          body: `Hallo Team von ${name}! Ich habe Ihr Profil gesehen und bemerkt, dass noch keine eigene Website lokale Google-Suchanfragen abholt. Bei ZHEP DEV bauen wir schnelle, moderne Websites (${portfolioUrl}). Darf ich Ihnen eine kurze Idee senden?`
        };
      case 'IT':
        return {
          channel: ch,
          subject: '',
          body: `Ciao team di ${name}! Ho visto il vostro profilo e notato che manca ancora un sito web proprio per raccogliere preventivi da Google. In ZHEP DEV creiamo siti veloci su misura (${portfolioUrl}). Posso inviarvi una breve idea?`
        };
      case 'US':
      case 'CA':
      case 'GB':
      case 'IE':
      case 'AU':
      case 'AE':
        return {
          channel: ch,
          subject: '',
          body: `Hey ${name} team! Found your business on Google Maps and noticed you don't have a standalone website yet to capture local leads. At ZHEP DEV we build fast, conversion-focused sites (${portfolioUrl}). Mind if I send a quick tailored idea?`
        };
      case 'BR':
      default:
        return {
          channel: ch,
          subject: '',
          body: `Olá, equipe da ${name}! Vi o perfil de vocês e notei que ainda não têm site próprio para captar clientes pelo Google. Na ZHEP DEV criamos sites rápidos e sistemas sob medida (${portfolioUrl}). Posso mandar uma ideia curta aplicada à ${name}?`
        };
    }
  }

  // === LINKEDIN (B2B direto, executivo) ===
  if (ch === 'linkedin') {
    const isEn = profile.lang === 'en';
    if (isEn) {
      return {
        channel: 'linkedin',
        subject: `Website & lead capture idea for ${name}`,
        body: `Hi! I came across ${name} and noticed a quick opportunity to turn local Google searches into direct leads with a fast standalone website. We build tailored web solutions at ZHEP DEV (${portfolioUrl}). Open to a quick idea?`
      };
    }
    if (profile.lang === 'es') {
      return {
        channel: 'linkedin',
        subject: `Idea web para ${name}`,
        body: `¡Hola! Vi ${name} en Google y detecté una oportunidad clara para captar más clientes locales con una web rápida propia. En ZHEP DEV desarrollamos soluciones a medida (${portfolioUrl}). ¿Te comparto una idea breve?`
      };
    }
    if (profile.lang === 'fr') {
      return {
        channel: 'linkedin',
        subject: `Idée web pour ${name}`,
        body: `Bonjour, j'ai découvert ${name} et repéré une opportunité simple pour capter plus de demandes locales via un site web dédié. Chez ZHEP DEV, nous concevons des sites rapides sur mesure (${portfolioUrl}). Ouvert à une courte idée ?`
      };
    }
    if (profile.lang === 'de') {
      return {
        channel: 'linkedin',
        subject: `Website-Idee für ${name}`,
        body: `Hallo, ich bin auf ${name} gestoßen und habe ein klares Potenzial gesehen, lokale Google-Anfragen über eine eigene schnelle Website zu gewinnen. Bei ZHEP DEV entwickeln wir maßgeschneiderte Web-Lösungen (${portfolioUrl}). Interesse an einer kurzen Idee?`
      };
    }
    if (profile.lang === 'it') {
      return {
        channel: 'linkedin',
        subject: `Idea web per ${name}`,
        body: `Ciao! Ho visto ${name} su Google e ho notato un'opportunità concreta per raccogliere più richieste locali con un sito web dedicato. In ZHEP DEV realizziamo siti veloci su misura (${portfolioUrl}). Posso condividere una breve idea?`
      };
    }
    if (profile.code === 'PT') {
      return {
        channel: 'linkedin',
        subject: `Ideia web para a ${name}`,
        body: `Olá! Encontrei a ${name} no Google e identifiquei uma oportunidade clara para captar mais pedidos de orçamento locais com um site rápido próprio. Na ZHEP DEV desenvolvemos soluções web à medida (${portfolioUrl}). Posso partilhar uma ideia curta?`
      };
    }
    return {
      channel: 'linkedin',
      subject: `Ideia web para ${name}`,
      body: `Olá! Encontrei a ${name} no Google e vi uma oportunidade direta de captar mais orçamentos locais com um site rápido próprio. Na ZHEP DEV criamos sites e sistemas sob medida (${portfolioUrl}). Posso compartilhar uma ideia curta?`
    };
  }

  return { channel: 'whatsapp', subject: '', body: buildDraftMessage({ name, country: profile.code, location: lead.location }) };
}

const JUNK_EMAIL_DOMAINS = /@(example\.com|sentry\.io|wixpress\.com|w3\.org|schema\.org|googleapis\.com|facebook\.com|instagram\.com|twitter\.com|linkedin\.com|google\.com|apple\.com|microsoft\.com|cloudflare\.com|yourdomain\.com|domain\.com|email\.com|test\.com|noreply)/i;

function extractEmailsFromText(text = '') {
  const matches = String(text || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g) || [];
  const clean = [];
  for (const raw of matches) {
    const email = raw.toLowerCase().replace(/[.,;:!?)]+$/, '');
    if (email.length > 80 || JUNK_EMAIL_DOMAINS.test(email)) continue;
    if (/\.(png|jpg|jpeg|gif|svg|webp|css|js)$/i.test(email)) continue;
    if (!clean.includes(email)) clean.push(email);
  }
  return clean;
}

function extractShortCity(location = '') {
  const parts = String(location || '')
    .split(/[,·-]/)
    .map(p => p.trim())
    .filter(p => p && !/^\d[\d\s-]{3,}$/.test(p) && !/^(r\.|rua|av\.|avenida|estr\.|estrada|street|st\.|road|rd\.)/i.test(p));
  return parts.slice(0, 2).join(' ').slice(0, 50);
}

/**
 * Busca automaticamente E-mail público, Instagram, Facebook, LinkedIn e links wa.me
 * usando a API gratuita do Serper.dev Google Search (se configurada) + inspeção segura do link público do lead.
 */
export async function enrichLeadChannels(lead = {}) {
  const profile = resolveCountryProfile({ country: lead.country, location: lead.location, market: lead.market });
  const discovered = {
    email: lead.email || '',
    instagramUrl: lead.instagramUrl || '',
    facebookUrl: lead.facebookUrl || '',
    linkedinUrl: lead.linkedinUrl || '',
    mobilePhone: ''
  };
  const notes = [];

  // 1) Primeiro extrai do próprio socialOnlyUrl ou website salvo no lead
  const fromExisting = extractSocialChannelsFromUrl(lead.audit?.socialOnlyUrl || lead.website || lead.url || '');
  if (!discovered.instagramUrl && fromExisting.instagramUrl) discovered.instagramUrl = fromExisting.instagramUrl;
  if (!discovered.facebookUrl && fromExisting.facebookUrl) discovered.facebookUrl = fromExisting.facebookUrl;
  if (!discovered.linkedinUrl && fromExisting.linkedinUrl) discovered.linkedinUrl = fromExisting.linkedinUrl;

  // 2) Se existir Linktree / bio / site público, lê o HTML público para extrair e-mail, Instagram, Facebook ou wa.me
  const inspectableUrl = lead.audit?.socialOnlyUrl || lead.website || '';
  if (inspectableUrl && /^https?:\/\//i.test(inspectableUrl) && /(linktr\.ee|bio\.site|beacons\.ai|taplink\.cc|lnk\.bio|heylink\.me)/i.test(inspectableUrl)) {
    try {
      const r = await fetch(inspectableUrl, {
        headers: { 'User-Agent': 'ZHEP-Studio/0.9.4 (+https://zhep-dev.vercel.app)' },
        signal: AbortSignal.timeout(5000)
      });
      if (r.ok) {
        const html = (await r.text()).slice(0, 100_000);
        if (!discovered.email) {
          const emails = extractEmailsFromText(html);
          if (emails[0]) { discovered.email = emails[0]; notes.push(`E-mail encontrado no link da bio: ${emails[0]}`); }
        }
        const igMatch = html.match(/https?:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9._]{2,40}\/?/i);
        if (!discovered.instagramUrl && igMatch) discovered.instagramUrl = igMatch[0];
        const fbMatch = html.match(/https?:\/\/(?:www\.)?facebook\.com\/[a-zA-Z0-9._-]{2,60}\/?/i);
        if (!discovered.facebookUrl && fbMatch) discovered.facebookUrl = fbMatch[0];
        const waMatch = html.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\?[^"'<>]*phone=)(\+?\d{10,15})/i);
        if (waMatch) {
          discovered.mobilePhone = waMatch[1].startsWith('+') ? waMatch[1] : `+${waMatch[1]}`;
          notes.push(`WhatsApp público encontrado no link da bio: ${discovered.mobilePhone}`);
        }
      }
    } catch {}
  }

  // 3) Busca autorizada no Google via Serper.dev (/search) se SERPER_API_KEY estiver configurada
  const serperKey = (process.env.SERPER_API_KEY || '').trim();
  let usedSerper = false;
  if (serperKey) {
    const cityHint = extractShortCity(lead.location || profile.queryCountry);
    const searchEndpoint = process.env.SERPER_SEARCH_API_URL || 'https://google.serper.dev/search';
    const q = `"${lead.name}" ${cityHint} (instagram OR facebook OR linkedin OR email OR "@")`.trim();
    try {
      const res = await fetch(searchEndpoint, {
        method: 'POST',
        headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q, gl: profile.gl, hl: profile.hl, num: 10 }),
        signal: AbortSignal.timeout(12_000)
      });
      if (res.ok) {
        usedSerper = true;
        const payload = await res.json().catch(() => ({}));
        const organic = Array.isArray(payload.organic) ? payload.organic : [];
        for (const item of organic) {
          const link = String(item.link || '').trim();
          const snippet = `${item.title || ''} ${item.snippet || ''} ${link}`;
          const social = extractSocialChannelsFromUrl(link);
          if (!discovered.instagramUrl && social.instagramUrl) {
            discovered.instagramUrl = social.instagramUrl;
            notes.push(`Instagram encontrado: ${social.instagramUrl}`);
          }
          if (!discovered.facebookUrl && social.facebookUrl) {
            discovered.facebookUrl = social.facebookUrl;
            notes.push(`Facebook encontrado: ${social.facebookUrl}`);
          }
          if (!discovered.linkedinUrl && social.linkedinUrl) {
            discovered.linkedinUrl = social.linkedinUrl;
            notes.push(`LinkedIn encontrado: ${social.linkedinUrl}`);
          }
          if (!discovered.email) {
            const emails = extractEmailsFromText(snippet);
            if (emails[0]) {
              discovered.email = emails[0];
              notes.push(`E-mail público encontrado: ${emails[0]}`);
            }
          }
          if (!discovered.mobilePhone) {
            const waMatch = snippet.match(/(?:wa\.me\/)(\+?\d{10,15})/i);
            if (waMatch) {
              discovered.mobilePhone = waMatch[1].startsWith('+') ? waMatch[1] : `+${waMatch[1]}`;
              notes.push(`WhatsApp público encontrado: ${discovered.mobilePhone}`);
            }
          }
        }
      }
    } catch (err) {
      notes.push(`Busca Serper indisponível: ${err.message}`);
    }
  } else {
    notes.push('Configure a chave gratuita do Serper.dev em Config para busca automática de E-mail e Redes.');
  }

  return {
    usedSerper,
    discovered,
    notes,
    foundCount: [
      discovered.email && discovered.email !== (lead.email || ''),
      discovered.instagramUrl && discovered.instagramUrl !== (lead.instagramUrl || ''),
      discovered.facebookUrl && discovered.facebookUrl !== (lead.facebookUrl || ''),
      discovered.linkedinUrl && discovered.linkedinUrl !== (lead.linkedinUrl || ''),
      Boolean(discovered.mobilePhone)
    ].filter(Boolean).length
  };
}
