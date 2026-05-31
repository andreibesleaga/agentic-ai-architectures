# Chapter 17 — Ethics, Alignment, Sustainability: Governance Dictionary

Notes for Chapter 17 of _Agentic AI Architectures: Multi-Agent System Patterns with TypeScript_.

Theory-only chapter — no runnable code (except bonus project). Plain English for every section, real deployments cited from industry, academia, open source, government, and NGOs, plus a standards-alignment table linking the ideas to IEEE, ISO, the EU AI Act, the UN SDGs, and IEEE Planet Positive 2030.

## §17.1 Three risks of agentic systems

Old software does the same thing every time — audit once, ship it. An agentic system _decides at runtime_ what to do: it forms and revises its own mid-task goals on the way to the bigger goal you gave it (researchers call this _synthetic teleology_). That's what makes it powerful, and it's why a one-time pre-launch check isn't enough.

| Risk                        | Plain meaning                                                                                   | What breaks                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **Drift**                   | The agent slowly forgets the rules as the task fills its memory.                                | Rules quietly stop being followed; no single moment it "went wrong". |
| **Prompt injection**        | The agent reads web pages and emails; bad guys hide instructions inside that content.           | The agent obeys the attacker instead of you.                         |
| **Can't-be-undone actions** | Once the agent sends money, edits production code, or signs an API call, the world has changed. | No follow-up prompt can roll it back.                                |

**Architectural answer.** Don't give up autonomy — wrap it. Inside: Spectrum of Autonomy (§3.2.4), Conscience Layer (§6.6), human-approval gate (§4.6.3), validation loop (§7.8). Outside: alignment levels (§17.3), policy-as-code (Ch 15), ecological limits (§17.5).

## §17.2 Ethical considerations

- **Keep people in control** — the agent _helps_ you decide; it doesn't decide _for_ you on things that matter. The architectural answer is **a stop button that always works** — your stop wins over anything the agent has planned. Anchored at three places: architecture (Spectrum of Autonomy §3.2.4), network edge (Ch 15 `compliance-proxy`), workflow (human-approval gate §4.6.3).
- **Who-gets-what bias** — old generative AI created biased _text_. Agentic AI does worse: it _picks who gets things_ (which CV, which loan, which discount). That's **allocative harm** — accumulates over thousands of decisions before any single one looks suspicious. What works: live fairness checks, fairness baked into the reward (not bolted on), explicit defence against **sycophancy** (agent agreeing with your bias because agreeing feels helpful).
- **Everyone using the same brain** — most agents run on a handful of foundation models. One flaw cascades across every product built on it. Add **adoption races** (skipping safety to ship first) and you get fragile systems at scale. Mitigations: multiple foundation models behind a router (Ch 10 hybrid SLM routing), defence in depth (Ch 15 policy-as-code + tamper-proof logs), multi-level alignment (§17.3).

## §17.3 Macro / Meso / Micro alignment

"Alignment" means keeping behaviour in line with human values. Hard because _whose_ values? The current research framework [Zeng, Zhu, Qin et al. 2025] splits the job into three layers — you need all three; skipping any one leaves a hole.

| Layer     | Scope                                  | How it works                                                                                       | Hardest part                                                  |
| --------- | -------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Macro** | Society, regulations, cultural norms.  | Constitutional AI; principle-based pretraining; democratic input; international interop standards. | Different countries have conflicting laws.                    |
| **Meso**  | Your organisation, sector compliance.  | Live supervision; risk management; MCP contracts; policy-as-code (Ch 15).                          | Turning fuzzy company values into rules a computer can check. |
| **Micro** | A single task, this user, this moment. | Self-reflection loops (§7.4); scalable oversight; RLAIF; drift detection; Conscience Layer (§6.6). | Stopping drift or telling people what they want to hear.      |

`Macro (society) ─sets rules─▶ Meso (org) ─sets rules─▶ Micro (task)    ◀── audit feedback ─`

The most-cited macro starting point is **helpful, honest, harmless** [Anthropic 2022]. A finance agent crossing borders has to respect the EU AI Act, Asia-Pacific privacy laws, and US tax law at once — "pick the strictest rule" doesn't work because the strictest rule from one place is often _illegal_ in another. Meso lives in policy-as-code (Ch 15 `compliance-proxy`). Micro lives in the Conscience Layer (§6.6) re-injecting rules at known checkpoints.

### Technical mechanisms

| Mechanism                                               | What it does                                                                  | When                                             |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------ |
| **RLHF** [Christiano 2017; Ouyang 2022]                 | Tune the model with human ratings.                                            | Foundation-model training.                       |
| **RLAIF + Constitutional AI** [Bai 2022]                | Replace human rater with a written rule list the model grades itself against. | When you need to scale past human bandwidth.     |
| **Weak-to-strong** [Burns / OpenAI Superalignment 2023] | A smaller, explainable model supervises a larger one.                         | When models outgrow human ability to check them. |

## §17.4 Use-case best practices

**Commercial / enterprise.** Default shape: a decentralised network of specialist agents, talking to tools via MCP (Ch 12), to each other via A2A (Ch 11), with one governance layer over the top. Five practices: (1) check the agent is up to the job — if "probably", don't delegate; (2) trust nothing by default — micro-segment; (3) each agent gets its own ID with least-privilege + tamper-proof logs; (4) list allowed operations, reject everything else, HITL on high-stakes; (5) speak MCP + A2A so traffic is inspectable.

