import { useAuth } from "@clerk/clerk-expo";
import { Redirect, Tabs } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { colors, typography } from "../../constants/theme";
import { useCrypto } from "../../lib/cryptoContext";

export default function AppLayout() {
  const { isSignedIn, getToken } = useAuth();
  const { refresh, ready, publicKey, hasLocalPrivateKey } = useCrypto();
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isSignedIn) {
        setChecking(false);
        return;
      }
      try {
        const token = await getToken();
        if (!token) throw new Error("Missing auth token");
        await refresh(token);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load account");
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, getToken, refresh]);

  if (!isSignedIn) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  if (checking || !ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  if (!publicKey) {
    return <Redirect href="/setup-keys" />;
  }

  if (!hasLocalPrivateKey) {
    return <Redirect href="/unlock" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.ink,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 14, fontWeight: "700" },
      }}
    >
      <Tabs.Screen name="photos" options={{ title: "Photos" }} />
      <Tabs.Screen name="albums" options={{ title: "Albums" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
    padding: 24,
  },
  error: {
    ...typography.body,
    color: colors.danger,
    textAlign: "center",
  },
});
