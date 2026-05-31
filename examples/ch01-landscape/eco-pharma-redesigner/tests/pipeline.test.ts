import { expect, test, mock } from 'bun:test';
import { runESGAgent, runAuditorAgent } from '../src/pipeline';

// 1. Mock the 'ai' library to avoid hitting Google's API during tests
mock.module('ai', () => ({
  generateObject: async ({ schema }: any) => {
    // Return dummy data based on which schema is passed
    if (schema.shape?.proposedAlternatives) {
       return { object: { proposedAlternatives: [{ material: 'Molded Pulp', reasoning: 'Eco', sustainabilityScore: 9 }] } };
    }
    return { 
      object: { 
        originalState: { currentMaterials: [], chemicalConstraints: [] },
        rejectedProposals: [{ material: 'Molded Pulp', rejectionReason: 'No moisture barrier' }],
        approvedRedesign: { material: 'Alu-Alu', justification: 'Maintains barrier' }
      } 
    };
  }
}));

test('ESGAgent generates proposals based on context', async () => {
  const mockContext = { currentMaterials: ['PVC', 'Foil'], chemicalConstraints: ['Moisture Barrier'] };
  const result = await runESGAgent(mockContext);
  
  expect(result.proposedAlternatives).toBeDefined();
  expect(result.proposedAlternatives.length).toBeGreaterThan(0);
});

test('AuditorAgent successfully rejects invalid materials', async () => {
  const mockContext = { currentMaterials: ['PVC'], chemicalConstraints: ['Moisture Barrier'] };
  const mockProposals = { proposedAlternatives: [{ material: 'Molded Pulp' }] };
  
  const report = await runAuditorAgent(mockContext, mockProposals);
  
  expect(report.rejectedProposals).toBeDefined();
  expect(report.approvedRedesign).toBeDefined();
  expect(report.approvedRedesign.material).toBe('Alu-Alu'); // Matches our mock
});