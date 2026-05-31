import { readFileSync } from 'fs';
import path from 'path';
import { runVisionAgent, runESGAgent, runAuditorAgent } from './pipeline';
import 'dotenv/config';

async function main() {
  console.log('🚀 Starting Eco-Pharma Auditor Pipeline...\n');

  // 1. Load Inputs (Mock an image and text)
  // Note: For real use, place a 'blister_pack.jpg' in the root. 
  // We use a dummy 1x1 pixel base64 buffer here so the code runs out-of-the-box.
  const dummyImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const drugSpecs = "Amoxicillin 500mg. Highly sensitive to moisture. Must have absolute moisture barrier. Keep below 25C.";

  try {
    console.log('👁️  Agent 1: Analyzing Image & Specs...');
    const context = await runVisionAgent(dummyImage, drugSpecs);
    console.log(`   -> Found: ${context.currentMaterials.join(', ')}`);

    console.log('🌱 Agent 2: Generating Green Proposals...');
    const proposals = await runESGAgent(context);
    console.log(`   -> Proposed: ${proposals.proposedAlternatives.map(p => p.material).join(', ')}`);

    console.log('⚖️  Agent 3 & 4: FDA Audit & Final Synthesis...');
    const report = await runAuditorAgent(context, proposals);
    
    console.log('\n✅ FINAL APPROVED REPORT:');
    console.log(JSON.stringify(report, null, 2));

  } catch (error) {
    console.error('❌ Pipeline Failed:', error);
  }
}

// Only run if called directly
if (import.meta.main) {
  main();
}