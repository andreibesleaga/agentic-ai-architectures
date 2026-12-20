import * as fs from "fs";
import Fastify, { FastifyInstance } from "fastify";
import fastifyJwt from "@fastify/jwt";
import fastifyHelmet from "@fastify/helmet";
import fastifyRateLimit from "@fastify/rate-limit";
import fastifyCors from "@fastify/cors";
import { Config, hasDirectTlsListener } from "../config";
import { RequestPipeline } from "../application/request-pipeline";
import { ProxyHandler } from "./proxy-handler";
import { ChatCompletionRequest, JwtClaims } from "../domain/types";

export interface ServerDeps {
  config: Config;
  pipeline: RequestPipeline;
  proxyHandler: ProxyHandler;
}

export async function buildServer(deps: ServerDeps): Promise<FastifyInstance> {
  const { config, pipeline, proxyHandler } = deps;

  const app = Fastify({
    logger: true,
    bodyLimit: 1_048_576, // 1 MB — prevents oversized payloads
    requestTimeout: 30_000,
    https: hasDirectTlsListener(config)
      ? {
          key: fs.readFileSync(config.tlsKeyFile!, "utf-8"),
          cert: fs.readFileSync(config.tlsCertFile!, "utf-8"),
        }
      : undefined,
  } as never);

  // ── Security hardening ─────────────────────────────────────────────

  // Helmet: sets security headers (X-Content-Type-Options, X-Frame-Options,
  // Strict-Transport-Security, X-XSS-Protection, etc.)
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: false, // API-only, no HTML
  });

  // CORS: restrictive by default — only allow explicit origins
  await app.register(fastifyCors, {
    origin: false, // No cross-origin by default; override via env if needed
    methods: ["POST", "GET"],
    allowedHeaders: ["Authorization", "Content-Type"],
    maxAge: 86400,
  });

  // Rate limiting: per-IP, applied globally
  await app.register(fastifyRateLimit, {
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindowMs,
    keyGenerator: (request) => {
      // Use agent ID from JWT if available, otherwise IP
      const user = request.user as JwtClaims | undefined;
      return user?.sub ?? request.ip;
    },
    errorResponseBuilder: (_request, context) => ({
      error: "RateLimited",
      message: `Rate limit exceeded. Retry after ${Math.ceil((context.ttl ?? 0) / 1000)}s`,
      statusCode: 429,
    }),
  });

  // JWT authentication
  await app.register(fastifyJwt, { secret: config.jwtSecret });

  // ── Security response headers (applied to all responses) ───────────
  app.addHook("onSend", async (_request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Cache-Control", "no-store");
    reply.header("Pragma", "no-cache");
  });

  // ── Custom error handler — never leak stack traces ─────────────────
  app.setErrorHandler(async (error: Error & { statusCode?: number }, _request, reply) => {
    const statusCode = error.statusCode ?? 500;
    if (statusCode >= 500) {
      app.log.error(error);
    }

    let errorCode = error.name ?? "InternalError";
    let message = statusCode >= 500 ? "Internal server error" : error.message;

    if (statusCode === 429) {
      errorCode = "RateLimited";
    }
    if (statusCode === 413) {
      errorCode = "PayloadTooLarge";
    }
    if (statusCode === 502) {
      errorCode = error.name ?? "BadGateway";
      message = error.message;
    }

    return reply.code(statusCode).send({
      error: errorCode,
      message,
    });
  });

  // ── Routes ─────────────────────────────────────────────────────────

  app.get("/health", async (_request, reply) => {
    return reply.code(200).send({ status: "ok" });
  });

  app.post(
    "/v1/chat/completions",
    {
      preHandler: async (request, reply) => {
        try {
          await request.jwtVerify();
        } catch {
          return reply.code(401).send({
            error: "Unauthorized",
            message: "Invalid or missing JWT token",
          });
        }
      },
    },
    async (request, reply) => {
      const claims = request.user as JwtClaims;
      const body = request.body as ChatCompletionRequest;
      const rawBody = JSON.stringify(body);

      const result = await pipeline.process(claims, body, rawBody);

      if (result.action === "blocked") {
        return reply.code(result.statusCode).send({
          error: "ComplianceBlocked",
          message: result.reason,
          violations: result.violations,
        });
      }

      // Forward to upstream
      // The pipeline may have set max_tokens to the role limit, so forward the body as it is now.
      const upstream = await proxyHandler.forward(JSON.stringify(body), body.model);

      // Set EU AI Act transparency headers
      for (const [key, value] of Object.entries(upstream.headers)) {
        reply.header(key, value);
      }

      return reply.code(upstream.status).send(upstream.body);
    },
  );

  return app as unknown as FastifyInstance;
}
