import { pathToFileURL } from "node:url";
import Fastify from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import formbody from "@fastify/formbody";
import cors from "@fastify/cors";
import { v7 as uuidv7 } from "uuid";
import { config } from "./config.js";
import { authorizeRoutes } from "./routes/authorize.js";
import { tokenRoutes } from "./routes/token.js";
import { jwksRoutes } from "./routes/jwks.js";
import { revokeRoutes } from "./routes/revoke.js";
import { ensureSeedUser } from "./store/users.js";

export async function buildServer() {
  const app = Fastify({
    genReqId: () => uuidv7(),
    logger: {
      level: config.NODE_ENV === "test" ? "silent" : "info",
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers.cookie",
          "req.body.password",
          "req.body.code",
          "req.body.code_verifier",
          "req.body.refresh_token",
          "res.headers['set-cookie']",
        ],
        censor: "[REDACTED]",
      },
    },
    disableRequestLogging: false,
  });

  // strip fingerprinting headers
  app.addHook("onSend", async (_req, reply) => {
    reply.removeHeader("Server");
    reply.removeHeader("X-Powered-By");
  });

  // security headers
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'", "http://localhost:5173"],
        frameAncestors: ["'none'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
      },
    },
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true },
    referrerPolicy: { policy: "no-referrer" },
  });

  await app.register(cors, {
    origin: ["http://localhost:5173"],
    methods: ["GET", "POST"],
  });

  await app.register(formbody);

  // rate limiting — tighter limit on /token specifically
  await app.register(rateLimit, {
    global: false,
    max: 200,
    timeWindow: "1 minute",
    keyGenerator: (req) => req.ip,
  });

  await ensureSeedUser();

  await app.register(async (instance) => {
    instance.addHook("preValidation", async (req, reply) => {
      // reject non-form-urlencoded bodies on the token endpoint
      if (
        req.method === "POST" &&
        !(req.headers["content-type"] ?? "").startsWith("application/x-www-form-urlencoded") &&
        !(req.headers["content-type"] ?? "").startsWith("application/json")
      ) {
        reply.code(415).send({ error: "unsupported_media_type" });
      }
    });
    await instance.register(rateLimit, {
      max: 20,
      timeWindow: "1 minute",
      keyGenerator: (req) => `token:${req.ip}`,
    });
    await tokenRoutes(instance);
    await revokeRoutes(instance);
  });

  await authorizeRoutes(app);
  await jwksRoutes(app);

  app.get("/health", async () => ({ status: "ok" }));

  return app;
}

const isEntrypoint = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isEntrypoint) {
  const app = await buildServer();
  await app.listen({ port: config.AUTH_PORT, host: "0.0.0.0" });
  app.log.info(`auth-server listening on :${config.AUTH_PORT}`);
}
