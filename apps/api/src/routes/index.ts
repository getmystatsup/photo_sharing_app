import type { FastifyInstance } from "fastify";
import {
  CommitPhotoBodySchema,
  CreateAlbumBodySchema,
  KeyBackupBodySchema,
  PutUserKeysBodySchema,
  ShareAlbumBodySchema,
  UploadUrlBodySchema,
} from "@photo-sharing/shared";
import { requireAuth } from "../auth/clerk.js";
import { env } from "../config.js";
import { query } from "../db/pool.js";
import { writeAuditLog } from "../services/audit.js";
import { userCanAccessAlbum, userCanAccessPhoto } from "../services/permissions.js";
import {
  buildStorageKey,
  createPresignedGetUrl,
  createPresignedPutUrl,
  isR2Configured,
} from "../storage/r2.js";
import { createLocalGetUrl, createLocalPutUrl } from "../storage/local.js";

async function mintPutUrl(storageKey: string, contentType: string): Promise<string> {
  if (isR2Configured()) {
    return createPresignedPutUrl(storageKey, contentType);
  }
  return createLocalPutUrl(storageKey);
}

async function mintGetUrl(storageKey: string): Promise<string> {
  if (isR2Configured()) {
    return createPresignedGetUrl(storageKey);
  }
  return createLocalGetUrl(storageKey);
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async () => ({
    ok: true,
    r2Configured: isR2Configured(),
  }));

  app.get("/me", { preHandler: requireAuth }, async (request) => {
    const user = request.auth!.user;
    return {
      id: user.id,
      clerkUserId: user.clerkUserId,
      email: user.email,
      displayName: user.displayName,
      createdAt: toIso(user.createdAt),
    };
  });

  app.get("/me/keys", { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.auth!.user.id;
    const result = await query<{
      userId: string;
      publicKey: string;
      encryptedPrivateKey: string;
      createdAt: Date;
    }>(
      `
        SELECT
          user_id AS "userId",
          public_key AS "publicKey",
          encrypted_private_key AS "encryptedPrivateKey",
          created_at AS "createdAt"
        FROM user_keys
        WHERE user_id = $1
      `,
      [userId],
    );
    const row = result.rows[0];
    if (!row) {
      return reply.code(404).send({ error: "Keys not found" });
    }
    return {
      ...row,
      createdAt: toIso(row.createdAt),
    };
  });

  app.put("/me/keys", { preHandler: requireAuth }, async (request, reply) => {
    const body = PutUserKeysBodySchema.parse(request.body);
    const userId = request.auth!.user.id;
    const result = await query(
      `
        INSERT INTO user_keys (user_id, public_key, encrypted_private_key)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id) DO UPDATE
          SET public_key = EXCLUDED.public_key,
              encrypted_private_key = EXCLUDED.encrypted_private_key,
              updated_at = now()
        RETURNING user_id
      `,
      [userId, body.publicKey, body.encryptedPrivateKey],
    );
    if (!result.rows[0]) {
      return reply.code(500).send({ error: "Failed to store keys" });
    }
    return { ok: true };
  });

  app.post("/me/key-backup", { preHandler: requireAuth }, async (request) => {
    const body = KeyBackupBodySchema.parse(request.body);
    const userId = request.auth!.user.id;
    await query(
      `
        INSERT INTO user_key_backups (user_id, encrypted_private_key_backup, recovery_salt)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id) DO UPDATE
          SET encrypted_private_key_backup = EXCLUDED.encrypted_private_key_backup,
              recovery_salt = EXCLUDED.recovery_salt,
              updated_at = now()
      `,
      [userId, body.encryptedPrivateKeyBackup, body.recoverySalt],
    );
    await writeAuditLog({
      actorUserId: userId,
      action: "key_backup_created",
      targetType: "user",
      targetId: userId,
    });
    return { ok: true };
  });

  app.get("/me/key-backup", { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.auth!.user.id;
    const result = await query<{
      encryptedPrivateKeyBackup: string;
      recoverySalt: string;
      createdAt: Date;
    }>(
      `
        SELECT
          encrypted_private_key_backup AS "encryptedPrivateKeyBackup",
          recovery_salt AS "recoverySalt",
          created_at AS "createdAt"
        FROM user_key_backups
        WHERE user_id = $1
      `,
      [userId],
    );
    const row = result.rows[0];
    if (!row) {
      return reply.code(404).send({ error: "No key backup found" });
    }
    return {
      ...row,
      createdAt: toIso(row.createdAt),
    };
  });

  app.get("/users/by-email/:email/public-key", { preHandler: requireAuth }, async (request, reply) => {
    const { email } = request.params as { email: string };
    const result = await query<{
      userId: string;
      email: string;
      displayName: string | null;
      publicKey: string;
    }>(
      `
        SELECT
          u.id AS "userId",
          u.email,
          u.display_name AS "displayName",
          k.public_key AS "publicKey"
        FROM users u
        JOIN user_keys k ON k.user_id = u.id
        WHERE lower(u.email) = lower($1)
      `,
      [email],
    );
    const row = result.rows[0];
    if (!row) {
      return reply.code(404).send({ error: "User or public key not found" });
    }
    return row;
  });

  app.get("/albums", { preHandler: requireAuth }, async (request) => {
    const userId = request.auth!.user.id;
    const result = await query<{
      id: string;
      ownerId: string;
      title: string;
      createdAt: Date;
      role: string;
    }>(
      `
        SELECT a.id, a.owner_id AS "ownerId", a.title, a.created_at AS "createdAt", 'owner' AS role
        FROM albums a
        WHERE a.owner_id = $1
        UNION ALL
        SELECT a.id, a.owner_id AS "ownerId", a.title, a.created_at AS "createdAt", s.permission AS role
        FROM albums a
        JOIN album_shares s ON s.album_id = a.id
        WHERE s.shared_with_user_id = $1
        ORDER BY "createdAt" DESC
      `,
      [userId],
    );
    return result.rows.map((row) => ({
      ...row,
      createdAt: toIso(row.createdAt),
    }));
  });

  app.post("/albums", { preHandler: requireAuth }, async (request) => {
    const body = CreateAlbumBodySchema.parse(request.body);
    const userId = request.auth!.user.id;
    const result = await query<{
      id: string;
      ownerId: string;
      title: string;
      createdAt: Date;
    }>(
      `
        INSERT INTO albums (owner_id, title)
        VALUES ($1, $2)
        RETURNING id, owner_id AS "ownerId", title, created_at AS "createdAt"
      `,
      [userId, body.title],
    );
    const album = result.rows[0]!;
    return { ...album, createdAt: toIso(album.createdAt) };
  });

  app.post("/albums/:albumId/share", { preHandler: requireAuth }, async (request, reply) => {
    const { albumId } = request.params as { albumId: string };
    const body = ShareAlbumBodySchema.parse(request.body);
    const userId = request.auth!.user.id;

    const canEdit = await userCanAccessAlbum(userId, albumId, "edit");
    const ownerCheck = await query<{ ownerId: string }>(
      `SELECT owner_id AS "ownerId" FROM albums WHERE id = $1`,
      [albumId],
    );
    if (!ownerCheck.rows[0] || ownerCheck.rows[0].ownerId !== userId) {
      if (!canEdit) {
        return reply.code(403).send({ error: "Not allowed to share this album" });
      }
    }

    const recipient = await query<{ id: string }>(
      `SELECT id FROM users WHERE lower(email) = lower($1)`,
      [body.email],
    );
    const recipientId = recipient.rows[0]?.id;
    if (!recipientId) {
      return reply.code(404).send({ error: "Recipient must already have an account" });
    }

    await query(
      `
        INSERT INTO album_shares (album_id, shared_with_user_id, permission)
        VALUES ($1, $2, $3)
        ON CONFLICT (album_id, shared_with_user_id) DO UPDATE
          SET permission = EXCLUDED.permission
      `,
      [albumId, recipientId, body.permission],
    );

    for (const photoKey of body.photoKeys) {
      await query(
        `
          INSERT INTO photo_keys (photo_id, recipient_user_id, wrapped_key)
          VALUES ($1, $2, $3)
          ON CONFLICT (photo_id, recipient_user_id) DO UPDATE
            SET wrapped_key = EXCLUDED.wrapped_key
        `,
        [photoKey.photoId, recipientId, photoKey.wrappedKey],
      );
    }

    await writeAuditLog({
      actorUserId: userId,
      action: "album_shared",
      targetType: "album",
      targetId: albumId,
      metadata: {
        sharedWithUserId: recipientId,
        permission: body.permission,
        photoKeyCount: body.photoKeys.length,
      },
    });

    return { ok: true, sharedWithUserId: recipientId };
  });

  app.post("/photos/upload-url", { preHandler: requireAuth }, async (request, reply) => {
    const body = UploadUrlBodySchema.parse(request.body);
    const userId = request.auth!.user.id;

    if (body.albumId) {
      const allowed = await userCanAccessAlbum(userId, body.albumId, "edit");
      const owner = await query<{ ownerId: string }>(
        `SELECT owner_id AS "ownerId" FROM albums WHERE id = $1`,
        [body.albumId],
      );
      const isOwner = owner.rows[0]?.ownerId === userId;
      if (!isOwner && !allowed) {
        return reply.code(403).send({ error: "Not allowed to upload to this album" });
      }
    }

    const storageKey = buildStorageKey(userId, body.originalFilename);
    const thumbnailStorageKey = body.hasThumbnail
      ? buildStorageKey(userId, `thumb-${body.originalFilename}`)
      : null;

    const insert = await query<{ id: string }>(
      `
        INSERT INTO photos (
          album_id, uploader_id, storage_key, thumbnail_storage_key,
          original_filename, file_size, content_type, committed
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, false)
        RETURNING id
      `,
      [
        body.albumId ?? null,
        userId,
        storageKey,
        thumbnailStorageKey,
        body.originalFilename,
        body.fileSize,
        "application/octet-stream",
      ],
    );
    const photoId = insert.rows[0]!.id;
    const uploadUrl = await mintPutUrl(storageKey, "application/octet-stream");
    const thumbnailUploadUrl = thumbnailStorageKey
      ? await mintPutUrl(thumbnailStorageKey, "application/octet-stream")
      : null;

    return {
      photoId,
      storageKey,
      uploadUrl,
      thumbnailStorageKey,
      thumbnailUploadUrl,
      expiresInSeconds: env.R2_PRESIGN_EXPIRES_SECONDS,
    };
  });

  app.post("/photos", { preHandler: requireAuth }, async (request, reply) => {
    const body = CommitPhotoBodySchema.parse(request.body);
    const userId = request.auth!.user.id;

    const existing = await query<{
      id: string;
      uploaderId: string;
      committed: boolean;
    }>(
      `
        SELECT id, uploader_id AS "uploaderId", committed
        FROM photos
        WHERE id = $1
      `,
      [body.photoId],
    );
    const photo = existing.rows[0];
    if (!photo || photo.uploaderId !== userId) {
      return reply.code(404).send({ error: "Photo upload session not found" });
    }

    await query(
      `
        UPDATE photos
        SET album_id = $2,
            storage_key = $3,
            thumbnail_storage_key = $4,
            original_filename = $5,
            file_size = $6,
            content_type = $7,
            committed = true,
            uploaded_at = now()
        WHERE id = $1
      `,
      [
        body.photoId,
        body.albumId ?? null,
        body.storageKey,
        body.thumbnailStorageKey ?? null,
        body.originalFilename,
        body.fileSize,
        body.contentType,
      ],
    );

    await query(
      `
        INSERT INTO photo_keys (photo_id, recipient_user_id, wrapped_key)
        VALUES ($1, $2, $3)
        ON CONFLICT (photo_id, recipient_user_id) DO UPDATE
          SET wrapped_key = EXCLUDED.wrapped_key
      `,
      [body.photoId, userId, body.wrappedKey],
    );

    await writeAuditLog({
      actorUserId: userId,
      action: "photo_uploaded",
      targetType: "photo",
      targetId: body.photoId,
      metadata: { albumId: body.albumId ?? null },
    });

    return { ok: true, photoId: body.photoId };
  });

  app.get("/photos", { preHandler: requireAuth }, async (request) => {
    const userId = request.auth!.user.id;
    const result = await query<{
      id: string;
      albumId: string | null;
      uploaderId: string;
      storageKey: string;
      thumbnailStorageKey: string | null;
      originalFilename: string;
      uploadedAt: Date;
      fileSize: string;
      contentType: string;
    }>(
      `
        SELECT DISTINCT ON (p.id)
          p.id,
          p.album_id AS "albumId",
          p.uploader_id AS "uploaderId",
          p.storage_key AS "storageKey",
          p.thumbnail_storage_key AS "thumbnailStorageKey",
          p.original_filename AS "originalFilename",
          p.uploaded_at AS "uploadedAt",
          p.file_size AS "fileSize",
          p.content_type AS "contentType"
        FROM photos p
        LEFT JOIN albums a ON a.id = p.album_id
        LEFT JOIN album_shares s ON s.album_id = p.album_id
        LEFT JOIN photo_keys pk ON pk.photo_id = p.id
        WHERE p.committed = true
          AND (
            p.uploader_id = $1
            OR a.owner_id = $1
            OR s.shared_with_user_id = $1
            OR pk.recipient_user_id = $1
          )
        ORDER BY p.id, p.uploaded_at DESC
      `,
      [userId],
    );

    return result.rows
      .map((row) => ({
        ...row,
        fileSize: Number(row.fileSize),
        uploadedAt: toIso(row.uploadedAt),
      }))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  });

  app.get("/photos/:photoId/download-url", { preHandler: requireAuth }, async (request, reply) => {
    const { photoId } = request.params as { photoId: string };
    const userId = request.auth!.user.id;

    const allowed = await userCanAccessPhoto(userId, photoId);
    if (!allowed) {
      return reply.code(403).send({ error: "Not allowed to download this photo" });
    }

    const photoResult = await query<{
      storageKey: string;
      thumbnailStorageKey: string | null;
      contentType: string;
      originalFilename: string;
    }>(
      `
        SELECT
          storage_key AS "storageKey",
          thumbnail_storage_key AS "thumbnailStorageKey",
          content_type AS "contentType",
          original_filename AS "originalFilename"
        FROM photos
        WHERE id = $1 AND committed = true
      `,
      [photoId],
    );
    const photo = photoResult.rows[0];
    if (!photo) {
      return reply.code(404).send({ error: "Photo not found" });
    }

    const keyResult = await query<{ wrappedKey: string }>(
      `
        SELECT wrapped_key AS "wrappedKey"
        FROM photo_keys
        WHERE photo_id = $1 AND recipient_user_id = $2
      `,
      [photoId, userId],
    );
    const wrappedKey = keyResult.rows[0]?.wrappedKey;
    if (!wrappedKey) {
      return reply.code(403).send({ error: "No wrapped key for this user" });
    }

    const downloadUrl = await mintGetUrl(photo.storageKey);
    const thumbnailDownloadUrl = photo.thumbnailStorageKey
      ? await mintGetUrl(photo.thumbnailStorageKey)
      : null;

    return {
      downloadUrl,
      thumbnailDownloadUrl,
      wrappedKey,
      contentType: photo.contentType,
      originalFilename: photo.originalFilename,
      expiresInSeconds: env.R2_PRESIGN_EXPIRES_SECONDS,
    };
  });

  app.get("/albums/:albumId/photos", { preHandler: requireAuth }, async (request, reply) => {
    const { albumId } = request.params as { albumId: string };
    const userId = request.auth!.user.id;
    const allowed = await userCanAccessAlbum(userId, albumId, "view");
    if (!allowed) {
      return reply.code(403).send({ error: "Not allowed to view this album" });
    }
    const result = await query<{
      id: string;
      albumId: string | null;
      uploaderId: string;
      storageKey: string;
      thumbnailStorageKey: string | null;
      originalFilename: string;
      uploadedAt: Date;
      fileSize: string;
      contentType: string;
    }>(
      `
        SELECT
          id,
          album_id AS "albumId",
          uploader_id AS "uploaderId",
          storage_key AS "storageKey",
          thumbnail_storage_key AS "thumbnailStorageKey",
          original_filename AS "originalFilename",
          uploaded_at AS "uploadedAt",
          file_size AS "fileSize",
          content_type AS "contentType"
        FROM photos
        WHERE album_id = $1 AND committed = true
        ORDER BY uploaded_at DESC
      `,
      [albumId],
    );
    return result.rows.map((row) => ({
      ...row,
      fileSize: Number(row.fileSize),
      uploadedAt: toIso(row.uploadedAt),
    }));
  });
}
