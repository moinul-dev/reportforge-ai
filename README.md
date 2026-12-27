# ReportForge AI

Free AI research-report website by Moinul Studio. Type any topic (Bangla or
English), get a structured 8-section report — executive summary, key findings,
details, pros & cons, risks, recommendations, next steps, final summary — and
download it as PDF, Excel (.xlsx), Markdown or HTML.

**Live:** https://reportforge.moinulstudio.xyz

## How it works

- Static site on Cloudflare Pages (direct upload, advanced-mode `_worker.js`).
- AI: Cloudflare Workers AI binding (`env.AI`), primary model
  `@cf/google/gemma-4-26b-a4b-it`, fallback `@cf/meta/llama-3.3-70b-instruct-fp8-fast`.
  No API key anywhere; runs on the Workers AI free daily allocation
  (10,000 neurons/day, resets 00:00 UTC — roughly 150+ standard reports/day).
- Reports are AI-generated from the model's knowledge; the site does not
  browse the web and says so. History is localStorage-only.
- PDF: html2canvas (vendored in `lib/`) + jsPDF (vendored in `lib/`, sha256-verified), both MIT. Excel: hand-written
  OOXML (.xlsx) writer in `app.js`. PWA shell caches for offline opening;
  generation always needs network.

## Deploy

Deployed to Cloudflare Pages by direct upload (the deploy script is kept
outside this repo); it attaches `_worker.js` and sets the Workers AI binding
on the Pages project. `wrangler.toml` records the same binding for reference. QA: `node tests/qa.js` (local, mocked AI) or
`QA_BASE=https://reportforge.moinulstudio.xyz/ node tests/qa.js` (live, real AI).

## SEO

Canonical, Open Graph/Twitter cards with `og-image.png` (1200×630), JSON-LD
`WebApplication` schema, `robots.txt` + `sitemap.xml`, crawlable footer links
and logo alt text are in place (TrioForge AI audit verified).