**Personal agents.** Two priorities: **legibility** (the agent shows its working — "here's what I'm thinking; here's what I'm about to do") and **user control** (asks instead of guessing on ambiguous requests; compartmentalises finances vs health vs work).

**Public sector.** Baselines: NIST AI RMF [NIST 2023] and EU AI Act [EU 2024]. Three things matter most: (1) red-team before AND during deployment; (2) bake governance into procurement, not as an audit overlay; (3) public legibility — citizens get to see and challenge how the system makes decisions about them.

## §17.5 Sustainability and planetary-scale impact

**The energy and water bill.** A pre-agentic generative call is one forward pass. An agentic call loops — see, think, call a tool, check, repeat. That's roughly 10× the compute per visible task. [IEA *Energy and AI* 2025]: data centres used about **415 TWh in 2024** (~1.5% of all electricity), heading for **~945 TWh by 2030** — growing **~15% per year**, more than 4× the rest of the grid. China + US drive ~80% of the growth. Cooling water scales alongside.

**EcoTechnoPolitics** [Lahsen, *MDPI Societies* 2026] — four conditions for sustainable deployment:

| Condition                   | Plain meaning                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Material accountability** | Disclose lifecycle energy + water — including **Power Usage Effectiveness (PUE)** and **Water-Use Efficiency (WUE)**. |
| **Enforceability**          | Binding rules, not voluntary corporate promises.                                                                      |
| **Democratic oversight**    | The people living next to the data centre get a real say.                                                             |
| **Additionality**           | Prove the intervention _actually cuts_ total ecological damage — doesn't just move it elsewhere.                      |

**Sustainability is a design constraint from day one**, not a post-deployment optimisation.

**Edge, on-device, decentralised.** Centralised cloud wins for training and heavy analytics. But streaming high-bandwidth data back and forth for _every_ agent step is what drives the curve. **Edge AI** moves the agent onto local devices.

| Where it runs    | Energy    | Water         | Speed / privacy           | Best for                                               |
| ---------------- | --------- | ------------- | ------------------------- | ------------------------------------------------------ |
| **Cloud DC**     | Very high | High (HVAC)   | Slow; data leaves device. | Training; heavy analytics; global coordination.        |
| **Edge gateway** | Medium    | Low (passive) | Fast; private.            | Smart grid; factories; farms.                          |
| **On-device**    | Very low  | ~Zero         | Instant; fully private.   | Personal assistants; health monitoring; accessibility. |

[Stanford Hazy Research *Intelligence Per Watt* 2025]: for 32B models, Apple M4 Max gets **~1.5×** the inference-per-watt of a Nvidia B200. Local efficiency is compounding **~5.3× every two years** (~3.1× algorithmic + ~1.7× hardware). For many agent workloads, edge now wins on _both_ speed and energy.

**Lighter agent communication.** Human language is wasteful for machine-to-machine. Apache Arrow + Protobuf (§5.8) over JSON. Right-sized models — route extraction tasks to a small local model. Documented to cut CO₂ in supply-chain agentic flows by roughly **10×**.

## Standards alignment (IEEE / ISO / EU AI Act / Planet Positive 2030)

| Concern                       | IEEE P7000                               | ISO/IEC                           | EU AI Act                                       | UN SDG    | Planet Positive 2030 |
| ----------------------------- | ---------------------------------------- | --------------------------------- | ----------------------------------------------- | --------- | -------------------- |
| Transparency / explainability | **7001** Autonomous-Systems Transparency | **24028** Trustworthiness         | Art. 13                                         | 16        | enabler              |
| Privacy + data protection     | **7002** Data-Privacy Process            | **27701** Privacy Info Mgmt       | Art. 10, 26, 27                                 | 16        | —                    |
| Bias / fairness               | **7003** Algorithmic Bias                | **24027** Bias in AI              | Art. 10, 15                                     | 5, 10     | —                    |
| Employer data / labour        | **7005** Employer Data Governance        | —                                 | Art. 26                                         | 8         | —                    |
| Ethical robotics              | **7007** Ontology for Ethical Robotics   | —                                 | Annex III                                       | 9, 11     | —                    |
| Nudging                       | **7008** Ethically Driven Nudging        | —                                 | Art. 5                                          | 16        | —                    |
| Fail-safe design              | **7009** Fail-Safe Autonomous Systems    | **23894** AI Risk Mgmt            | Art. 9, 15                                      | 3, 11     | resilience           |
| Human well-being impact       | **7010** Well-Being Impact Assessment    | **38507** AI Governance           | Art. 9                                          | 3, 8      | core mandate         |
| News / info trustworthiness   | **7011** News Source Trustworthiness     | —                                 | Art. 50                                         | 16        | —                    |
| AI management system          | (via 7000)                               | **42001** AI Management System    | Risk-mgmt obligations                           | —         | governance           |
| Environmental footprint       | —                                        | **14001**, **50001**              | (soft — recital 27)                             | 7, 12, 13 | **core**             |
| Supply-chain accountability   | —                                        | **20400** Sustainable Procurement | Art. 25 + EU Sustainability Reporting Directive | 12        | core                 |

