import { useAuth } from "@clerk/clerk-expo";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { colors, spacing, typography } from "../constants/theme";
import { useCrypto } from "../lib/cryptoContext";

export default function SetupKeysScreen() {
  const { isSignedIn, getToken } = useAuth();
  const { setupKeys, publicKey, hasLocalPrivateKey } = useCrypto();
  const router = useRouter();
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isSignedIn) {
    return <Redirect href="/(auth)/sign-in" />;
  }
  if (publicKey && hasLocalPrivateKey) {
    return <Redirect href="/(app)/photos" />;
  }

  const onCreate = async () => {
    if (passphrase.length < 8) {
      setError("Use at least 8 characters for your photo passphrase.");
      return;
    }
    if (passphrase !== confirm) {
      setError("Passphrases do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");
      const { recoveryPhrase } = await setupKeys(token, passphrase);
      router.replace({
        pathname: "/recovery-phrase",
        params: { phrase: recoveryPhrase },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not set up keys");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Protect your photos</Text>
      <Text style={styles.body}>
        Choose a photo passphrase. This is separate from your login password and unlocks
        encryption keys stored only in encrypted form on our servers.
      </Text>
      <TextField
        label="Photo passphrase"
        secureTextEntry
        value={passphrase}
        onChangeText={setPassphrase}
      />
      <TextField
        label="Confirm passphrase"
        secureTextEntry
        value={confirm}
        onChangeText={setConfirm}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton
        label={busy ? "Creating keys…" : "Create encryption keys"}
        onPress={onCreate}
        disabled={busy}
      />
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
    marginBottom: spacing.sm,
  },
  error: {
    ...typography.body,
    color: colors.danger,
  },
});
