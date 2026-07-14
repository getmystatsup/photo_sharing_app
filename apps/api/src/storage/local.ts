import { createReadStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { env } from "../config.js";
import { isR2Configured } from "./r2.js";

const LOCAL_DIR = join(process.cwd(), ".local-storage");

function ensureDir(): void {
  if (!existsSync(LOCAL_DIR)) {
    mkdirSync(LOCAL_DIR, { recursive: true });
  }
}

function safeKeyToPath(storageKey: string): string {
  const safe = storageKey.replace(/\.\./g, "").replace(/^\/+/, "");
  return join(LOCAL_DIR, safe);
}

export function createLocalPutUrl(storageKey: string): string {
  const base = `http://127.0.0.1:${env.PORT}`;
  return `${base}/local-storage/${encodeURIComponent(storageKey)}`;
}

export function createLocalGetUrl(storageKey: string): string {
  return createLocalPutUrl(storageKey);
}

export async function registerLocalStorageRoutes(app: FastifyInstance): Promise<void> {
  if (isR2Configured()) {
    return;
  }

  ensureDir();
  app.log.warn("R2 not configured — using local disk storage under .local-storage/");

  app.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer" },
    (_request, body, done) => {
      done(null, body);
    },
  );

  app.put("/local-storage/:key", async (request, reply) => {
    const { key } = request.params as { key: string };
    const storageKey = decodeURIComponent(key);
    const path = safeKeyToPath(storageKey);
    mkdirSync(dirname(path), { recursive: true });
    const body = request.body;
    if (!Buffer.isBuffer(body)) {
      return reply.code(400).send({ error: "Expected binary body" });
    }
    writeFileSync(path, body);
    return reply.code(200).send({ ok: true });
  });

  app.get("/local-storage/:key", async (request: FastifyRequest, reply: FastifyReply) => {
    const { key } = request.params as { key: string };
    const storageKey = decodeURIComponent(key);
    const path = safeKeyToPath(storageKey);
    if (!existsSync(path)) {
      return reply.code(404).send({ error: "Not found" });
    }
    reply.header("Content-Type", "application/octet-stream");
    return reply.send(createReadStream(path));
  });
}
