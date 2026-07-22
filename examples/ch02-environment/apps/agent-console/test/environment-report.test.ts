import { describe, expect, it } from 'vitest';

import {
  createEnvironmentReport,
  renderEnvironmentReport,
} from '../src/environment-report.ts';

describe('createEnvironmentReport', () => {
  it('uses the documented local-first defaults', () => {
    const report = createEnvironmentReport();

    expect(report.packageManager).toBe('pnpm@10.34.5');
    expect(report.workspaceLayout).toEqual(['apps/*', 'agents/*']);
    expect(report.models.chat).toBe('qwen2.5-coder:7b');
    expect(report.models.autocomplete).toBe('qwen2.5-coder:1.5b');
  });

  it('renders a readable summary for the demo app', () => {
    const output = renderEnvironmentReport(
      createEnvironmentReport({ nodeVersion: 'v20.18.0' }),
    );

    expect(output).toContain('Chapter 2 Practitioner Environment');
    expect(output).toContain('Node.js: v20.18.0');
    expect(output).toContain('Next steps:');
  });
});