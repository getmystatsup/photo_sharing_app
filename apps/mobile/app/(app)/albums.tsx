import { useAuth } from "@clerk/clerk-expo";
import type { Album, Photo, PublicKeyResponse } from "@photo-sharing/shared";
import { unwrapPhotoKey, wrapPhotoKeyForRecipient } from "@photo-sharing/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import { TextField } from "../../components/TextField";
import { colors, spacing, typography } from "../../constants/theme";
import { apiFetch } from "../../lib/api";
import { useCrypto } from "../../lib/cryptoContext";

type AlbumRow = Album & { role: string };

export default function AlbumsScreen() {
  const { getToken } = useAuth();
  const { privateKey } = useCrypto();
  const [albums, setAlbums] = useState<AlbumRow[]>([]);
  const [title, setTitle] = useState("");
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [shareEmail, setShareEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");
      const rows = await apiFetch<AlbumRow[]>("/albums", { token });
      setAlbums(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load albums");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const createAlbum = async () => {
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");
      await apiFetch("/albums", { token, body: { title: title.trim() } });
      setTitle("");
      setMessage("Album created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create album");
    } finally {
      setBusy(false);
    }
  };

  const shareAlbum = async () => {
    if (!selectedAlbumId || !shareEmail.trim() || !privateKey) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");

      const recipient = await apiFetch<PublicKeyResponse>(
        `/users/by-email/${encodeURIComponent(shareEmail.trim())}/public-key`,
        { token },
      );
      const photos = await apiFetch<Photo[]>(`/albums/${selectedAlbumId}/photos`, {
        token,
      });

      const photoKeys = [];
      for (const photo of photos) {
        const download = await apiFetch<{ wrappedKey: string }>(
          `/photos/${photo.id}/download-url`,
          { token },
        );
        const photoKey = await unwrapPhotoKey(download.wrappedKey, privateKey);
        const wrappedForRecipient = await wrapPhotoKeyForRecipient(
          photoKey,
          recipient.publicKey,
          privateKey,
        );
        photoKeys.push({ photoId: photo.id, wrappedKey: wrappedForRecipient });
      }

      await apiFetch(`/albums/${selectedAlbumId}/share`, {
        token,
        body: {
          email: shareEmail.trim(),
          permission: "view",
          photoKeys,
        },
      });
      setMessage(`Shared with ${shareEmail.trim()}. Encrypted keys were wrapped for them.`);
      setShareEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share album");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.hint}>
        Create an album, then share it with a friend who already has an account. Sharing never
        re-uploads the photos — only encrypted keys are added.
      </Text>
      <TextField label="New album name" value={title} onChangeText={setTitle} />
      <PrimaryButton
        label={busy ? "Working…" : "Create album"}
        onPress={createAlbum}
        disabled={busy}
      />

      {loading ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <FlatList
          data={albums}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: spacing.sm }}
          ListEmptyComponent={<Text style={styles.empty}>No albums yet.</Text>}
          renderItem={({ item }) => (
            <PrimaryButton
              variant={selectedAlbumId === item.id ? "primary" : "secondary"}
              label={`${item.title} (${item.role})`}
              onPress={() => setSelectedAlbumId(item.id)}
            />
          )}
        />
      )}

      {selectedAlbumId ? (
        <View style={styles.shareBox}>
          <Text style={styles.section}>Share selected album</Text>
          <TextField
            label="Friend's email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={shareEmail}
            onChangeText={setShareEmail}
          />
          <PrimaryButton
            label={busy ? "Sharing…" : "Share album"}
            onPress={shareAlbum}
            disabled={busy}
          />
        </View>
      ) : null}

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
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
  empty: {
    ...typography.body,
    color: colors.inkMuted,
    textAlign: "center",
    marginTop: spacing.lg,
  },
  shareBox: {
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 2,
    borderTopColor: colors.border,
  },
  section: typography.title,
  message: {
    ...typography.body,
    color: colors.accent,
  },
  error: {
    ...typography.body,
    color: colors.danger,
  },
});