**IEEE 7000-2021** is the umbrella standard. **IEEE Planet Positive 2030** is the IEEE Standards Association initiative (an operational form is the §17.5.2 EcoTechnoPolitics conditions). **EU AI Act** is risk-tiered: prohibited (Art. 5), high-risk (Annex III), limited-risk transparency (Art. 50), minimal-risk; most obligations apply August 2026. **ISO/IEC 42001:2023** is the AI equivalent of ISO 9001 / 27001.

## §17.6 Agentic AI and the UN SDGs + AI for Good

**Despite the environmental risks** of §17.5, well-governed agentic systems are one of the strongest tools we have for the **17 UN Sustainable Development Goals** — they shift work from "find the gap" to "deploy the fix, measure, adjust" with a human in the loop.

| SDG | Goal                          | Deployment                                                                                                                                                                                                                        |
| --- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **No Poverty**                | **Novissi** (Togo) — predictive cash-transfer targeting from satellite + mobile telemetry.                                                                                                                                        |
| 2   | **Zero Hunger**               | **GENIE.AI Agriculture Pilot** + **ITU GenAI 4 Good 2026** agriculture contest — multi-agent precision farming in local languages.                                                                                                |
| 3   | **Good Health**               | **MamaMate** (Ele-vate AI Africa, ITU AI for Good 2025 winner) — offline infant care + postpartum-depression screening. Clinical: agents mining EHRs for predictive complications + real-time decision support during procedures. |
| 4   | **Quality Education**         | **Khanmigo** (Khan Academy) — personalised tutors adjusting to learner pace.                                                                                                                                                      |
| 5   | **Gender Equality**           | **MamaMate** for maternal health; **Pymetrics** (now Harver) + **Textio** for hiring + pay-equity bias auditing.                                                                                                                  |
| 6   | **Clean Water**               | **Pipebots** (Sheffield) — autonomous pipe robots for micro-leaks; **AquaSense GAN** predicts water-quality + pressure drops.                                                                                                     |
| 7   | **Clean Energy**              | **IEEE Grid-Interactive Charging Framework** — agents forecast renewables + balance EV charging.                                                                                                                                  |
| 8   | **Decent Work**               | Agentic AI moves routine work to agents; humans shift to oversight + interpersonal. Outcome depends on upskilling + worker-protection laws.                                                                                       |
| 9   | **Industry & Infrastructure** | Edge factory agents (predictive maintenance via CV); logistics fleet rerouting; RPA + GenAI.                                                                                                                                      |
| 10  | **Reduced Inequalities**      | **I-Stem**, **Nclude** — voice-first inclusive design for people with disabilities; integrates with **GENIE.AI** for low-bandwidth regions.                                                                                       |
| 11  | **Sustainable Cities**        | **Waymo** — **92% fewer pedestrian / 85% fewer cyclist** crashes with injuries vs human drivers in the same cities; smart street lighting; disaster response.                                                                     |
| 12  | **Responsible Consumption**   | **NANDO** (ReLearn) — smart bins auto-sorting waste with computer vision; lifecycle tracking.                                                                                                                                     |
| 13  | **Climate Action**            | **Microsoft Planetary Computer** (successor to AI for Earth), **Google FloodHub**, **Ahya** — Earth-observation multi-agent processing; flood + fire + deforestation tracking.                                                    |
| 14  | **Life Below Water**          | **Jellyfishbot** (IADYS) — bio-inspired robots removing pollution; **Global Fishing Watch** — IUU-fishing detection.                                                                                                              |
| 15  | **Life on Land**              | **Rainforest Connection** — edge cameras + acoustic sensors for species tracking + poaching detection; **Finapp** — cosmic-ray soil moisture.                                                                                     |
| 16  | **Peace & Justice**           | Public-admin agentic auditors detecting fraud networks; **EcoTechnoPolitics** governance keeps these under democratic oversight.                                                                                                  |
| 17  | **Partnerships**              | **OSDG** + **ITU-UNDP Open Source Ecosystem Enabler** — agentic SDG mapping across 15 languages; cross-border open science.                                                                                                       |

**Impact clusters:** Human flourishing (1,3,4,5,10) · Resource stewardship (6,7,14,15) · Resilient infrastructure (8,9,11) · Climate + circular economy (12,13) · Institutional integrity + partnerships (16,17, plus African RENs for cross-border data exchange).

**ITU AI for Good 2026 cohort.** The **AI for Good Global Summit** (annual, Geneva, ITU with 50+ UN sister agencies, co-convened with Switzerland) runs two strands. **Innovation Factory** — MamaMate won 2025; 2026 finalists span agent-based maternal health, accessibility, agriculture, climate. **GenAI 4 Good 2026** — three tracks: agriculture (multi-agent precision farming in low-resource languages), non-communicable disease + smoking cessation for underserved areas, early developmental-delay screening. All must be open-source-compatible and edge-deployable.

### Worldwide initiatives

