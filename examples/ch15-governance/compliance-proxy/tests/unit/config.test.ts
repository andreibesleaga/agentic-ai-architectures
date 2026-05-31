import { describe, it, expect } from "vitest";
import { hasDirectTlsListener, loadConfig } from "../../src/config";

describe("loadConfig", () => {
  it("loads defaults for optional values", () => {
    const config = loadConfig({
      UPSTREAM_API_KEY: "test-key",
      JWT_SECRET: "test-secret",
    });

    expect(config.port).toBe(8080);
    expect(config.upstreamUrl).toBe("https://api.openai.com");
    expect(config.agentTlsTerminated).toBe(false);
    expect(hasDirectTlsListener(config)).toBe(false);
  });

  it("enables direct TLS listener when key and cert are both configured", () => {
    const config = loadConfig({
      UPSTREAM_API_KEY: "test-key",
      JWT_SECRET: "test-secret",
      TLS_KEY_FILE: "./key.pem",
      TLS_CERT_FILE: "./cert.pem",
    });

    expect(config.tlsKeyFile).toBe("./key.pem");
    expect(config.tlsCertFile).toBe("./cert.pem");
    expect(hasDirectTlsListener(config)).toBe(true);
  });

  it("rejects partial TLS configuration", () => {
    expect(() => loadConfig({
      UPSTREAM_API_KEY: "test-key",
      JWT_SECRET: "test-secret",
      TLS_KEY_FILE: "./key.pem",
    })).toThrow("TLS_KEY_FILE and TLS_CERT_FILE must be set together");
  });
});