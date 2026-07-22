/**
 * E2E CLI-level error tests — Scenarios 5 and 6 from tests/e2e/scenarios.md.
 *
 * These cover the failure paths that exit before the Gemini client is built,
 * so no API mocking is needed. We call runAnalyze directly (extracted from the
 * commander wiring) and capture its stdio + return code.
 */
import { describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import * as fs from "fs/promises";
import * as path from "path";
import * as os from "os";

import { runAnalyze } from "../../src/main/run-analyze.js";
import type { GeminiClient } from "../../src/infrastructure/gemini-client.js";
import {
  makeImageAnalysis,
  makeSeriesSummary,
  makeTemporal,
} from "../helpers/fixtures.js";

interface StdioCapture {
  stdout: string;
  stderr: string;
  restore: () => void;
}

function captureStdio(): StdioCapture {
  const cap: StdioCapture = {
    stdout: "",
    stderr: "",
    restore: () => undefined,
  };
  const origStdout = process.stdout.write.bind(process.stdout);
  const origStderr = process.stderr.write.bind(process.stderr);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  process.stdout.write = ((chunk: any) => {
    cap.stdout += typeof chunk === "string" ? chunk : String(chunk);
    return true;
  }) as typeof process.stdout.write;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  process.stderr.write = ((chunk: any) => {
    cap.stderr += typeof chunk === "string" ? chunk : String(chunk);
    return true;
  }) as typeof process.stderr.write;

  cap.restore = () => {
    process.stdout.write = origStdout;
    process.stderr.write = origStderr;
  };

  return cap;
}

describe("E2E — CLI error paths", () => {
  const origGoogleKey = process.env.GOOGLE_API_KEY;
  const origGeminiKey = process.env.GEMINI_API_KEY;
  let cap: StdioCapture;

  beforeEach(() => {
    cap = captureStdio();
  });

  afterEach(() => {
    cap.restore();
    if (origGoogleKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = origGoogleKey;
    if (origGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGeminiKey;
  });

  // ── Scenario 5: missing API key → exit 1 ─────────────────────────────
  describe("Scenario 5 — Missing API Key", () => {
    it("returns exit code 1 and writes a clear error to stderr", async () => {
      delete process.env.GOOGLE_API_KEY;
      delete process.env.GEMINI_API_KEY;

      const tmpIn = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-noapi-in-"));
      const tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-noapi-out-"));
      try {
        const code = await runAnalyze(tmpIn, tmpOut, {
          concurrency: "5",
          verbose: false,
        });
        expect(code).toBe(1);
        expect(cap.stderr).toMatch(/GOOGLE_API_KEY/);
      } finally {
        await fs.rm(tmpIn, { recursive: true, force: true });
        await fs.rm(tmpOut, { recursive: true, force: true });
      }
    });

    it("creates no output files when API key is missing", async () => {
      delete process.env.GOOGLE_API_KEY;
      delete process.env.GEMINI_API_KEY;

      const tmpIn = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-noapi-in-"));
      const tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-noapi-out-"));
      try {
        await runAnalyze(tmpIn, tmpOut, {
          concurrency: "5",
          verbose: false,
        });
        const entries = await fs.readdir(tmpOut);
        expect(entries).toEqual([]);
      } finally {
        await fs.rm(tmpIn, { recursive: true, force: true });
        await fs.rm(tmpOut, { recursive: true, force: true });
      }
    });
  });

  // ── Scenario 6: missing input directory → exit 2 ─────────────────────
  // (scenarios.md historically said "exit 1"; the README's exit-code table
  // and src/main/run-analyze.ts both define 2 = "input dir not found".
  // We assert the actual implemented contract.)
  describe("Scenario 6 — Missing Input Directory", () => {
    it("returns exit code 2 and writes a descriptive error", async () => {
      process.env.GOOGLE_API_KEY = "test-key-not-used"; // bypasses scenario 5
      const nonexistent = path.join(os.tmpdir(), `does-not-exist-${Date.now()}`);

      const code = await runAnalyze(nonexistent, undefined, {
        concurrency: "5",
        verbose: false,
      });

      expect(code).toBe(2);
      expect(cap.stderr.toLowerCase()).toMatch(/not found|not readable/);
    });
  });

  // ── Scenario 9: synthesis / evolution failure → exit 5 ───────────────
  // Previously these silent failures produced a normal exit 0; they now
  // surface via the SeriesSummary.synthesisFailed / TemporalAnalysis.evolutionFailed
  // flags and map to a dedicated non-zero exit code. A mock GeminiClient is
  // injected so the failure is deterministic and keyless.
  describe("Scenario 9 — Synthesis / Evolution Failure Exit Code", () => {
    async function makeOneSeriesInput(): Promise<string> {
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-exit-in-"));
      const seriesDir = path.join(dir, "series_1");
      await fs.mkdir(seriesDir);
      await fs.writeFile(path.join(seriesDir, "img1.png"), "PNG");
      return dir;
    }

    function makeClient(over: {
      synthesisFailed?: boolean;
      evolutionFailed?: boolean;
    }): GeminiClient {
      return {
        analyzeImage: (imagePath: string, seriesId: string) =>
          Promise.resolve(makeImageAnalysis(imagePath, seriesId)),
        synthesizeSeries: (seriesId: string) =>
          Promise.resolve(
            makeSeriesSummary(seriesId, {
              synthesisFailed: over.synthesisFailed ?? false,
              report: over.synthesisFailed
                ? "Series synthesis failed: simulated"
                : "ok",
            })
          ),
        analyzeEvolution: (summaries) =>
          Promise.resolve(
            makeTemporal({
              seriesCount: summaries.length,
              seriesIds: summaries.map((s) => s.seriesId),
              evolutionFailed: over.evolutionFailed ?? false,
            })
          ),
      } as unknown as GeminiClient;
    }

    beforeEach(() => {
      process.env.GOOGLE_API_KEY = "test-key-not-used";
    });

    it("returns exit code 5 when a series synthesis fails", async () => {
      const tmpIn = await makeOneSeriesInput();
      const tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-exit-out-"));
      try {
        const code = await runAnalyze(
          tmpIn,
          tmpOut,
          { concurrency: "1", verbose: false },
          { createClient: () => makeClient({ synthesisFailed: true }) }
        );
        expect(code).toBe(5);
        expect(cap.stderr.toLowerCase()).toContain("synthesis incomplete");
      } finally {
        await fs.rm(tmpIn, { recursive: true, force: true });
        await fs.rm(tmpOut, { recursive: true, force: true });
      }
    });

    it("returns exit code 5 when temporal evolution fails", async () => {
      const tmpIn = await makeOneSeriesInput();
      const tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-exit-out-"));
      try {
        const code = await runAnalyze(
          tmpIn,
          tmpOut,
          { concurrency: "1", verbose: false },
          { createClient: () => makeClient({ evolutionFailed: true }) }
        );
        expect(code).toBe(5);
        expect(cap.stderr.toLowerCase()).toContain("evolution analysis failed");
      } finally {
        await fs.rm(tmpIn, { recursive: true, force: true });
        await fs.rm(tmpOut, { recursive: true, force: true });
      }
    });

    it("returns exit code 0 when synthesis and evolution both succeed", async () => {
      const tmpIn = await makeOneSeriesInput();
      const tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), "e2e-exit-out-"));
      try {
        const code = await runAnalyze(
          tmpIn,
          tmpOut,
          { concurrency: "1", verbose: false },
          { createClient: () => makeClient({}) }
        );
        expect(code).toBe(0);
      } finally {
        await fs.rm(tmpIn, { recursive: true, force: true });
        await fs.rm(tmpOut, { recursive: true, force: true });
      }
    });
  });
});