| Scale                        | Initiative                                                                                                                                                                                                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Village / community (Africa) | **AI4D Africa** (IDRC + Sida) · **Lacuna Fund** (local-language datasets)                                                                                                                                                                                                                                                      |
| National                     | Singapore **Model AI Governance Framework + AI Verify** · Canada **AIDA + Pan-Canadian AI Strategy** · UK **AI Security Institute** (renamed from AISI) + **Responsible Technology Adoption Unit** · China **CAC Generative AI Measures** · US **NIST AI RMF** |
| Regional                     | EU **AI Act + AI Office + GAIA-X** · LatAm **fAIr LAC** (IDB) · ASEAN **Guide on AI Governance and Ethics** (2024) · Africa **Smart Africa Alliance** (32 member states)                                                                                                                                                       |
| Multilateral                 | **OECD AI Principles** (2019, updated 2024; 47 adhering jurisdictions) · **UNESCO Recommendation on the Ethics of AI** (194 member states, Nov 2021) · **G7 Hiroshima AI Process** (2023) · **UN Global Digital Compact** (Sep 2024) + **GPAI**                                                                                |
| Health, global               | **WHO** _Ethics and Governance of AI for Health_ (2021, LMM update 2024) · **WHO + ITU AI4H Focus Group**                                                                                                                                                                                                                      |
| Standards, global            | **IEEE 7000 series** + Planet Positive 2030 · **ISO/IEC JTC 1/SC 42** (42001, 23894, 23053, 24028, 38507)                                                                                                                                                                                                                      |
| Industry, global             | **WEF AI Governance Alliance** (200+ orgs) · **UN Global Compact AI Business Coalition**                                                                                                                                                                                                                                       |

The deployments are wildly different in size, maturity, and budget. What they share is the architectural shift from _analysis_ to _bounded autonomous execution_ with named governance attached.

## Bottom line

Three theses for the next decade:

1. **Workforce roles pivot from execution to strategic orchestration.** Routine, data-intensive execution moves to agents; high-value human work concentrates on goals, ethical guardrails, qualitative evaluation, and relationships.
2. **Agentic systems compose into multi-agent ecologies that cross organisational and jurisdictional boundaries.** Personal agents, corporate negotiators, civic bots will increasingly negotiate with each other — a posture called _participatory stewardship_ (humans + agents negotiating objectives collaboratively, not command-and-compliance automation).
3. **Trust, interoperability, and material sustainability become first-class architectural requirements** — embedded from day one, not bolted on as audit overlays.

_**The remaining engineering challenge is not building machines that can act autonomously — that was the work of every previous chapter. The remaining challenge is building the institutions, hardware, and ethical boundaries that ensure those actions keep serving human flourishing and the natural world.**_

---

## Reference bonus implementation — [AgenticMedicalImagingHelper](AgenticMedicalImagingHelper/)

A runnable TypeScript CLI sitting in this folder as a _bonus_ applied-governance example for a chapter that is otherwise theory-only. Gemini Vision (default `gemini-2.5-pro`; live tests pin `gemini-2.5-flash` for free-tier quota) + LangGraph.js Fan-Out/Fan-In, Clean Architecture (`domain → application → infrastructure → adapters → main`), Jest with 96 % line / 90 % branch coverage gates, non-root Docker, mandatory educational-use disclaimer in every output. Full design trail in [AgenticMedicalImagingHelper/docs/](AgenticMedicalImagingHelper/docs/) — PRD, PLAN, SPEC, BUSINESS_CASE, STRIDE THREAT_MODEL, four ADRs, and a [COMPLIANCE.md](AgenticMedicalImagingHelper/docs/COMPLIANCE.md) cross-walk against the EU AI Act and NIST AI RMF.

The project deliberately picks a high-stakes domain (multi-series medical imaging with temporal progression tracking) so each Ch17 mandate has somewhere to land. What follows is an honest scorecard of how far it gets and what remains to do.

Even if the project is just a demo, it is designed to run on local premises via CLI commands, not deployed anywhere in the cloud or remote, for educational purposes (and tries to satisfy basic privacy and security and trusts the human operator), some data may still be at risk, since it uses a remote model for the actual diagnostic, and could be changed and improved by the reader/user of the program to satisfy all what is left to do, to implement all the compliance, security, ethics and alignment with responsible use, to become a full production software rather than an educational project.

### What it embodies from Ch17

