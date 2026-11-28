// UK company name normalizer. Pure function, no network calls.
const SUFFIXES = [
  'PUBLIC LIMITED COMPANY','LIMITED LIABILITY PARTNERSHIP','LIMITED PARTNERSHIP',
  'COMMUNITY INTEREST COMPANY','CHARITABLE INCORPORATED ORGANISATION',
  'CYFYNGEDIG','CWMNI BUDDIANT CYHOEDDUS',
  'LIMITED','LTD','PLC','LLP','LP','CIC','CIO','CYF','CCC','UNLIMITED'
];
const SORTED = [...SUFFIXES].sort((a, b) => b.length - a.length);
const CANON = { 'PUBLIC LIMITED COMPANY':'PLC','LIMITED':'LTD','LIMITED LIABILITY PARTNERSHIP':'LLP',
  'LIMITED PARTNERSHIP':'LP','COMMUNITY INTEREST COMPANY':'CIC','CYFYNGEDIG':'CYF' };

function clean(s) {
  return String(s)
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/\bL\.?\s?L\.?\s?P\.?(?=\s|$)/g, 'LLP')
    .replace(/\bP\.?\s?L\.?\s?C\.?(?=\s|$)/g, 'PLC')
    .replace(/\bL\.?\s?T\.?\s?D\.?(?=\s|$)/g, 'LTD')
    .replace(/['\u2019`]/g, '')
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeName(input, opts = {}) {
  if (typeof input !== 'string' || !input.trim()) return { error: 'name must be a non-empty string' };
  if (input.length > 300) return { error: 'name too long (max 300 characters)' };
  let s = clean(input);
  const suffixes = [];
  let changed = true;
  while (changed && s) {
    changed = false;
    for (const suf of SORTED) {
      if (s === suf) break; // never strip the whole name
      if (s.endsWith(' ' + suf)) {
        suffixes.unshift(CANON[suf] || suf);
        s = s.slice(0, -(suf.length + 1)).trim();
        changed = true;
        break;
      }
    }
  }
  // "(THE)" style or leading THE
  let dropped_the = false;
  if (opts.drop_the !== false && s.startsWith('THE ') && s.length > 4) { s = s.slice(4); dropped_the = true; }
  const tokens = s ? s.split(' ') : [];
  return {
    input,
    normalized: s,
    legal_suffix: suffixes.length ? suffixes.join(' ') : null,
    canonical_key: tokens.join('').toLowerCase(),
    tokens,
    dropped_leading_the: dropped_the
  };
}

// ---- Cloudflare Worker entry ----
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (url.pathname === '/health') return J({ ok: true });
    if (url.pathname === '/normalize' && req.method === 'GET') {
      const r = normalizeName(url.searchParams.get('name') || '');
      return J(r, r.error ? 400 : 200);
    }
    if (url.pathname === '/normalize' && req.method === 'POST') {
      let b; try { b = await req.json(); } catch { return J({ error: 'invalid JSON' }, 400); }
      const r = normalizeName(b && b.name, { drop_the: b && b.drop_the });
      return J(r, r.error ? 400 : 200);
    }
    if (url.pathname === '/normalize/batch' && req.method === 'POST') {
      let b; try { b = await req.json(); } catch { return J({ error: 'invalid JSON' }, 400); }
      if (!b || !Array.isArray(b.names) || b.names.length === 0 || b.names.length > 100) return J({ error: 'names must be an array of 1 to 100 strings' }, 400);
      return J({ results: b.names.map(n => normalizeName(n, { drop_the: b.drop_the })) });
    }
    return J({ error: 'not found' }, 404);
  }
};
