/**
 * Uniform contract returned from every ingestion backend.
 * Agents consume this shape regardless of the original source type.
 *
 * Mirrors the NormalizedIngestionResult interface from ch05 5.2.
 */
export interface NormalizedIngestionResult {
  sourceId: string;
  contentType: 'web' | 'document' | 'generated' | 'unknown';
  rawMarkdown: string;
  extractionTimestamp: number;
  metadata: Record<string, unknown>;
  confidenceScore?: number;
}