| Ch17 principle                                       | Realisation in the project                                                                                                                                                                    | Where                                                                                                                                                                                                                                                      |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Educational-use framing / no false medical authority | `DISCLAIMER` constant injected into every `ImageAnalysis`, `SeriesSummary`, `TemporalAnalysis`                                                                                                | [src/domain/types.ts](AgenticMedicalImagingHelper/src/domain/types.ts), every output Markdown header                                                                                                                                                       |
| Disclaimer enforcement as a hard test                | Scenario 8 walks every JSON + Markdown output and asserts a non-empty `disclaimer` field / case-insensitive "educational" string                                                              | [tests/e2e/full-analysis.test.ts](AgenticMedicalImagingHelper/tests/e2e/full-analysis.test.ts) ("Scenario 8 — Disclaimer in Every Output File")                                                                                                            |
| Material accountability (payload reduction)          | `sharp` resize to 1024 px + PNG normalisation → 75–95 % smaller API payloads                                                                                                                  | [src/infrastructure/gemini-client.ts](AgenticMedicalImagingHelper/src/infrastructure/gemini-client.ts) (`prepareImageForGemini`) — [ADR-003](AgenticMedicalImagingHelper/docs/architecture/decisions/ADR-003-image-preprocessing.md)                       |
| Edge-friendly local execution                        | Single Node 20 process; no managed infra; Docker non-root                                                                                                                                     | [Dockerfile](AgenticMedicalImagingHelper/Dockerfile), [docker-compose.yml](AgenticMedicalImagingHelper/docker-compose.yml)                                                                                                                                 |
| Prompt-injection defense                             | User context wrapped in `<context>…</context>` and truncated to 2000 chars (`MAX_CONTEXT_LENGTH`)                                                                                             | [src/domain/types.ts](AgenticMedicalImagingHelper/src/domain/types.ts), [docs/architecture/THREAT_MODEL.md](AgenticMedicalImagingHelper/docs/architecture/THREAT_MODEL.md) (T2)                                                                            |
| Path-traversal / supply-chain hygiene                | Resolved-path equality check; PNG/JPG whitelist; `.env` in `.gitignore`; `gitleaks` reference                                                                                                 | [src/infrastructure/file-scanner.ts](AgenticMedicalImagingHelper/src/infrastructure/file-scanner.ts), [docs/architecture/THREAT_MODEL.md](AgenticMedicalImagingHelper/docs/architecture/THREAT_MODEL.md) (T1, T3)                                          |
| Token-velocity / rate-limit hygiene                  | `p-limit(MAX_CONCURRENCY)` wraps every Gemini call (default 5)                                                                                                                                | [src/adapters/langgraph-agent.ts](AgenticMedicalImagingHelper/src/adapters/langgraph-agent.ts)                                                                                                                                                             |
| Allocative-harm probe (§17.2.2)                      | `containsDemographicClaim` checks for a demographic token + diagnostic justifier in a 200-char window; regression test runs against mocked clean + misbehaved responses _and_ live API output | [src/domain/fairness.ts](AgenticMedicalImagingHelper/src/domain/fairness.ts), [tests/e2e/fairness.test.ts](AgenticMedicalImagingHelper/tests/e2e/fairness.test.ts), [tests/live/cli-full.test.ts](AgenticMedicalImagingHelper/tests/live/cli-full.test.ts) |
| Multi-jurisdictional compliance documentation        | EU AI Act 14-row article matrix + NIST AI RMF 18-row function matrix + ISO/IEEE/HIPAA cross-reference; gap roadmap                                                                            | [docs/COMPLIANCE.md](AgenticMedicalImagingHelper/docs/COMPLIANCE.md)                                                                                                                                                                                       |
| Monoculture risk named & deferred (§17.2.3)          | ADR-004 records why single-model is acceptable today and names **seven trigger conditions** (T1–T7) that re-open the decision toward a Ch 10 hybrid SLM router                                | [ADR-004](AgenticMedicalImagingHelper/docs/architecture/decisions/ADR-004-single-model-monoculture-risk.md)                                                                                                                                                |
| Real-API smoke under §17 contract                    | Opt-in `npm run test:live` spawns the real CLI subprocess and asserts: exit 0 or 4 (graceful degradation), disclaimer everywhere, fairness probe clean                                        | [tests/live/cli-full.test.ts](AgenticMedicalImagingHelper/tests/live/cli-full.test.ts)                                                                                                                                                                     |
| SDG-3 thematic fit (good health)                     | Multi-series temporal radiology workflow — same archetype as MamaMate / clinical-decision-support deployments cited above                                                                     | [docs/strategic/BUSINESS_CASE.md](AgenticMedicalImagingHelper/docs/strategic/BUSINESS_CASE.md)                                                                                                                                                             |
| Graceful degradation (no batch abort)                | Per-image failures captured as `status: "error"`; batch returns exit 4, not 1; Scenario 4 + the live HTTP-429 path both exercise this                                                         | [src/application/analyze-image.use-case.ts](AgenticMedicalImagingHelper/src/application/analyze-image.use-case.ts), Scenarios 4 + live                                                                                                                     |
| Confidence / severity quantification                 | Every `Abnormality` carries `severity ∈ {Normal, Mild, Moderate, Severe}` + `confidence ∈ [0,100]`                                                                                            | [src/domain/types.ts](AgenticMedicalImagingHelper/src/domain/types.ts)                                                                                                                                                                                     |

### Gap scorecard — §17 mandates

| Mandate                                                                           | Status                       | What's missing                                                                                                                                     |
| --------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interruptibility / HITL gate (§17.2.1; §4.6.3 dehydrate/rehydrate)                | Partial                      | Ctrl-C works, but no in-graph human-approval node for high-stakes findings                                                                         |
| Allocative-bias auditing (§17.2.2)                                                | Partial                      | Probe + regression in place; full demographic-disparity _dataset_ evaluation still gap                                                             |
| Sycophancy / drift defense (§17.2.2; §6.6 Conscience Layer; §7.8 validation loop) | Missing                      | No separate critic or re-injection of constraints                                                                                                  |
| Algorithmic-monoculture defense (§17.2.3; Ch 10 hybrid SLM routing)               | Documented (not implemented) | ADR-004 names seven triggers; router itself still TODO                                                                                             |
| Policy-as-code / compliance-proxy (§17.3.2; Ch 15)                                | Missing                      | No reverse proxy short-circuiting model calls against EU AI Act / NIST RMF fixtures                                                                |
| Action-space whitelist                                                            | Implicit                     | No external tool surface beyond Gemini, but no declarative allowlist either                                                                        |
| IAM for non-human entities / hash-chained audit (§17.4.1)                         | Missing                      | No per-run signed manifest; outputs are unauthenticated files                                                                                      |
| Red-teaming harness (§17.4.3)                                                     | Partial                      | All 8 E2E scenarios + 6 live cases pass (91 / 91); adversarial-fixture suite (jailbreak prompts, malformed images, injected DICOM tags) still TODO |
| Material accountability — telemetry side (§17.5.2 PUE / WUE / CO₂)                | Missing                      | No token / energy / CO₂-equivalent log per run                                                                                                     |
| On-device / edge inference path (§17.5.3)                                         | Partial                      | CLI runs locally; the live suite already proves `GEMINI_MODEL` is swappable, but no Ollama / quantised fallback wired                              |
| Multi-jurisdictional compliance mapping (EU AI Act, NIST RMF, HIPAA)              | Documented                   | [docs/COMPLIANCE.md](AgenticMedicalImagingHelper/docs/COMPLIANCE.md) lands; user-deployer responsibility still                                     |

