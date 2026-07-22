export interface EnvironmentReport {
  nodeVersion: string;
  packageManager: string;
  workspaceLayout: string[];
  ollamaHost: string;
  models: {
    chat: string;
    autocomplete: string;
  };
  nextSteps: string[];
}

export interface EnvironmentReportInput {
  nodeVersion?: string;
  ollamaHost?: string;
  defaultChatModel?: string;
  defaultAutocompleteModel?: string;
}

export function createEnvironmentReport(
  input: EnvironmentReportInput = {},
): EnvironmentReport {
  const nodeVersion = input.nodeVersion ?? 'unknown';
  const ollamaHost = input.ollamaHost ?? 'http://127.0.0.1:11434';
  const chatModel = input.defaultChatModel ?? 'qwen2.5-coder:7b';
  const autocompleteModel = input.defaultAutocompleteModel ?? 'qwen2.5-coder:1.5b';

  return {
    nodeVersion,
    packageManager: 'pnpm@10.34.5',
    workspaceLayout: ['apps/*', 'agents/*'],
    ollamaHost,
    models: {
      chat: chatModel,
      autocomplete: autocompleteModel,
    },
    nextSteps: [
      'Run pnpm build to validate the workspace graph.',
      'Run pnpm test and pnpm lint before editing later chapter examples.',
      'Start Ollama locally or via docker compose if you want a local-first model loop.',
      'Use the Dev Container when you need a reproducible editor environment.',
    ],
  };
}

export function renderEnvironmentReport(report: EnvironmentReport): string {
  const lines = [
    'Chapter 2 Practitioner Environment',
    `Node.js: ${report.nodeVersion}`,
    `Package manager: ${report.packageManager}`,
    `Workspace layout: ${report.workspaceLayout.join(', ')}`,
    `Ollama host: ${report.ollamaHost}`,
    `Chat model: ${report.models.chat}`,
    `Autocomplete model: ${report.models.autocomplete}`,
    'Next steps:',
    ...report.nextSteps.map((step, index) => `  ${index + 1}. ${step}`),
  ];

  return lines.join('\n');
}