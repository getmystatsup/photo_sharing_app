import { useAuth } from "@clerk/clerk-expo";
import { Link, Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { colors, spacing, typography } from "../constants/theme";
import { useCrypto } from "../lib/cryptoContext";

export default function UnlockScreen() {
  const { isSignedIn, getToken } = useAuth();
  const { unlockWithPassphrase, hasLocalPrivateKey } = useCrypto();
  const router = useRouter();
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isSignedIn) {
    return <Redirect href="/(auth)/sign-in" />;
  }
  if (hasLocalPrivateKey) {
    return <Redirect href="/(app)/photos" />;
  }

  const onUnlock = async () => {
    setBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");
      await unlockWithPassphrase(token, passphrase);
      router.replace("/(app)/photos");
    } catch {
      setError("Could not unlock. Check your photo passphrase.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Unlock your photos</Text>
      <Text style={styles.body}>
        Enter the photo passphrase you chose when you set up encryption on this account.
      </Text>
      <TextField
        label="Photo passphrase"
        secureTextEntry
        value={passphrase}
        onChangeText={setPassphrase}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton label={busy ? "Unlocking…" : "Unlock"} onPress={onUnlock} disabled={busy} />
      <Link href="/recover" style={styles.link}>
        Use recovery phrase instead
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: typography.title,
  body: {
    ...typography.body,
    color: colors.inkMuted,
  },
  error: {
    ...typography.body,
    color: colors.danger,
  },
  link: {
    ...typography.body,
    color: colors.accent,
    fontWeight: "700",
    textAlign: "center",
    marginTop: spacing.md,
  },
});
