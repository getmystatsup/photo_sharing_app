import { useAuth } from "@clerk/clerk-expo";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import { colors, spacing, typography } from "../../constants/theme";
import { useCrypto } from "../../lib/cryptoContext";
import { downloadAndDecryptPhoto } from "../../lib/photos";

export default function PhotoDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getToken } = useAuth();
  const { privateKey } = useCrypto();
  const [uri, setUri] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!id || !privateKey) return;
      setLoading(true);
      setError(null);
      try {
        const token = await getToken();
        if (!token) throw new Error("Missing auth token");
        const result = await downloadAndDecryptPhoto({
          token,
          photoId: id,
          privateKey,
        });
        if (!cancelled) {
          setUri(result.uri);
          setFilename(result.originalFilename);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not open photo");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, privateKey, getToken]);

  return (
    <View style={styles.wrap}>
      {loading ? <ActivityIndicator size="large" color={colors.accent} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {uri ? (
        <>
          <Text style={styles.title}>{filename}</Text>
          <Text style={styles.meta}>Decrypted on this device</Text>
          <Image source={{ uri }} style={styles.image} resizeMode="contain" />
        </>
      ) : null}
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
  title: typography.title,
  meta: {
    ...typography.label,
  },
  image: {
    flex: 1,
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: 12,
  },
  error: {
    ...typography.body,
    color: colors.danger,
  },
});
