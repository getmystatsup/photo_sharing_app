import { query } from "../db/pool.js";

export async function userCanAccessAlbum(
  userId: string,
  albumId: string,
  required: "view" | "edit" = "view",
): Promise<boolean> {
  const result = await query<{ allowed: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1 FROM albums a
        WHERE a.id = $1 AND a.owner_id = $2
        UNION ALL
        SELECT 1 FROM album_shares s
        WHERE s.album_id = $1
          AND s.shared_with_user_id = $2
          AND (
            $3 = 'view'
            OR s.permission = 'edit'
          )
      ) AS allowed
    `,
    [albumId, userId, required],
  );
  return Boolean(result.rows[0]?.allowed);
}

export async function userCanAccessPhoto(
  userId: string,
  photoId: string,
): Promise<boolean> {
  const result = await query<{ allowed: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1 FROM photos p
        WHERE p.id = $1 AND p.uploader_id = $2 AND p.committed = true
        UNION ALL
        SELECT 1
        FROM photos p
        JOIN albums a ON a.id = p.album_id
        WHERE p.id = $1 AND a.owner_id = $2 AND p.committed = true
        UNION ALL
        SELECT 1
        FROM photos p
        JOIN album_shares s ON s.album_id = p.album_id
        WHERE p.id = $1
          AND s.shared_with_user_id = $2
          AND p.committed = true
        UNION ALL
        SELECT 1
        FROM photo_keys pk
        WHERE pk.photo_id = $1 AND pk.recipient_user_id = $2
      ) AS allowed
    `,
    [photoId, userId],
  );
  return Boolean(result.rows[0]?.allowed);
}
