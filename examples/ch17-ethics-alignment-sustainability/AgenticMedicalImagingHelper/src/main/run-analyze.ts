/**
 * Pure analyze command handler — extracted from index.ts so tests can call it
 * directly without triggering commander's CLI parsing side effects.
 */
import * as path from "path";
import * as fs from "fs/promises";
import { MissingApiKeyError, FileScanError } from "../domain/errors.js";
import { scanInputDirectory } from "../infrastructure/file-scanner.js";
import { createGeminiClient, createGeminiModelFromSdk } from "../infrastructure/gemini-client.js";
import { writeReports } from "../infrastructure/report-writer.js";
import { runMedicalImagingAgent } from "../adapters/langgraph-agent.js";
import type { AnalyzeOptions } from "../domain/types.js";
import type { GeminiClient } from "../infrastructure/gemini-client.js";

export interface RunAnalyzeOpts {
  series?: string[];
  concurrency: string;
  verbose: boolean;
}

export interface RunAnalyzeDeps {
  /**
   * Factory for the Gemini client. Defaults to the real `@google/genai`-backed
   * client; tests inject a mock to exercise synthesis/evolution failure paths
   * deterministically without live API calls.
   */
  createClient?: (apiKey: string, model: string) => GeminiClient;
}

export async function runAnalyze(
  inputDirArg: string,
  outputDirArg: string | undefined,
  opts: RunAnalyzeOpts,
  deps: RunAnalyzeDeps = {}
): Promise<number> {
  const inputDir = path.resolve(inputDirArg);
  const outputDir = path.resolve(outputDirArg ?? "output");

  const options: AnalyzeOptions = {
    series: opts.series,
    concurrency: Math.max(1, parseInt(opts.concurrency, 10) || 5),
    verbose: opts.verbose,
  };

  const log = (msg: string) => {
    if (options.verbose) process.stderr.write(`[medical-imaging] ${msg}\n`);
  };

  const apiKey = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
  const apiAIModel = process.env.GEMINI_MODEL ?? "gemini-2.5-pro";

  if (!apiKey) {
    process.stderr.write(
      "Error: GOOGLE_API_KEY (or GEMINI_API_KEY) environment variable is not set.\n" +
        "Set it in your .env file or export it before running.\n"
    );
    return 1;
  }

  log(`Scanning input directory: ${inputDir}`);
  let series;
  try {
    series = await scanInputDirectory(inputDir, options.series);
  } catch (err) {
    if (err instanceof FileScanError) {
      process.stderr.write(`Error scanning input: ${err.message}\n`);
      return 2;
    }
    throw err;
  }

  if (series.length === 0) {
    process.stderr.write(
      `No image series found in: ${inputDir}\n` +
        "Ensure sub-directories exist with .png/.jpg/.jpeg images.\n"
    );
    return 3;
  }

  const totalImages = series.reduce((n, s) => n + s.imagePaths.length, 0);
  log(`Found ${series.length} series with ${totalImages} images total`);

  let rootContextText: string | undefined;
  try {
    const rootTxtFiles = (await fs.readdir(inputDir)).filter((f) => f.endsWith(".txt")).sort();
    if (rootTxtFiles[0]) {
      rootContextText = await fs.readFile(path.join(inputDir, rootTxtFiles[0]), "utf-8");
      log(`Root context file loaded: ${rootTxtFiles[0]}`);
    }
  } catch {
    // Non-critical — proceed without root context
  }

  const createClient =
    deps.createClient ??
    ((key: string, model: string) => createGeminiClient(createGeminiModelFromSdk(key, model)));

  let geminiClient;
  try {
    geminiClient = createClient(apiKey, apiAIModel);
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      process.stderr.write(`Error: ${err.message}\n`);
      return 1;
    }
    throw err;
  }

  log("Starting agentic analysis pipeline...");
  const finalState = await runMedicalImagingAgent(
    inputDir,
    outputDir,
    series,
    geminiClient,
    options,
    rootContextText
  );

  log("Writing reports to output directory...");
  const reportPaths = await writeReports(finalState);
  finalState.reportPaths = reportPaths;

  const successCount = finalState.imageResults.filter((r) => r.status === "success").length;
  const failCount = finalState.imageResults.filter((r) => r.status === "error").length;
  const synthesisFailures = finalState.seriesResults.filter((s) => s.synthesisFailed).length;
  const evolutionFailed = finalState.evolutionResult?.evolutionFailed ?? false;

  process.stdout.write(
    `\nAnalysis complete!\n` +
      `  Series processed:  ${finalState.seriesResults.length}\n` +
      `  Images analyzed:   ${successCount} success, ${failCount} failed\n` +
      `  Reports written:   ${reportPaths.length} files\n` +
      `  Output directory:  ${outputDir}\n`
  );

  if (failCount > 0) {
    process.stderr.write(
      `Warning: ${failCount} image(s) failed to analyze. Check individual JSON files for details.\n`
    );
  }

  if (synthesisFailures > 0 || evolutionFailed) {
    process.stderr.write(
      `Warning: synthesis incomplete — ` +
        `${synthesisFailures} series-synthesis failure(s)` +
        `${evolutionFailed ? ", evolution analysis failed" : ""}. ` +
        `Reports were written but reflect the failure.\n`
    );
  }

  // Exit-code contract: 4 = per-image analysis failures; 5 = a series-synthesis
  // or temporal-evolution step failed (previously masked as a normal exit 0).
  if (failCount > 0) return 4;
  if (synthesisFailures > 0 || evolutionFailed) return 5;
  return 0;
}
