import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { env } from "./config.js";
import { registerRoutes } from "./routes/index.js";
import { registerLocalStorageRoutes } from "./storage/local.js";

async function main(): Promise<void> {
  const app = Fastify({
    logger: true,
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(",").map((value) => value.trim()),
    credentials: true,
  });

  await app.register(rateLimit, {
    global: true,
    max: 120,
    timeWindow: "1 minute",
  });

  // Stricter limit on upload URL minting
  app.addHook("onRoute", (routeOptions) => {
    if (routeOptions.url === "/photos/upload-url" && routeOptions.method === "POST") {
      routeOptions.config = {
        ...routeOptions.config,
        rateLimit: {
          max: 20,
          timeWindow: "1 minute",
        },
      };
    }
  });

  app.setErrorHandler((error, request, reply) => {
    const err = error as Error & { statusCode?: number; name?: string };
    if (err.name === "ZodError") {
      return reply.code(400).send({
        error: "Validation failed",
        details: err,
      });
    }
    request.log.error(err);
    const statusCode = err.statusCode ?? 500;
    return reply.code(statusCode).send({
      error: statusCode >= 500 ? "Internal server error" : err.message,
    });
  });

  await registerLocalStorageRoutes(app);
  await registerRoutes(app);

  await app.listen({ port: env.PORT, host: "0.0.0.0" });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
