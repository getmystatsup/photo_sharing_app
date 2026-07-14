import { ClerkProvider, ClerkLoaded } from "@clerk/clerk-expo";
import { tokenCache } from "@clerk/clerk-expo/token-cache";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CryptoProvider } from "../lib/cryptoContext";
import { colors, spacing, typography } from "../constants/theme";

export { ErrorBoundary } from "expo-router";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  if (!publishableKey) {
    return (
      <View style={styles.missing}>
        <Text style={styles.brand}>Cloud Photos</Text>
        <Text style={styles.body}>
          Set EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY (see .env.example), then restart Expo.
        </Text>
        <StatusBar style="dark" />
      </View>
    );
  }

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkLoaded>
        <CryptoProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.background },
              headerTintColor: colors.ink,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Screen name="(app)" options={{ headerShown: false }} />
            <Stack.Screen name="setup-keys" options={{ title: "Set up security" }} />
            <Stack.Screen name="unlock" options={{ title: "Unlock photos" }} />
            <Stack.Screen name="recovery-phrase" options={{ title: "Recovery phrase" }} />
            <Stack.Screen name="recover" options={{ title: "Recover access" }} />
            <Stack.Screen name="photo/[id]" options={{ title: "Photo" }} />
          </Stack>
        </CryptoProvider>
      </ClerkLoaded>
    </ClerkProvider>
  );
}

const styles = StyleSheet.create({
  missing: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.xl,
    justifyContent: "center",
    gap: spacing.lg,
  },
  brand: typography.brand,
  body: typography.body,
});