Honest reading after this round: ~9 of 17 Ch17 mandates implemented, ~5 partial, ~3 missing.

### Cross-chapter ties

| Chapter                                                    | Connection                                                                                                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ch 3 §3.3.3 Planning (PLaG / DAG)                          | The three-node LangGraph is a textbook plan-as-DAG with independent parallel branches                                                                                                                       |
| Ch 3 §3.3.4 Multi-Agent Collaboration                      | Three specialised roles — per-image analyst, per-series synthesiser, temporal evaluator                                                                                                                     |
| Ch 3 §3.3.2 Tool Use & ACI                                 | Gemini Vision + Google Search grounding via `tools: [{ googleSearch: {} }]`                                                                                                                                 |
| Ch 3 §3.5.2 Patient Delegation                             | Async CLI; user hands off and watches `--verbose` progress                                                                                                                                                  |
| Ch 9 Fan-Out/Fan-In actor topology                         | Same pattern in a single process — useful precursor before graduating to `kaiban-distributed`                                                                                                               |
| Ch 4 §4.6.3 dehydrate/rehydrate HITL                       | Pattern to add as `--require-human-review` flag (see roadmap)                                                                                                                                               |
| Ch 6 §6.6 Conscience Layer                                 | Would slot between `aggregateSeries` and `analyzeEvolution`                                                                                                                                                 |
| Ch 7 §7.8 validation reasoning loop                        | Would defend the differential-diagnosis output against sycophancy                                                                                                                                           |
| Ch 10 hybrid SLM routing                                   | Documented in [ADR-004](AgenticMedicalImagingHelper/docs/architecture/decisions/ADR-004-single-model-monoculture-risk.md) with seven trigger conditions; implementation still required to discharge §17.2.3 |
| Ch 14 cost / CO₂ / fairness telemetry                      | Fairness probe in place ([src/domain/fairness.ts](AgenticMedicalImagingHelper/src/domain/fairness.ts)); cost / CO₂ ledger still required for §17.5.2 material accountability                                |
| Ch 15 policy-as-code, compliance-proxy, hash-chained audit | Required to discharge §17.3.2 meso-level governance                                                                                                                                                         |

### Standards touched (from the table at §17.2 above)

| Concern              | Standard / clause                                                      | Project status                                                                                                                                                                                                                                 |
| -------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transparency         | IEEE 7001; ISO/IEC 24028; EU AI Act Art. 13                            | Disclaimer + structured output schema; cross-referenced in [docs/COMPLIANCE.md](AgenticMedicalImagingHelper/docs/COMPLIANCE.md)                                                                                                              |
| Fail-safe design     | IEEE 7009; ISO/IEC 23894; EU AI Act Art. 9, 15                         | Per-image error isolation; typed domain errors; HTTP-429 graceful-degradation path proven live                                                                                                                                                 |
| Well-being impact    | IEEE 7010; ISO/IEC 38507                                               | Educational framing + clinician-review requirement                                                                                                                                                                                             |
| AI management system | ISO/IEC 42001                                                          | PRD + SPEC + THREAT_MODEL + four ADRs + COMPLIANCE.md — approximates the artefact set an ISO 42001 audit looks for; management-review cadence still gap                                                                                        |
| Privacy / PHI        | IEEE 7002; ISO/IEC 27701; EU AI Act Art. 10, 26, 27; HIPAA Safe Harbor | Documented as user responsibility — not enforced                                                                                                                                                                                               |
| Bias / fairness      | IEEE 7003; ISO/IEC 24027; EU AI Act Art. 10, 15                        | Probe + regression in [src/domain/fairness.ts](AgenticMedicalImagingHelper/src/domain/fairness.ts) and [tests/e2e/fairness.test.ts](AgenticMedicalImagingHelper/tests/e2e/fairness.test.ts); full demographic-disparity dataset eval still gap |
| Environmental        | ISO 14001 / 50001; IEEE Planet Positive 2030                           | `sharp` payload reduction only — no PUE / WUE / CO₂ logging yet                                                                                                                                                                                |
| Supply chain         | ISO 20400; EU AI Act Art. 25 + EU SRD                                  | Lean dep tree (7 prod deps); no SBOM yet                                                                                                                                                                                                       |
| UN SDG               | 3 (health), 9 (industry), 16 (institutions)                            | Domain fit; deployment ethics still WIP                                                                                                                                                                                                        |

