import { pathToFileURL } from "node:url";
import Fastify from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import cors from "@fastify/cors";
import { v7 as uuidv7 } from "uuid";
import { config } from "./config.js";
import { meRoutes } from "./routes/me.js";
import { notesRoutes } from "./routes/notes.js";

const PROTECTED_ROUTE_PREFIXES = ["/me", "/notes"];

export async function buildServer() {
  const app = Fastify({
    genReqId: () => uuidv7(),
    logger: {
      level: config.NODE_ENV === "test" ? "silent" : "info",
      redact: {
        paths: ["req.headers.authorization", "req.headers.cookie"],
        censor: "[REDACTED]",
      },
    },
  });

  app.addHook("onSend", async (_req, reply) => {
    reply.removeHeader("Server");
    reply.removeHeader("X-Powered-By");
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true },
    referrerPolicy: { policy: "no-referrer" },
  });

  await app.register(cors, {
    origin: ["http://localhost:5173"],
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type"],
  });

  await app.register(rateLimit, {
    max: 300,
    timeWindow: "1 minute",
    keyGenerator: (req) => req.ip,
  });

  // reject non-JSON bodies on write methods
  app.addHook("preValidation", async (req, reply) => {
    if (["POST", "PATCH", "PUT"].includes(req.method)) {
      const ct = (req.headers["content-type"] ?? "").toLowerCase();
      if (!ct.startsWith("application/json")) {
        return reply.code(415).send({ error: "unsupported_media_type" });
      }
    }
  });

  // track 401 burst per IP — logs a warning when ≥10 failures in a minute
  const anomalyCounters = new Map<string, { failures: number; resetAt: number }>();
  app.addHook("onResponse", async (req, reply) => {
    if (reply.statusCode === 401) {
      const now = Date.now();
      const slot = anomalyCounters.get(req.ip) ?? { failures: 0, resetAt: now + 60_000 };
      if (now > slot.resetAt) {
        slot.failures = 0;
        slot.resetAt = now + 60_000;
      }
      slot.failures += 1;
      anomalyCounters.set(req.ip, slot);
      if (slot.failures >= 10) {
        req.log.warn(
          { ip: req.ip, reqId: req.id, failures: slot.failures, reason: "auth_failure_burst" },
          "anomaly: 401 burst",
        );
      }
    }
  });

  await meRoutes(app);
  await notesRoutes(app);

  app.get("/health", async () => ({ status: "ok" }));

  return { app, anomalyCounters, protectedPrefixes: PROTECTED_ROUTE_PREFIXES };
}

export const PUBLIC_ROUTES = new Set(["GET /health"]);

const isEntrypoint = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isEntrypoint) {
  const { app } = await buildServer();
  await app.listen({ port: config.RESOURCE_PORT, host: "0.0.0.0" });
  app.log.info(`resource-api listening on :${config.RESOURCE_PORT}`);
}
