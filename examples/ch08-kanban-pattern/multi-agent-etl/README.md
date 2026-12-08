# multi-agent-etl

Ch8 §8.6-§8.7 — a four-agent ETL pipeline on **KaibanJS**: PDF extractor, XLS analyzer, normalizer, compliance auditor moving work items across a visual Kanban board, with a Human-in-the-Loop gate before ERP load.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **multi-agent-etl**.

![Screenshot](./docs/screenshot.png)

---

## Two entry points

- **`playground_code.js`** — runs as-is in the hosted KaibanJS playground (`https://www.kaibanjs.com/#playground`). Sample assets fetched via GitHub raw URLs.
- **`src/index.ts`** — local CLI variant using the same agents. Under Node, `PdfSearch` reads a **local** file, so the invoice defaults to the bundled `samples/batch_001.pdf` and the demo runs out of the box; override `INVOICE_PDF_PATH` to point at your own PDF. `Firecrawl` (the XLS leg) genuinely fetches over HTTP, so it defaults to the sample's public GitHub-raw URL — set `PRICING_XLS_URL` in `.env` to your own hosted spreadsheet to run that leg live.

**Firecrawl API version.** Firecrawl's v1 API ended on 10 December 2026. `@kaibanjs/tools` 0.8.0 still calls it, so `src/index.ts` imports `Firecrawl` from [`src/firecrawl-v2.ts`](./src/firecrawl-v2.ts): the package's tool with the v2 address, same request and same reply. The hosted playground uses its own copy of the tool; there the spreadsheet step needs a KaibanJS release that calls v2.

## Run locally

```bash
cp .env.example .env   # set OPENAI_API_KEY (and optional FIRECRAWL_API_KEY)
npm install
npm start              # tsx src/index.ts
```

The CLI variant uses `// @ts-nocheck` because KaibanJS' published TypeScript types are loose — the chapter focuses on the Kanban orchestration pattern, not framework typing. See the inline comment in `src/index.ts` for the rationale.

## Sample assets

`samples/batch_001.pdf` and `samples/historical_pricing.xlsx` are committed for the playground variant. `samples/generate_samples.js` regenerates them.
