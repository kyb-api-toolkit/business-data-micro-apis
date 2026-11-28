// Business email and domain classifier. Offline, rule based, no network calls.
const FREE = new Set(['gmail.com','googlemail.com','yahoo.com','yahoo.co.uk','ymail.com','outlook.com','hotmail.com','hotmail.co.uk','live.com','live.co.uk','msn.com','icloud.com','me.com','mac.com','aol.com','proton.me','protonmail.com','pm.me','gmx.com','gmx.net','gmx.co.uk','mail.com','zoho.com','yandex.com','yandex.ru','fastmail.com','tutanota.com','tuta.io','btinternet.com','sky.com','virginmedia.com','talktalk.net','ntlworld.com','blueyonder.co.uk','qq.com','163.com','web.de','orange.fr','free.fr','libero.it','mail.ru']);
const DISPOSABLE = new Set(['mailinator.com','guerrillamail.com','guerrillamail.net','10minutemail.com','10minutemail.net','tempmail.com','temp-mail.org','trashmail.com','yopmail.com','sharklasers.com','getnada.com','dispostable.com','maildrop.cc','throwawaymail.com','fakeinbox.com','mintemail.com','mohmal.com','tempail.com','emailondeck.com','spamgourmet.com']);
const ROLE = new Set(['info','sales','admin','administrator','support','contact','hello','office','enquiries','enquiry','accounts','accounting','billing','finance','hr','jobs','careers','marketing','press','media','team','help','service','webmaster','postmaster','abuse','noreply','no-reply','donotreply','mail','general','reception','orders']);
const CATEGORY_HINTS = [
  ['legal', /(law|legal|solicitor|attorney|barrister)/],
  ['accounting', /(account|bookkeep|audit|tax)/],
  ['software', /(soft|tech|digital|data|cloud|labs?|dev|systems|\bai\b|app)/],
  ['marketing', /(market|media|agency|creative|brand|seo|design)/],
  ['construction', /(build|construct|roof|plumb|electric|joiner)/],
  ['real_estate', /(estate|property|propert|lettings|homes|realty)/],
  ['finance', /(capital|finance|invest|wealth|bank|credit|insur)/],
  ['health', /(health|clinic|dental|medic|care|pharma)/],
  ['education', /(school|academy|college|university|tutor|training|learn)/],
  ['hospitality', /(cafe|coffee|restaurant|hotel|kitchen|catering|pub|bar\b)/],
  ['retail', /(shop|store|boutique|retail|market)/],
  ['logistics', /(logistic|transport|freight|courier|shipping|haulage)/]
];
const DOMAIN_RE = /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/;
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@([^@\s]+)$/i;

export function registrable(domain) {
  const p = domain.split('.');
  if (p.length <= 2) return domain;
  const last2 = p.slice(-2).join('.');
  if (['co.uk','org.uk','me.uk','ltd.uk','plc.uk','ac.uk','gov.uk','com.au','co.nz','co.za','com.br','co.in'].includes(last2)) return p.slice(-3).join('.');
  return last2;
}

export function classifyDomain(raw) {
  if (typeof raw !== 'string') return { error: 'domain must be a string' };
  const domain = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (!DOMAIN_RE.test(domain)) return { input: raw, valid: false, type: 'invalid' };
  const reg = registrable(domain);
  const type = FREE.has(reg) ? 'free_provider' : DISPOSABLE.has(reg) ? 'disposable' : 'business';
  let hint = null;
  if (type === 'business') {
    const label = reg.split('.')[0];
    for (const [cat, re] of CATEGORY_HINTS) if (re.test(label)) { hint = cat; break; }
  }
  return { input: raw, valid: true, domain, registrable_domain: reg, type, is_business: type === 'business', category_hint: hint,
    category_hint_note: hint ? 'Guess from words in the domain name only. Not verified.' : null };
}

export function classifyEmail(raw) {
  if (typeof raw !== 'string') return { error: 'email must be a string' };
  const email = raw.trim().toLowerCase();
  const m = EMAIL_RE.exec(email);
  if (!m || email.includes('..') || email.startsWith('.') || email.split('@')[0].endsWith('.')) return { input: raw, valid_syntax: false, type: 'invalid' };
  const local = email.split('@')[0];
  const d = classifyDomain(m[1]);
  if (!d.valid) return { input: raw, valid_syntax: false, type: 'invalid' };
  const base = local.split('+')[0];
  return { input: raw, valid_syntax: true, email, local_part: local, domain: d.domain, registrable_domain: d.registrable_domain,
    type: d.type, is_business: d.is_business, is_role_account: ROLE.has(base), category_hint: d.category_hint, category_hint_note: d.category_hint_note,
    note: 'Syntax and list checks only. This does not check whether the mailbox exists.' };
}

// ---- Cloudflare Worker entry ----
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (url.pathname === '/health') return J({ ok: true });
    if (url.pathname === '/classify' && req.method === 'GET') {
      const e = url.searchParams.get('email'), d = url.searchParams.get('domain');
      if (!e && !d) return J({ error: 'pass ?email= or ?domain=' }, 400);
      const r = e ? classifyEmail(e) : classifyDomain(d);
      return J(r, r.error ? 400 : 200);
    }
    if (url.pathname === '/classify/batch' && req.method === 'POST') {
      let b; try { b = await req.json(); } catch { return J({ error: 'invalid JSON' }, 400); }
      const items = b && b.items;
      if (!Array.isArray(items) || items.length === 0 || items.length > 200) return J({ error: 'items must be an array of 1 to 200 emails or domains' }, 400);
      return J({ results: items.map(x => (typeof x === 'string' && x.includes('@')) ? classifyEmail(x) : classifyDomain(x)) });
    }
    return J({ error: 'not found' }, 404);
  }
};