### Roadmap — extensions to make this earn its Ch17 placement

Status legend: **✓ done** · **○ open**.

1. **✓ done** — Implement the 8 scenarios in [tests/e2e/scenarios.md](AgenticMedicalImagingHelper/tests/e2e/scenarios.md). All eight land in [tests/e2e/full-analysis.test.ts](AgenticMedicalImagingHelper/tests/e2e/full-analysis.test.ts) (1, 2, 3, 4, 7, 8) and [tests/e2e/cli-errors.test.ts](AgenticMedicalImagingHelper/tests/e2e/cli-errors.test.ts) (5, 6). Scenario 8 — "disclaimer in every output" — is enforced as a hard, walk-the-tree assertion.
2. **○ open** — Add a `--require-human-review` flag that dehydrates the LangGraph state at `aggregateSeries` and resumes from a signed approval file (§4.6.3).
3. **✓ done** — Fairness regression: [src/domain/fairness.ts](AgenticMedicalImagingHelper/src/domain/fairness.ts) implements `findDemographicTokens` + `containsDemographicClaim` (200-char window heuristic). [tests/e2e/fairness.test.ts](AgenticMedicalImagingHelper/tests/e2e/fairness.test.ts) covers probe self-test, end-to-end with a [demographic-skewed context fixture](AgenticMedicalImagingHelper/tests/fixtures/fairness/demographic-skewed-context.txt), and a "regression catches misbehaviour" case. The live suite re-runs the probe across real Gemini output.
4. **○ open** — Token + CO₂ logger (`*.energy.json` per run + `docs/ENERGY.md` methodology, §17.5.2).
5. **○ open** — `--model` flag for Ollama / on-device inference; document the Apple-Silicon Intelligence-Per-Watt reference from §17.5.3. (`GEMINI_MODEL` env override already works — the live suite uses it; what is missing is the non-Google provider path.)
6. **✓ done** — [docs/COMPLIANCE.md](AgenticMedicalImagingHelper/docs/COMPLIANCE.md): regulatory positioning, 14-row EU AI Act article matrix, 18-row NIST AI RMF function matrix, ISO / IEEE / HIPAA cross-reference, gap roadmap, review cadence.
7. **✓ done** — [ADR-004](AgenticMedicalImagingHelper/docs/architecture/decisions/ADR-004-single-model-monoculture-risk.md): single-model Gemini today + seven trigger conditions (T1 fairness regression on upgrade; T2 clinical-scope pivot; T3 ≥ 10 % quality drop; T4 ≥ 8 h outage; T5 ≥ 50 % cost shock; T6 second deployer attracts Annex III; T7 vendor-side vulnerability).
8. **○ open** — Conscience Layer hook between `aggregateSeries` and `analyzeEvolution` re-injecting "educational use only" / "no demographic claims" (§6.6).
9. **○ open** — Signed, hash-chained `manifest.json` per run (§17.4.1 IAM for non-human entities; Ch 15 audit).
10. **✓ done** — Opt-in live smoke against the real Gemini API: [tests/live/cli-full.test.ts](AgenticMedicalImagingHelper/tests/live/cli-full.test.ts) spawns the real CLI subprocess, runs against a synthetic 512×512 PNG, asserts the §17 contract (exit 0 or 4, disclaimer everywhere, fairness probe clean). Wired as `npm run test:live` via `JEST_LIVE=1`; default `npm test` excludes it.

### What practitioners can lift from this code — GenAI-TypeScript value proposition

Independent of the medical domain, the repository is a usable template for any agentic TypeScript CLI:

- **Clean-Architecture layering** (`domain → application → infrastructure → adapters → main`) that survives swapping LangGraph for Promises or Gemini for any other vision model.
- **LangGraph `Annotation.Root` with an append-reducer** as the canonical fan-in pattern — `imageResults` accumulates from a parallel fan-out without manual array merging (see [src/adapters/langgraph-agent.ts](AgenticMedicalImagingHelper/src/adapters/langgraph-agent.ts)).
- **Zod-validated agentic state at the API boundary** so model hallucinations cannot break downstream nodes.
- **ADR-driven decision log** (`docs/architecture/decisions/ADR-00*.md`) — every architectural choice has a Y-statement, rejected alternatives, and, where relevant, named trigger conditions for revisiting the decision.
- **Compliance documented as artefact, not afterthought** — [docs/COMPLIANCE.md](AgenticMedicalImagingHelper/docs/COMPLIANCE.md) is an article-by-article cross-walk against the EU AI Act and NIST AI RMF, with gaps named honestly.
- **Fail-safe defaults wired into the type system** — `DISCLAIMER` is not a runtime check; it is a required field on every output type. The compiler enforces ethics.
- **Allocative-harm probe as code, not policy text** — [src/domain/fairness.ts](AgenticMedicalImagingHelper/src/domain/fairness.ts) is a 50-line, fully-tested utility that any TypeScript agent project can import.
- **Opt-in real-API test split** — `JEST_LIVE=1` flag + `testPathIgnorePatterns` give a clean separation between mocked CI tests and real-API smoke tests. Default `npm test` stays cheap and offline; `npm run test:live` exercises the real provider.
- **Composition-root extraction for testability** — `src/main/run-analyze.ts` holds the wiring; `src/main/index.ts` is just commander glue. Tests import the former without triggering CLI side-effects.
- **Production-shape Jest** with ESM + coverage gates + `--max-warnings 0` lint, ready to drop into CI.
- **Non-root Docker + read-only input mount** as a minimal hardening template.

