import { createClerkClient, verifyToken } from "@clerk/backend";
import type { FastifyReply, FastifyRequest } from "fastify";
import { assertClerkConfigured, env } from "../config.js";
import { query } from "../db/pool.js";

export const clerkClient = createClerkClient({
  secretKey: env.CLERK_SECRET_KEY || "unused",
});

export type AppUser = {
  id: string;
  clerkUserId: string;
  email: string;
  displayName: string | null;
  createdAt: Date;
};

declare module "fastify" {
  interface FastifyRequest {
    auth?: {
      clerkUserId: string;
      user: AppUser;
    };
  }
}

async function upsertAppUser(clerkUserId: string): Promise<AppUser> {
  const clerkUser = await clerkClient.users.getUser(clerkUserId);
  const email =
    clerkUser.primaryEmailAddress?.emailAddress ??
    clerkUser.emailAddresses[0]?.emailAddress;
  if (!email) {
    throw new Error("Clerk user has no email address");
  }
  const displayName =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
    clerkUser.username ||
    null;

  const result = await query<AppUser>(
    `
      INSERT INTO users (clerk_user_id, email, display_name)
      VALUES ($1, $2, $3)
      ON CONFLICT (clerk_user_id) DO UPDATE
        SET email = EXCLUDED.email,
            display_name = COALESCE(EXCLUDED.display_name, users.display_name)
      RETURNING
        id,
        clerk_user_id AS "clerkUserId",
        email,
        display_name AS "displayName",
        created_at AS "createdAt"
    `,
    [clerkUserId, email, displayName],
  );

  const user = result.rows[0];
  if (!user) {
    throw new Error("Failed to upsert user");
  }
  return user;
}

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  try {
    assertClerkConfigured();
  } catch {
    await reply.code(503).send({ error: "Auth is not configured" });
    return;
  }

  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    await reply.code(401).send({ error: "Missing bearer token" });
    return;
  }

  const token = header.slice("Bearer ".length).trim();
  try {
    const payload = await verifyToken(token, {
      secretKey: env.CLERK_SECRET_KEY,
    });
    const clerkUserId = payload.sub;
    if (!clerkUserId) {
      await reply.code(401).send({ error: "Invalid token" });
      return;
    }
    const user = await upsertAppUser(clerkUserId);
    request.auth = { clerkUserId, user };
  } catch (error) {
    request.log.warn({ err: error }, "Auth failed");
    await reply.code(401).send({ error: "Unauthorized" });
  }
}
