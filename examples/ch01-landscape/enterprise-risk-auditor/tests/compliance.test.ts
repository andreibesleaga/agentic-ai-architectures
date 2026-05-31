import { describe, it, expect } from 'vitest';
import { runComplianceCheck, INTERNAL_SECURITY_POLICIES } from '../lib/services/compliance';

describe('INTERNAL_SECURITY_POLICIES', () => {
  it('exports a non-empty policies array', () => {
    expect(INTERNAL_SECURITY_POLICIES.length).toBeGreaterThan(0);
  });
});

describe('runComplianceCheck', () => {
  it('returns no gaps when vendor docs mention MFA, SOC2, AES-256 and Vulnerability Disclosure', async () => {
    const docs = 'We support Multi-Factor Authentication (MFA) for all users. SOC2 Type II certified annually. Data is encrypted using AES-256. We maintain a public vulnerability disclosure program.';
    const gaps = await runComplianceCheck(docs);
    expect(gaps).toHaveLength(0);
  });

  it('returns no gaps when vendor docs mention multi-factor, ISO 27001, AES 256, and responsible disclosure', async () => {
    const docs = 'All logins require multi-factor authentication. ISO 27001 certified since 2022. AES 256 encryption in use. Responsible disclosure policy on our website.';
    const gaps = await runComplianceCheck(docs);
    expect(gaps).toHaveLength(0);
  });

  it('flags missing MFA when docs have no mention of it', async () => {
    const docs = 'We use AES-256 encryption. ISO 27001 certified. Vulnerability disclosure policy.';
    const gaps = await runComplianceCheck(docs);
    expect(gaps.some((g) => g.toLowerCase().includes('mfa'))).toBe(true);
  });

  it('flags missing certifications when docs have no SOC2 or ISO 27001', async () => {
    const docs = 'We support MFA. Data encrypted at rest.';
    const gaps = await runComplianceCheck(docs);
    expect(gaps.some((g) => g.toLowerCase().includes('certification'))).toBe(true);
  });

  it('flags all missing policies when docs are empty', async () => {
    const gaps = await runComplianceCheck('');
    expect(gaps.length).toBeGreaterThanOrEqual(4);
  });

  it('returns an array (never throws)', async () => {
    await expect(runComplianceCheck('random text')).resolves.toBeInstanceOf(Array);
  });
});
