// Illustrative reference module: shows the Azure Container Apps alternative deployment target; not wired into the default Next.js runtime. Kept for the book's teaching value.
/**
 * Azure Container Apps deployment helper.
 *
 * Usage:
 *   az containerapp create \
 *     --name customer-support \
 *     --resource-group rg-agentic-ai \
 *     --image <acr>.azurecr.io/customer-support:latest \
 *     --target-port 3000 \
 *     --env-vars \
 *       OPENROUTER_API_KEY=secretref:openrouter-key \
 *       LANGSMITH_API_KEY=secretref:langsmith-key
 *
 * This file exports the config for programmatic deployment.
 */

export const azureContainerConfig = {
  name: "customer-support",
  targetPort: 3000,
  minReplicas: 1,
  maxReplicas: 3,
  resources: {
    cpu: 0.5,
    memory: "1Gi",
  },
  envVars: [
    "OPENROUTER_API_KEY",
    "LANGSMITH_API_KEY",
    "AZURE_AI_ENDPOINT",
    "AZURE_AI_KEY",
  ],
  healthProbe: {
    path: "/api/health",
    port: 3000,
    periodSeconds: 30,
  },
};
