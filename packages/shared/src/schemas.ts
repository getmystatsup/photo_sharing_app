import { z } from "zod";

export const PermissionSchema = z.enum(["view", "edit"]);
export type Permission = z.infer<typeof PermissionSchema>;

export const UserSchema = z.object({
  id: z.string().uuid(),
  clerkUserId: z.string(),
  email: z.string().email(),
  displayName: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type User = z.infer<typeof UserSchema>;

export const UserKeysSchema = z.object({
  userId: z.string().uuid(),
  publicKey: z.string(),
  encryptedPrivateKey: z.string(),
  createdAt: z.string().datetime(),
});
export type UserKeys = z.infer<typeof UserKeysSchema>;

export const PutUserKeysBodySchema = z.object({
  publicKey: z.string().min(1),
  encryptedPrivateKey: z.string().min(1),
});
export type PutUserKeysBody = z.infer<typeof PutUserKeysBodySchema>;

export const KeyBackupBodySchema = z.object({
  encryptedPrivateKeyBackup: z.string().min(1),
  recoverySalt: z.string().min(1),
});
export type KeyBackupBody = z.infer<typeof KeyBackupBodySchema>;

export const AlbumSchema = z.object({
  id: z.string().uuid(),
  ownerId: z.string().uuid(),
  title: z.string(),
  createdAt: z.string().datetime(),
});
export type Album = z.infer<typeof AlbumSchema>;

export const CreateAlbumBodySchema = z.object({
  title: z.string().min(1).max(200),
});
export type CreateAlbumBody = z.infer<typeof CreateAlbumBodySchema>;

export const ShareAlbumBodySchema = z.object({
  email: z.string().email(),
  permission: PermissionSchema.default("view"),
  photoKeys: z.array(
    z.object({
      photoId: z.string().uuid(),
      wrappedKey: z.string().min(1),
    }),
  ),
});
export type ShareAlbumBody = z.infer<typeof ShareAlbumBodySchema>;

export const PhotoSchema = z.object({
  id: z.string().uuid(),
  albumId: z.string().uuid().nullable(),
  uploaderId: z.string().uuid(),
  storageKey: z.string(),
  thumbnailStorageKey: z.string().nullable(),
  originalFilename: z.string(),
  uploadedAt: z.string().datetime(),
  fileSize: z.number().int().nonnegative(),
  contentType: z.string(),
});
export type Photo = z.infer<typeof PhotoSchema>;

export const UploadUrlBodySchema = z.object({
  albumId: z.string().uuid().optional().nullable(),
  originalFilename: z.string().min(1),
  contentType: z.string().min(1),
  fileSize: z.number().int().positive(),
  hasThumbnail: z.boolean().default(false),
});
export type UploadUrlBody = z.infer<typeof UploadUrlBodySchema>;

export const UploadUrlResponseSchema = z.object({
  photoId: z.string().uuid(),
  storageKey: z.string(),
  uploadUrl: z.string().url(),
  thumbnailStorageKey: z.string().nullable(),
  thumbnailUploadUrl: z.string().url().nullable(),
  expiresInSeconds: z.number().int().positive(),
});
export type UploadUrlResponse = z.infer<typeof UploadUrlResponseSchema>;

export const CommitPhotoBodySchema = z.object({
  photoId: z.string().uuid(),
  albumId: z.string().uuid().optional().nullable(),
  storageKey: z.string().min(1),
  thumbnailStorageKey: z.string().optional().nullable(),
  originalFilename: z.string().min(1),
  fileSize: z.number().int().nonnegative(),
  contentType: z.string().min(1),
  wrappedKey: z.string().min(1),
});
export type CommitPhotoBody = z.infer<typeof CommitPhotoBodySchema>;

export const DownloadUrlResponseSchema = z.object({
  downloadUrl: z.string().url(),
  thumbnailDownloadUrl: z.string().url().nullable(),
  wrappedKey: z.string(),
  contentType: z.string(),
  originalFilename: z.string(),
  expiresInSeconds: z.number().int().positive(),
});
export type DownloadUrlResponse = z.infer<typeof DownloadUrlResponseSchema>;

export const PublicKeyResponseSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().nullable(),
  publicKey: z.string(),
});
export type PublicKeyResponse = z.infer<typeof PublicKeyResponseSchema>;

export const AuditActionSchema = z.enum([
  "album_shared",
  "album_unshared",
  "permission_changed",
  "photo_uploaded",
  "key_backup_created",
]);
export type AuditAction = z.infer<typeof AuditActionSchema>;
