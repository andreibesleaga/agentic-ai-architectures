/**
 * Shared test fixtures + helpers.
 *
 * Consolidates the `makeImageAnalysis` / `makeSeriesSummary` / `makeTemporal`
 * builders and the recursive directory `walk` generator that were previously
 * re-defined across several test files. All builders take an `overrides` bag so
 * a caller can pin only the fields a given assertion cares about.
 */
import * as fs from "fs/promises";
import * as path from "path";
import {
  DISCLAIMER,
  type ImageAnalysis,
  type SeriesSummary,
  type TemporalAnalysis,
} from "../../src/domain/types.js";

export function makeImageAnalysis(
  imagePath: string,
  seriesId: string,
  overrides: Partial<ImageAnalysis> = {}
): ImageAnalysis {
  return {
    imagePath,
    seriesId,
    status: "success",
    modality: "X-ray",
    anatomyRegion: "Chest",
    quality: "Good",
    findings: ["Normal lung fields", "No acute abnormalities"],
    abnormalities: [],
    summary: "Routine chest x-ray, no abnormalities visualised.",
    rawResponse:
      "### 1. Image Type & Region\nModality: X-ray\n### 4. Patient-Friendly Explanation\nLooks clear.",
    processedAt: new Date().toISOString(),
    disclaimer: DISCLAIMER,
    ...overrides,
  };
}

export function makeSeriesSummary(
  seriesId: string,
  overrides: Partial<SeriesSummary> = {}
): SeriesSummary {
  return {
    seriesId,
    imageCount: 1,
    successCount: 1,
    failureCount: 0,
    consistentFindings: ["Normal lung fields"],
    discrepancies: [],
    primaryDiagnosis: "Normal",
    differentialDiagnoses: [],
    confidenceLevel: "High",
    textContextUsed: false,
    synthesisFailed: false,
    report: `# Series ${seriesId}\n\nRoutine.`,
    processedAt: new Date().toISOString(),
    disclaimer: DISCLAIMER,
    ...overrides,
  };
}

export function makeTemporal(
  overrides: Partial<TemporalAnalysis> = {}
): TemporalAnalysis {
  return {
    seriesCount: 1,
    seriesIds: ["series_1"],
    progression: "SingleSeries",
    trends: [],
    forecastedEvolution: "Only one series available; no temporal trend.",
    treatmentRecommendations: [],
    evolutionFailed: false,
    combinedReport: "# Combined diagnostic report\n\nSingle series, no trend.",
    processedAt: new Date().toISOString(),
    disclaimer: DISCLAIMER,
    ...overrides,
  };
}

/**
 * Recursively yield file paths under `root`. When `ext` is given (e.g. ".json"),
 * only files with that extension are yielded; otherwise every file is yielded.
 */
export async function* walk(
  root: string,
  ext?: string
): AsyncGenerator<string> {
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      yield* walk(full, ext);
    } else if (!ext || entry.name.endsWith(ext)) {
      yield full;
    }
  }
}
