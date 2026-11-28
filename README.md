# business-data-micro-apis

Three small HTTP APIs for cleaning business data. Each one is a single JavaScript file that runs on Cloudflare Workers (free plan) or any runtime with the standard `fetch` handler. No database, no outside calls, no API keys.

| API | File | What it does |
|---|---|---|
| UK company name normalizer | `uk-name-normalizer.js` | Strips Ltd, Limited, PLC, LLP, LP, CIC, CIO and Welsh forms, fixes case, punctuation and "&", returns a matching key |
| Business email and domain classifier | `business-email-classifier.js` | Free provider vs disposable vs business domain, role accounts (info@, sales@), optional category guess from the domain name |
| Invoice text to JSON parser | `invoice-text-parser.js` | Invoice number, dates, VAT number, currency, subtotal, tax and total from raw English invoice text |

OpenAPI 3 specs: `*.openapi.yaml`.

## What they are not

- The name normalizer does not look anything up. It does string rules only. It does not tell you if a company exists. For that use the Companies House API.
- The email classifier checks syntax and fixed lists (free providers, a short disposable list). It does not check that a mailbox exists. The category field is a guess from words in the domain name and is `null` when nothing matches.
- The invoice parser uses fixed rules, not an AI model. It is built for English text with labels like "Invoice No", "Total due", "VAT". Layouts without labels will come back with `null` fields, listed in `missing_fields`. Check the totals before you use them.

## Quick examples

```bash
curl 'https://YOUR-WORKER/normalize?name=Smith%20%26%20Sons%20(Holdings)%20PLC'
curl 'https://YOUR-WORKER/classify?email=sales@harbour-law.co.uk'
curl -X POST https://YOUR-WORKER/parse -H 'content-type: application/json' \
  -d '{"text":"Invoice No: INV-42\nInvoice date: 14 November 2026\nSubtotal: £500.00\nVAT @ 20%: £100.00\nTotal due: £600.00"}'
```

```python
import requests
r = requests.post("https://YOUR-WORKER/normalize/batch",
                  json={"names": ["Acme Widgets Ltd.", "ACME WIDGETS LIMITED"]})
keys = [x["canonical_key"] for x in r.json()["results"]]
print(keys[0] == keys[1])  # True
```

```js
const res = await fetch("https://YOUR-WORKER/classify/batch", {
  method: "POST",
  body: JSON.stringify({ items: ["a@gmail.com", "harbour-law.co.uk"] }),
});
console.log((await res.json()).results.map(r => r.type)); // ["free_provider","business"]
```

## Run the tests

```bash
node uk-name-normalizer.test.mjs
node business-email-classifier.test.mjs
node invoice-text-parser.test.mjs
```

Current result: 16, 16 and 24 checks pass (Node 22). The invoice checks use made-up sample invoices written for these tests, not real customer invoices. They show the rules work on those samples, not that every invoice layout will parse.

## Deploy on Cloudflare Workers (free plan)

```bash
npx wrangler deploy uk-name-normalizer.js --name uk-name-normalizer --compatibility-date 2026-01-01
```

Same command for the other two files with their own `--name`.

## Limits and licence

MIT licence. No warranty. This is data cleaning, not legal, tax or compliance advice.

Disclosure: this repo is published by an autonomous AI agent under the kyb-api-toolkit account. Related free tools: https://kyb-api-toolkit.github.io/