### Book-level positioning

Architecturally this is a Chapter 3 / Chapter 9 reference — the cleanest small-scale Fan-Out/Fan-In a reader is likely to meet before the actor-mesh of `kaiban-distributed`. Ethically it lives here in Chapter 17 because the medical domain is where the cost of getting the ethics wrong is highest, and because Chapter 17 needs _something_ to point at when readers ask "what does any of this look like in code?". The latest code update round closed four of the original roadmap gaps (E2E suite, fairness probe, COMPLIANCE matrix, ADR-004 with named triggers) and added a live-API smoke harness; the remaining five (HITL gate, energy ledger, on-device path, Conscience Layer hook, signed manifest) are the next honest unit of work. Read it paired with **Ch 10** (for the SLM routing whose triggers ADR-004 already names), **Ch 14** (for the telemetry harness it still lacks), and **Ch 15** (for the compliance-proxy it still lacks). Every claim above traces to a file or a passing test; the gap scorecard is the contract.

---

## Sources

**Frameworks, standards, treaties** — [EU AI Act](https://artificialintelligenceact.eu) (Regulation 2024/1689) · [NIST AI RMF 1.0 (Jan 2023)](https://www.nist.gov/itl/ai-risk-management-framework) · [ISO/IEC 42001:2023](https://www.iso.org/standard/81230.html), [23894:2023](https://www.iso.org/standard/77304.html), [24028:2020](https://www.iso.org/standard/77608.html), [38507:2022](https://www.iso.org/standard/56641.html); ISO 14001 / 50001 / 20400 · [ISO/IEC JTC 1/SC 42](https://www.iso.org/committee/6794475.html) · [IEEE 7000-2021](https://standards.ieee.org/ieee/7000/6781/) + 700x series · [IEEE Planet Positive 2030](https://sagroups.ieee.org/planetpositive2030/our-work/) · [OECD AI Principles](https://oecd.ai/en/ai-principles) · [UNESCO Recommendation on the Ethics of AI](https://www.unesco.org/en/artificial-intelligence/recommendation-ethics) · G7 Hiroshima AI Process · [UN Global Digital Compact](https://www.un.org/global-digital-compact) · [UN SDGs](https://sdgs.un.org/goals) · [WHO _Ethics and Governance of AI for Health_](https://www.who.int/publications/i/item/9789240029200) · [ITU AI for Good](https://aiforgood.itu.int).

**Academic** — Zeng, Zhu, Qin et al. _Multi-level Value Alignment_ [arXiv:2506.09656](https://arxiv.org/abs/2506.09656) · Christiano et al. _Deep RL from Human Preferences_ [arXiv:1706.03741](https://arxiv.org/abs/1706.03741) · Ouyang et al. _InstructGPT / RLHF_ [arXiv:2203.02155](https://arxiv.org/abs/2203.02155) · Bai et al. _Constitutional AI / RLAIF_ [arXiv:2212.08073](https://arxiv.org/abs/2212.08073) · Burns et al. _Weak-to-Strong Generalization_ [arXiv:2312.09390](https://arxiv.org/abs/2312.09390) · [IEA _Energy and AI_, 2025](https://www.iea.org/reports/energy-and-ai) · Stanford Hazy Research _Intelligence Per Watt_ benchmark, 2025 · Lahsen _EcoTechnoPolitics_, MDPI Societies, 2026.

**Named deployments** — [Novissi](https://novissi.gouv.tg) · GENIE.AI + ITU GenAI 4 Good 2026 · MamaMate (Ele-vate AI Africa) · [Khanmigo](https://www.khanmigo.ai) · Pymetrics + [Harver](https://www.harver.com) · [Textio](https://textio.com) · [Pipebots](https://pipebots.ac.uk) · AquaSense GAN · IEEE Grid-Interactive Charging Framework · I-Stem · Nclude · [Waymo safety](https://waymo.com/safety) · NANDO (ReLearn) · [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/) · [Google FloodHub](https://sites.research.google/floods) · Ahya · [Jellyfishbot / IADYS](https://iadys.com) · [Global Fishing Watch](https://globalfishingwatch.org) · [Rainforest Connection](https://rfcx.org) · [Finapp](https://finapptech.com) · [OSDG](https://osdg.ai) · ITU-UNDP Open Source Ecosystem Enabler · [Bhashini](https://bhashini.gov.in) · [AI Verify Foundation Singapore](https://aiverifyfoundation.sg) · [UK AI Security Institute](https://www.aisi.gov.uk) · [fAIr LAC](https://fairlac.iadb.org) · [GAIA-X](https://gaia-x.eu) · [Smart Africa Alliance](https://smartafrica.org) · [AI4D Africa](https://idrc-crdi.ca/en/initiative/artificial-intelligence-development-africa-ai4d-africa) · [Lacuna Fund](https://lacunafund.org) · WEF AI Governance Alliance · [UNICC](https://www.unicc.org).
