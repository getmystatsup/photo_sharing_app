import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { env, isR2Configured } from "../config.js";

let client: S3Client | null = null;

function getClient(): S3Client {
  if (!isR2Configured()) {
    throw new Error("R2 is not configured");
  }
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: env.R2_ENDPOINT,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return client;
}

export function buildStorageKey(userId: string, filename: string): string {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return `users/${userId}/${randomUUID()}-${safeName}`;
}

export async function createPresignedPutUrl(
  storageKey: string,
  contentType: string,
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET,
    Key: storageKey,
    ContentType: contentType,
  });
  return getSignedUrl(getClient(), command, {
    expiresIn: env.R2_PRESIGN_EXPIRES_SECONDS,
  });
}

export async function createPresignedGetUrl(storageKey: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET,
    Key: storageKey,
  });
  return getSignedUrl(getClient(), command, {
    expiresIn: env.R2_PRESIGN_EXPIRES_SECONDS,
  });
}

export { isR2Configured };
