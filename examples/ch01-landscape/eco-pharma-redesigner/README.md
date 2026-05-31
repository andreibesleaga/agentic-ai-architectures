# Eco-Pharma Redesigner

A minimal multi-agent pipeline that analyses pharmaceutical packaging, proposes sustainable material alternatives, and runs FDA compliance checks -- all enforced with strict Zod schemas. It intentionally uses a synchronous, request-response architecture to illustrate the fragility of tightly-coupled agent chains (the "PoC Trap" discussed in Chapter 1).

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **eco-pharma-redesigner**.

![Screenshot](./docs/screenshot.png)

---

## Pipeline

```
Image + Drug Specs --> Vision Agent --> ESG Agent --> Auditor/Synthesizer --> Final JSON Report
```

1. **Vision Agent** - extracts current packaging materials and chemical constraints (multimodal: image + text).
2. **ESG Agent** - proposes sustainable alternative materials with carbon scores.
3. **Auditor & Synthesizer** - cross-references proposals against drug constraints, rejects unsafe materials, outputs the approved redesign.

## Tech Stack

- **Runtime:** Bun
- **AI:** Google Gemini 2.5 Flash Lite via Vercel AI SDK (`ai` + `@ai-sdk/google`)
- **Validation:** Zod schemas at every pipeline step
- **Tests:** Bun native test runner with module mocks (no API calls)

## Quick Start

```bash
bun install

# Run tests (no API key needed - mocked)
bun test

# Run the pipeline (requires Gemini API key)
echo "GOOGLE_GENERATIVE_AI_API_KEY=your_key" > .env
bun start
```

## License

MIT
