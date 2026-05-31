import {
  createEnvironmentReport,
  renderEnvironmentReport,
} from './environment-report.js';

const report = createEnvironmentReport({
  nodeVersion: process.version,
  ollamaHost: process.env['OLLAMA_HOST'],
  defaultChatModel: process.env['DEFAULT_CHAT_MODEL'],
  defaultAutocompleteModel: process.env['DEFAULT_AUTOCOMPLETE_MODEL'],
});

console.log(renderEnvironmentReport(report));