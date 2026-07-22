// lib/services/compliance.ts
//
// The compliance RAG check is driven entirely by the INTERNAL_SECURITY_POLICIES
// table below. Each policy declares the case-insensitive keywords that satisfy it
// and the gap message emitted when none of them appear in the vendor's docs, so the
// checks can never silently drift away from the stated policy set.

export interface SecurityPolicy {
  /** Stable identifier for the policy. */
  id: string;
  /** Human-readable policy statement. */
  label: string;
  /** Case-insensitive substrings; the policy is satisfied if any is present. */
  keywords: string[];
  /** Gap message reported when the policy is not satisfied. */
  gap: string;
}

export const INTERNAL_SECURITY_POLICIES: SecurityPolicy[] = [
  {
    id: 'mfa',
    label: 'Must support MFA (Multi-Factor Authentication)',
    keywords: ['mfa', 'multi-factor'],
    gap: 'MFA implementation not explicitly mentioned in security docs.',
  },
  {
    id: 'certification',
    label: 'Must have SOC2 Type II or ISO 27001 certification',
    keywords: ['soc2', 'iso 27001'],
    gap: 'Standard security certifications (SOC2/ISO) missing or not found.',
  },
  {
    id: 'encryption',
    label: 'Must use AES-256 encryption for data at rest',
    keywords: ['aes-256', 'aes 256'],
    gap: 'AES-256 encryption at rest not explicitly documented.',
  },
  {
    id: 'disclosure',
    label: 'Must have a public vulnerability disclosure program',
    keywords: ['vulnerability disclosure', 'responsible disclosure'],
    gap: 'No public vulnerability disclosure program found in security docs.',
  },
];

export async function runComplianceCheck(vendorMarkdown: string): Promise<string[]> {
  // In a full implementation, this would query a Vector DB. For the Chapter 1
  // example, we perform a deterministic keyword-based policy evaluation.
  const haystack = vendorMarkdown.toLowerCase();
  return INTERNAL_SECURITY_POLICIES.filter(
    (policy) => !policy.keywords.some((keyword) => haystack.includes(keyword))
  ).map((policy) => policy.gap);
}
