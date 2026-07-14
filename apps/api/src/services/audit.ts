import type { AuditAction } from "@photo-sharing/shared";
import { query } from "../db/pool.js";

export async function writeAuditLog(input: {
  actorUserId: string | null;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await query(
    `
      INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, metadata)
      VALUES ($1, $2, $3, $4, $5::jsonb)
    `,
    [
      input.actorUserId,
      input.action,
      input.targetType ?? null,
      input.targetId ?? null,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
}
