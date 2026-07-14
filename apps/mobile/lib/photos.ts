import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import {
  decryptFromStorageBlob,
  encryptToStorageBlob,
  generatePhotoKey,
  unwrapPhotoKey,
  wrapPhotoKeyForRecipient,
  type DownloadUrlResponse,
  type Photo,
  type UploadUrlResponse,
} from "@photo-sharing/shared";
import { apiFetch } from "./api";

function base64ToBytes(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return globalThis.btoa(binary);
}

async function readUriAsBytes(uri: string): Promise<Uint8Array> {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return base64ToBytes(base64);
}

async function writeBytesToCache(bytes: Uint8Array, filename: string): Promise<string> {
  const directory = FileSystem.cacheDirectory;
  if (!directory) {
    throw new Error("No cache directory available");
  }
  const path = `${directory}${filename}`;
  await FileSystem.writeAsStringAsync(path, bytesToBase64(bytes), {
    encoding: FileSystem.EncodingType.Base64,
  });
  return path;
}

export async function pickPhoto(): Promise<ImagePicker.ImagePickerAsset | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error("Photo library permission is required");
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.9,
    allowsMultipleSelection: false,
  });
  if (result.canceled || !result.assets[0]) {
    return null;
  }
  return result.assets[0];
}

export async function uploadEncryptedPhoto(input: {
  token: string;
  asset: ImagePicker.ImagePickerAsset;
  privateKey: string;
  publicKey: string;
  albumId?: string | null;
}): Promise<string> {
  const originalFilename = input.asset.fileName ?? `photo-${Date.now()}.jpg`;
  const contentType = input.asset.mimeType ?? "image/jpeg";
  const plaintext = await readUriAsBytes(input.asset.uri);

  const thumb = await ImageManipulator.manipulateAsync(
    input.asset.uri,
    [{ resize: { width: 320 } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG },
  );
  const thumbBytes = await readUriAsBytes(thumb.uri);

  const photoKey = await generatePhotoKey();
  const encrypted = await encryptToStorageBlob(plaintext, photoKey);
  const encryptedThumb = await encryptToStorageBlob(thumbBytes, photoKey);
  const wrappedKey = await wrapPhotoKeyForRecipient(
    photoKey,
    input.publicKey,
    input.privateKey,
  );

  const uploadSession = await apiFetch<UploadUrlResponse>("/photos/upload-url", {
    token: input.token,
    body: {
      albumId: input.albumId ?? null,
      originalFilename,
      contentType,
      fileSize: encrypted.byteLength,
      hasThumbnail: true,
    },
  });

  const putEncrypted = async (url: string, bytes: Uint8Array) => {
    const response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer]),
    });
    if (!response.ok) {
      throw new Error(`Storage upload failed (${response.status})`);
    }
  };

  await putEncrypted(uploadSession.uploadUrl, encrypted);
  if (uploadSession.thumbnailUploadUrl) {
    await putEncrypted(uploadSession.thumbnailUploadUrl, encryptedThumb);
  }

  await apiFetch("/photos", {
    token: input.token,
    body: {
      photoId: uploadSession.photoId,
      albumId: input.albumId ?? null,
      storageKey: uploadSession.storageKey,
      thumbnailStorageKey: uploadSession.thumbnailStorageKey,
      originalFilename,
      fileSize: encrypted.byteLength,
      contentType,
      wrappedKey,
    },
  });

  return uploadSession.photoId;
}

export async function downloadAndDecryptPhoto(input: {
  token: string;
  photoId: string;
  privateKey: string;
}): Promise<{ uri: string; contentType: string; originalFilename: string }> {
  const meta = await apiFetch<DownloadUrlResponse>(
    `/photos/${input.photoId}/download-url`,
    { token: input.token },
  );
  const response = await fetch(meta.downloadUrl);
  if (!response.ok) {
    throw new Error("Failed to download encrypted photo");
  }
  const buffer = new Uint8Array(await response.arrayBuffer());
  const photoKey = await unwrapPhotoKey(meta.wrappedKey, input.privateKey);
  const plaintext = await decryptFromStorageBlob(buffer, photoKey);
  const uri = await writeBytesToCache(
    plaintext,
    `decrypt-${input.photoId}-${Date.now()}`,
  );
  return {
    uri,
    contentType: meta.contentType,
    originalFilename: meta.originalFilename,
  };
}

export async function listPhotos(token: string): Promise<Photo[]> {
  return apiFetch<Photo[]>("/photos", { token });
}
