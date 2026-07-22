import type { GraphState, TemporalAnalysis } from "../domain/types.js";
import type { GeminiClient } from "../infrastructure/gemini-client.js";

/**
 * Application-layer adapter for the temporal-evolution step: it projects the
 * LangGraph {@link GraphState} down to the two inputs the Gemini port needs
 * (the per-series summaries and the optional root-level text context) and
 * delegates. This mapping — not a pure pass-through — is why the layer earns
 * its place: the graph node stays free of state-shape knowledge.
 */
export async function analyzeEvolutionUseCase(
  state: GraphState,
  geminiClient: GeminiClient
): Promise<TemporalAnalysis> {
  const { seriesResults, rootContextText } = state;
  return geminiClient.analyzeEvolution(seriesResults, rootContextText);
}
