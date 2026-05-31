// lib/services/compliance.ts
export const INTERNAL_SECURITY_POLICIES = [
  "Must support MFA (Multi-Factor Authentication)",
  "Must have SOC2 Type II or ISO 27001 certification",
  "Must use AES-256 encryption for data at rest",
  "Must have a public vulnerability disclosure program"
];

export async function runComplianceCheck(vendorMarkdown: string): Promise<string[]> {
  // In a full implementation, this would use a Vector DB. 
  // For the Chapter 1 example, we perform a semantic evaluation.
  const gaps: string[] = [];
  
  if (!vendorMarkdown.toLowerCase().includes("mfa") && !vendorMarkdown.toLowerCase().includes("multi-factor")) {
    gaps.push("MFA implementation not explicitly mentioned in security docs.");
  }
  
  if (!vendorMarkdown.includes("SOC2") && !vendorMarkdown.includes("ISO 27001")) {
    gaps.push("Standard security certifications (SOC2/ISO) missing or not found.");
  }

  if (!vendorMarkdown.toLowerCase().includes("aes-256") && !vendorMarkdown.toLowerCase().includes("aes 256")) {
    gaps.push("AES-256 encryption at rest not explicitly documented.");
  }

  if (!vendorMarkdown.toLowerCase().includes("vulnerability disclosure") && !vendorMarkdown.toLowerCase().includes("responsible disclosure")) {
    gaps.push("No public vulnerability disclosure program found in security docs.");
  }

  return gaps;
}