// Rule-based invoice text parser. English text, no network calls, no ML.
const CUR = { '£':'GBP','$':'USD','€':'EUR','GBP':'GBP','USD':'USD','EUR':'EUR','CAD':'CAD','AUD':'AUD','CHF':'CHF','EGP':'EGP','AED':'AED','SAR':'SAR' };
const MONTHS = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12,
  january:1,february:2,march:3,april:4,june:6,july:7,august:8,september:9,october:10,november:11,december:12 };
const pad = n => String(n).padStart(2, '0');

function toNumber(s) {
  s = s.replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc > -1) s = /,\d{2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  const v = Number(s);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}

export function parseDate(s) {
  s = s.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) return ok(+m[1], +m[2], +m[3], false);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s);
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return ok(y, +m[2], +m[1], +m[1] <= 12 && +m[2] <= 12 && +m[1] !== +m[2]); }
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(s);
  if (m && MONTHS[m[2].toLowerCase()]) return ok(+m[3], MONTHS[m[2].toLowerCase()], +m[1], false);
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(s);
  if (m && MONTHS[m[1].toLowerCase()]) return ok(+m[3], MONTHS[m[1].toLowerCase()], +m[2], false);
  return null;
}
function ok(y, mo, d, ambiguous) {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { iso: `${y}-${pad(mo)}-${pad(d)}`, ambiguous };
}

const DATE_PAT = '(\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?\\s+[A-Za-z]{3,9}\\.?,?\\s+\\d{4}|[A-Za-z]{3,9}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})';
function findDate(text, labels) {
  for (const l of labels) {
    const m = new RegExp('(?:' + l + ')\\s*(?:date)?\\s*[:#-]?\\s*' + DATE_PAT, 'i').exec(text);
    if (m) { const d = parseDate(m[1]); if (d) return d; }
  }
  return null;
}
const AMT = '(?:([£$€]|GBP|USD|EUR|CAD|AUD|CHF|EGP|AED|SAR)\\s?)?(-?\\d[\\d.,]*\\d|\\d)(?:\\s?(GBP|USD|EUR|CAD|AUD|CHF|EGP|AED|SAR))?';
function findAmount(text, labelRe) {
  const lines = text.split(/\r?\n/);
  let best = null;
  for (const line of lines) {
    const m = new RegExp('^\\s*(?:' + labelRe + ')(?![A-Za-z])[^\\d£$€\\n]{0,40}' + AMT, 'i').exec(line);
    if (m) { const v = toNumber(m[2]); if (v !== null) best = { value: v, currency: CUR[(m[1] || m[3] || '').toUpperCase()] || CUR[m[1]] || null }; }
  }
  return best;
}

const VAT_PATTERNS = [
  /\bGB\s?(\d{3}\s?\d{4}\s?\d{2}(?:\s?\d{3})?)\b/i,
  /\b(DE\s?\d{9})\b/i, /\b(FR\s?[A-Z0-9]{2}\s?\d{9})\b/i, /\b(NL\s?\d{9}B\d{2})\b/i, /\b(IE\s?\d[A-Z0-9]\d{5}[A-Z]{1,2})\b/i,
  /\b(ES\s?[A-Z0-9]\d{7}[A-Z0-9])\b/i, /\b(IT\s?\d{11})\b/i, /\b(BE\s?0?\d{9,10})\b/i
];
function findVat(text) {
  const labelled = /(?:VAT|TAX)\s*(?:reg(?:istration)?\.?\s*)?(?:no\.?|number|id|#)?\s*[:#-]?\s*([A-Z]{2}\s?[A-Z0-9][A-Z0-9 ]{6,14})/i.exec(text);
  if (labelled) return labelled[1].replace(/\s+/g, '').toUpperCase();
  const g = VAT_PATTERNS[0].exec(text);
  if (g) return ('GB' + g[1].replace(/\s+/g, '')).toUpperCase();
  for (const p of VAT_PATTERNS.slice(1)) { const m = p.exec(text); if (m) return m[1].replace(/\s+/g, '').toUpperCase(); }
  return null;
}

export function parseInvoice(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'text must be a non-empty string' };
  if (text.length > 20000) return { error: 'text too long (max 20000 characters)' };
  const num = /(?:invoice|inv)\s*(?:no\.?|number|num|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-\/_.]{1,30})/i.exec(text)
    || /\binvoice\s*[:#]\s*([A-Z0-9][A-Z0-9\-\/_.]{1,30})/i.exec(text);
  const issue = findDate(text, ['invoice date', 'date of issue', 'issue date', 'issued', 'date']);
  const due = findDate(text, ['due date', 'payment due', 'due by', 'due on', 'due']);
  const total = findAmount(text, 'grand total|total due|amount due|balance due|total amount|invoice total|total');
  const subtotal = findAmount(text, 'sub-?total|net amount|total excl(?:uding)?\\.? vat|net total');
  const tax = findAmount(text, 'vat(?!\\s*(?:no|number|reg|registration|id)\\b)(?:\\s*@?\\s*\\d+(?:\\.\\d+)?%)?|tax|sales tax|gst');
  const rate = /(?:vat|tax|gst)\s*(?:@|\()?\s*(\d{1,2}(?:\.\d+)?)\s*%/i.exec(text);
  let currency = (total && total.currency) || (subtotal && subtotal.currency) || (tax && tax.currency) || null;
  if (!currency) { const c = /([£$€])|\b(GBP|USD|EUR|CAD|AUD|CHF|EGP|AED|SAR)\b/.exec(text); if (c) currency = CUR[c[1] || c[2]]; }
  const vat = findVat(text);
  const out = {
    invoice_number: num && /\d/.test(num[1]) ? num[1].replace(/[.,]$/, '') : null,
    invoice_date: issue ? issue.iso : null,
    due_date: due ? due.iso : null,
    vat_number: vat,
    currency,
    subtotal: subtotal ? subtotal.value : null,
    tax_amount: tax ? tax.value : null,
    tax_rate_percent: rate ? Number(rate[1]) : null,
    total: total ? total.value : null
  };
  const warnings = [];
  if ((issue && issue.ambiguous) || (due && due.ambiguous)) warnings.push('A date like 03/04/2026 was read as day/month/year. Check it if your invoices use month/day/year.');
  if (out.subtotal !== null && out.tax_amount !== null && out.total !== null && Math.abs(out.subtotal + out.tax_amount - out.total) > 0.02) warnings.push('subtotal + tax does not equal total.');
  const missing = Object.entries(out).filter(([, v]) => v === null).map(([k]) => k);
  return { fields: out, missing_fields: missing, warnings, note: 'Rule-based extraction for English invoice text. Always check totals before using them.' };
}

// ---- Cloudflare Worker entry ----
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (url.pathname === '/health') return J({ ok: true });
    if (url.pathname === '/parse' && req.method === 'POST') {
      let b; try { b = await req.json(); } catch { return J({ error: 'invalid JSON' }, 400); }
      const r = parseInvoice(b && b.text);
      return J(r, r.error ? 400 : 200);
    }
    return J({ error: 'not found' }, 404);
  }
};
