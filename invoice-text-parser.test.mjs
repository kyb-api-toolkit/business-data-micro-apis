import { parseInvoice as p, parseDate } from './invoice-text-parser.js';
import assert from 'node:assert/strict';
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const s1 = `ACME WIDGETS LTD
Invoice No: INV-2026-0042
Invoice date: 14 November 2026
Due date: 14/12/2026
VAT Reg No: GB 123 4567 89
Description  Qty  Price
Widgets 10 £50.00
Subtotal: £500.00
VAT @ 20%: £100.00
Total due: £600.00`;
let r = p(s1).fields;
eq(r.invoice_number, 'INV-2026-0042'); eq(r.invoice_date, '2026-11-14'); eq(r.due_date, '2026-12-14');
eq(r.vat_number, 'GB123456789'); eq(r.currency, 'GBP'); eq(r.subtotal, 500); eq(r.tax_amount, 100); eq(r.tax_rate_percent, 20); eq(r.total, 600);
const s2 = `Invoice #A-77
Date: 2026-10-03
Total: EUR 1.234,50
USt-IdNr: DE123456789`;
r = p(s2).fields; eq(r.invoice_number, 'A-77'); eq(r.total, 1234.5); eq(r.currency, 'EUR'); eq(r.vat_number, 'DE123456789'); eq(r.invoice_date, '2026-10-03');
const s3 = `INVOICE
Number: none here
Amount due $2,450.00 USD`;
r = p(s3); eq(r.fields.total, 2450); eq(r.fields.currency, 'USD'); eq(r.fields.invoice_number, null); assert.ok(r.missing_fields.includes('invoice_number')); n++;
const s4 = `Invoice number 5521
Issued: Nov 3, 2026
Subtotal 100.00
Tax 20.00
Total 150.00`;
r = p(s4); assert.ok(r.warnings.some(w => w.includes('does not equal'))); n++;
eq(p('Invoice no: X1\nDate: 03/04/2026\nTotal: 10').warnings.length, 1);
eq(parseDate('31/02/2026'), null); eq(parseDate('2026-02-30'), null); eq(parseDate('1st March 2026').iso, '2026-03-01');
assert.ok(p('').error); n++;
// VAT number line after the VAT amount line must not be read as the tax amount
{ const r = p('Invoice No: T-1\nSubtotal: £100.00\nVAT @ 20%: £20.00\nTotal due: £120.00\nVAT No: GB123456789').fields; eq(r.tax_amount, 20); eq(r.vat_number, 'GB123456789'); eq(r.total, 120); }
console.log('invoice-parser: ' + n + ' checks passed');
