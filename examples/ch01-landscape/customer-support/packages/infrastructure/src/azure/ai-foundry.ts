/**
 * Azure AI Foundry SDK adapter — alternative deployment target.
 * Provides the same model interface using Azure AI Services.
 *
 * To use: set AZURE_AI_ENDPOINT and AZURE_AI_KEY env vars.
 */
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModelV1 } from "@ai-sdk/provider";

export function createAzureProvider() {
  const endpoint = process.env.AZURE_AI_ENDPOINT;
  const apiKey = process.env.AZURE_AI_KEY;

  if (!endpoint || !apiKey) {
    throw new Error(
      "Azure AI Foundry requires AZURE_AI_ENDPOINT and AZURE_AI_KEY"
    );
  }

  return createOpenAI({
    baseURL: `${endpoint}/openai/deployments`,
    apiKey,
    headers: {
      "api-key": apiKey,
    },
  });
}

export function getAzureModel(deploymentName = "gpt-4o"): LanguageModelV1 {
  const provider = createAzureProvider();
  return provider(deploymentName);
}
