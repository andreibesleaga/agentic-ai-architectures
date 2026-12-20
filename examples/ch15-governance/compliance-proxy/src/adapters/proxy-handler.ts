import { Config } from "../config";
import { ICircuitBreaker } from "../domain/circuit-breaker";

export interface ProxyResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

class BadGatewayError extends Error {
  readonly statusCode = 502;

  constructor(message: string) {
    super(message);
    this.name = "BadGateway";
  }
}

const MAX_UPSTREAM_BYTES = 1_048_576; // 1 MiB: far above a chat completion, far below a memory problem.

/** Reads the upstream body as text, refusing to hold more than MAX_UPSTREAM_BYTES. */
async function readCappedText(response: Response): Promise<string> {
  const tooLarge = () => new BadGatewayError("Upstream response too large");

  if (Number(response.headers.get("content-length") ?? 0) > MAX_UPSTREAM_BYTES) {
    await response.body?.cancel(); // release the connection; the body is never read
    throw tooLarge();
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text) > MAX_UPSTREAM_BYTES) throw tooLarge();
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_UPSTREAM_BYTES) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function isJsonContentType(contentType: string): boolean {
  return /(^|\s|;)(application\/json|[\w.+-]+\/[\w.+-]+\+json)(;|$)/i.test(contentType);
}

function buildUpstreamErrorBody(status: number, contentType: string, rawBody: string): Record<string, unknown> {
  if (rawBody.trim().length === 0) {
    return {
      error: "UpstreamError",
      message: `Upstream returned status ${status} with an empty response body`,
    };
  }

  if (contentType.length > 0) {
    return {
      error: "UpstreamError",
      message: `Upstream returned status ${status} with non-JSON content type \"${contentType}\"`,
    };
  }

  return {
    error: "UpstreamError",
    message: `Upstream returned status ${status} without a JSON response body`,
  };
}

function buildChatCompletionsUrl(upstreamUrl: string): string {
  const url = new URL(upstreamUrl);
  const normalizedPath = url.pathname.replace(/\/+$/, "");

  if (normalizedPath.endsWith("/chat/completions")) {
    return url.toString();
  }

  if (normalizedPath.endsWith("/v1")) {
    url.pathname = `${normalizedPath}/chat/completions`;
    return url.toString();
  }

  url.pathname = `${normalizedPath}/v1/chat/completions`.replace(/\/+/g, "/");
  return url.toString();
}

/**
 * Forwards the validated request to the upstream LLM provider.
 * Injects EU AI Act transparency headers into the response.
 * Records success/failure on the circuit breaker.
 */
export class ProxyHandler {
  constructor(
    private readonly config: Config,
    private readonly circuitBreaker: ICircuitBreaker,
    private readonly transparencyHeaders: boolean,
  ) {}

  async forward(requestBody: string, model: string): Promise<ProxyResponse> {
    const url = buildChatCompletionsUrl(this.config.upstreamUrl);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.upstreamApiKey}`,
        },
        body: requestBody,
      });

      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      const rawResponseBody = await readCappedText(response);
      const responseBody = this.parseUpstreamBody(response.status, response.ok, contentType, rawResponseBody);

      if (response.ok) {
        this.circuitBreaker.recordSuccess();
      } else {
        this.circuitBreaker.recordFailure();
      }

      const headers: Record<string, string> = {};
      if (this.transparencyHeaders) {
        const provider = new URL(this.config.upstreamUrl).hostname
          .replace(/^api\./, "")
          .replace(/\.(com|ai|io|org)$/, "");
        headers["X-AI-Provider"] = provider;
        headers["X-AI-Model"] = model;
        headers["X-AI-Generated"] = "true";
        headers["X-Compliance-Proxy"] = "compliance-proxy/1.0";
      }

      return {
        status: response.status,
        headers,
        body: responseBody,
      };
    } catch (error) {
      this.circuitBreaker.recordFailure();
      if (error instanceof BadGatewayError) {
        throw error;
      }

      throw new BadGatewayError("Upstream request failed");
    }
  }

  private parseUpstreamBody(status: number, ok: boolean, contentType: string, rawBody: string): unknown {
    if (rawBody.trim().length === 0) {
      if (ok) {
        throw new BadGatewayError("Upstream returned an empty response body");
      }

      return buildUpstreamErrorBody(status, contentType, rawBody);
    }

    if (isJsonContentType(contentType)) {
      try {
        return JSON.parse(rawBody);
      } catch {
        throw new BadGatewayError("Upstream returned invalid JSON");
      }
    }

    if (ok) {
      throw new BadGatewayError(
        `Upstream returned unexpected non-JSON content type \"${contentType || "unknown"}\"`,
      );
    }

    return buildUpstreamErrorBody(status, contentType, rawBody);
  }
}
