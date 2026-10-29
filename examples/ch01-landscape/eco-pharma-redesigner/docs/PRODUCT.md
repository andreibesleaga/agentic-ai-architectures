# Eco-Pharma Redesigner — Product Design

> Companion document for **Chapter 1** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

A multiple-agent PoC pipeline that proposes more sustainable pharma packaging: a **vision agent** extracts current materials + chemical constraints from a packaging image, then an **ESG agent** proposes substitute materials, each with its reasoning and a 1–10 sustainability score, and an **auditor agent** rejects the proposals that break the drug constraints and returns the approved redesign. Built on Vercel's AI SDK + Google Gemini, with Zod-validated structured outputs at every boundary. The Ch1 canonical example of the "linear three-agent pipeline" shape.

## 2. PRD — Product Requirements

- **Audience.** Pharma packaging product teams running early-stage redesign sprints; chemists who need an LLM-aided shortlist before lab work.
- **Problem.** Sustainability redesign requires merging visual analysis (the current packaging) with constraint reasoning (chemical stability, regulatory headers). One model running unstructured prompts produces hallucinated suggestions; chaining structured agents fixes the contract.
- **Goals.** (a) extract `currentMaterials[]` + `chemicalConstraints[]` from an image + drug-spec text; (b) propose `proposedAlternatives[]` carrying `material`, `reasoning` and `sustainabilityScore`; (c) audit them against the drug constraints and return `rejectedProposals[]` + `approvedRedesign`; (d) all outputs Zod-validated.
- **Non-goals.** Replacing the chemist; lab validation; regulatory submission generation.
- **Acceptance criteria.** (a) `runVisionAgent(image, specs)` returns `VisionOutput` matching `VisionOutputSchema`; (b) the auditor agent's report lists every rejected proposal with a `rejectionReason` and one `approvedRedesign` with a `justification`; (c) malformed model output throws at the schema boundary, never downstream.

## 3. SPEC — Functional & Non-Functional

**Functional**

- Three callable functions in `src/pipeline.ts`: `runVisionAgent(imageBuffer, drugSpecs)`, `runESGAgent(visionOutput)` and `runAuditorAgent(visionOutput, proposals)`.
- Zod schemas in `src/schemas.ts`: `VisionOutputSchema`, `ESGOutputSchema`, `FinalReportSchema`.
- All three agents use `generateObject` from `ai` with `model: google('gemini-2.5-flash-lite')`.
- Image input is a `Buffer`; vision content-part shape follows the Vercel AI SDK convention.

**Non-functional**

- Strict TypeScript with `tsconfig.json#strict: true`.
- One LLM provider key required (`GOOGLE_GENERATIVE_AI_API_KEY`).
- Deterministic where possible: structured-object generation rather than free-form text.

**Out-of-scope**

- Multi-turn dialogue, persistent state, evaluation harness (deferred to Ch14), supplier price lookup.

## 4. User Stories

1. *As a packaging engineer, I want a structured list of current materials extracted from a photo so that I don't have to type them manually.*
   - Given a packaging image, when `runVisionAgent(image, specs)` runs, the result is a `VisionOutput` with `currentMaterials: string[]` and `chemicalConstraints: string[]`.

2. *As a packaging engineer, I want substitute materials each tied to its reasoning so that I can defend the shortlist to a chemist.*
   - Given a `VisionOutput`, when `runESGAgent()` runs, the response is an `ESGOutput.proposedAlternatives[]` where every entry has `material`, `reasoning` and `sustainabilityScore`.

3. *As a developer, I want schema-validated outputs so that I catch the LLM's mistakes at the seam.*
   - Given an LLM response that violates the schema, when `generateObject` parses it, an error throws before any downstream code receives the malformed data.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — vision then ESG, both structured.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Linear three-agent pipeline (Ch1 §1.6) | `src/pipeline.ts` chains `runVisionAgent` → `runESGAgent` → `runAuditorAgent` |
| Structured outputs (Ch5 ingestion lens) | Vercel AI SDK `generateObject` + Zod schemas |
| Vision-capable model (Ch13 multi-modal preview) | `google('gemini-2.5-flash-lite')` with image content part |
| ACI typing (Ch3 §3.3.2) | All schemas in `src/schemas.ts` |

## 7. Summary

This is the smallest of the three Ch1 projects and the cleanest illustration of a **PoC three-agent pipeline**: image-in, structured-out, structured-in, structured-out. Ch5 generalises the structured-output pattern across an ingestion pipeline; Ch13 builds the multi-modal capability into a full personal agent. The pipeline's value isn't the agents themselves but the rigid schema discipline at each boundary — the same discipline that scales to production-grade agents later in the book.

## 8. References

- Manuscript: Ch1 §1.6 (three Ch1 projects overview), explicit `._File:` callouts for `src/schemas.ts` + `src/pipeline.ts`.
- Code: `src/schemas.ts`, `src/pipeline.ts`.
- External: Vercel AI SDK (`ai`, `@ai-sdk/google`); Google Gemini API.
- Cross-chapter: Ch3 §3.3.2 (ACI), Ch5 (ingestion + validation), Ch13 (multi-modal personal agent).
