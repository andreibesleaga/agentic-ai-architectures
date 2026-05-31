/**
 * Chapter 5: The Agentic Data Stack — Demo Runner
 *
 * Demonstrates three patterns from ch05 in a single end-to-end pipeline:
 *
 *  5.2  Ingestion  — NormalizedIngestionResult contract (AgenticIngestionOrchestrator)
 *  5.3  Validation — Zod for LLM outputs + Valibot for telemetry (dual-validator boundary)
 *  5.4  Memory     — HybridMemoryVault with alpha/beta/gamma scoring (in-memory AgentMemoryVault)
 *
 * Run: npm start
 * Requires: OPENAI_API_KEY in .env
 */
import 'dotenv/config';
import { researchTopic, getEmbedding } from './agent/research-agent.js';
import { HybridMemoryVault } from './memory/hybrid-vault.js';

const RESEARCH_TOPICS = [
  'vector databases and semantic search',
  'schema validation in LLM pipelines',
  'knowledge graphs for agentic reasoning'
];

const RETRIEVAL_QUERY = 'hybrid memory scoring with recency decay';

async function main() {
  console.log('='.repeat(60));
  console.log('  Chapter 5: The Agentic Data Stack');
  console.log('='.repeat(60));
  console.log();

  const vault = new HybridMemoryVault();

  // -------------------------------------------------------
  // Phase 1: Research + Ingest + Store
  // Demonstrates 5.2 ingestion, 5.3 Zod validation,
  // 5.3 Valibot telemetry, and 5.4 memory storage.
  // -------------------------------------------------------
  console.log('PHASE 1: Research, Validate & Store');
  console.log('-'.repeat(40));

  for (const topic of RESEARCH_TOPICS) {
    console.log(`\n[Researching] "${topic}"...`);

    const result = await researchTopic(topic);

    // Ingestion result (5.2)
    console.log(`  Source ID  : ${result.ingestion.sourceId}`);
    console.log(`  Type       : ${result.ingestion.contentType}`);

    // Zod-validated research brief (5.3)
    console.log(`  Category   : ${result.brief.category}`);
    console.log(`  Confidence : ${result.brief.confidenceScore.toFixed(2)}`);
    console.log(`  Summary    : ${result.brief.summary}`);
    console.log(`  Key Points :`);
    result.brief.keyPoints.forEach(pt => console.log(`    • ${pt}`));

    // Valibot-validated telemetry (5.3)
    const completedEvent = result.telemetry.find(e => e.eventType === 'TASK_COMPLETED');
    if (completedEvent) {
      console.log(`  Telemetry  : ${completedEvent.eventType} | tokens=${completedEvent.metrics.tokensGenerated} | latency=${completedEvent.metrics.latencyMs.toFixed(0)}ms`);
    }

    // Store in hybrid memory vault (5.4)
    const memId = vault.store(
      `${result.brief.topic}: ${result.brief.summary}`,
      result.embedding,
      Math.round(result.brief.confidenceScore * 10)
    );
    console.log(`  Stored     : ${memId} (importance=${Math.round(result.brief.confidenceScore * 10)})`);
  }

  // -------------------------------------------------------
  // Phase 2: Hybrid Memory Retrieval
  // Demonstrates 5.4 alpha/beta/gamma hybrid scoring.
  // -------------------------------------------------------
  console.log('\n\nPHASE 2: Hybrid Memory Retrieval');
  console.log('-'.repeat(40));
  console.log(`\n[Query] "${RETRIEVAL_QUERY}"\n`);
  console.log(`Vault contains ${vault.size()} memories.`);
  console.log('Scoring: alpha=0.70 × cosine + beta=0.20 × recency + gamma=0.10 × importance\n');

  const queryEmbedding = await getEmbedding(RETRIEVAL_QUERY);
  const retrieved = vault.retrieve(queryEmbedding, 3);

  retrieved.forEach((item, idx) => {
    console.log(`  #${idx + 1}  Score: ${item.hybridScore.toFixed(4)}`);
    console.log(`       cosine=${item.cosineSimilarity.toFixed(4)}  recency=${item.recencyDecay.toFixed(4)}`);
    console.log(`       "${item.entry.content.substring(0, 90)}..."`);
    console.log();
  });

  console.log('='.repeat(60));
  console.log('  Demo complete. See README.md for architecture details.');
  console.log('='.repeat(60));
}

main().catch(err => {
  console.error('Demo failed:', err);
  process.exit(1);
});
