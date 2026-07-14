import { useAuth } from "@clerk/clerk-expo";
import type { Photo } from "@photo-sharing/shared";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import { colors, minTapTarget, spacing, typography } from "../../constants/theme";
import { useCrypto } from "../../lib/cryptoContext";
import { listPhotos, pickPhoto, uploadEncryptedPhoto } from "../../lib/photos";

export default function PhotosScreen() {
  const { getToken } = useAuth();
  const { privateKey, publicKey } = useCrypto();
  const router = useRouter();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");
      const rows = await listPhotos(token);
      setPhotos(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load photos");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onUpload = async () => {
    if (!privateKey || !publicKey) return;
    setUploading(true);
    setError(null);
    try {
      const asset = await pickPhoto();
      if (!asset) return;
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");
      await uploadEncryptedPhoto({
        token,
        asset,
        privateKey,
        publicKey,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.hint}>
        Photos are encrypted on this device before upload. Not even we can view them.
      </Text>
      <PrimaryButton
        label={uploading ? "Uploading…" : "Upload photo"}
        onPress={onUpload}
        disabled={uploading}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.accent} />
      ) : (
        <FlatList
          data={photos}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>No photos yet. Upload your first one.</Text>
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.row}
              onPress={() => router.push(`/photo/${item.id}`)}
              accessibilityRole="button"
            >
              <Text style={styles.rowTitle}>{item.originalFilename}</Text>
              <Text style={styles.rowMeta}>
                {new Date(item.uploadedAt).toLocaleString()} · encrypted
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.md,
  },
  hint: {
    ...typography.body,
    color: colors.inkMuted,
  },
  list: {
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  row: {
    minHeight: minTapTarget,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
  },
  rowTitle: {
    ...typography.body,
    fontWeight: "700",
  },
  rowMeta: {
    ...typography.label,
    marginTop: 4,
  },
  empty: {
    ...typography.body,
    color: colors.inkMuted,
    marginTop: spacing.xl,
    textAlign: "center",
  },
  error: {
    ...typography.body,
    color: colors.danger,
  },
});
