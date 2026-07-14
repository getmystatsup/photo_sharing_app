import { useAuth } from "@clerk/clerk-expo";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../components/PrimaryButton";
import { TextField } from "../components/TextField";
import { colors, spacing, typography } from "../constants/theme";
import { useCrypto } from "../lib/cryptoContext";

export default function RecoverScreen() {
  const { isSignedIn, getToken } = useAuth();
  const { recoverWithPhrase } = useCrypto();
  const router = useRouter();
  const [phrase, setPhrase] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isSignedIn) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  const onRecover = async () => {
    if (passphrase.length < 8) {
      setError("Choose a new passphrase with at least 8 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Missing auth token");
      await recoverWithPhrase(token, phrase, passphrase);
      router.replace("/(app)/photos");
    } catch {
      setError("Recovery failed. Check your phrase and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Recover access</Text>
      <Text style={styles.body}>
        Enter your 12-word recovery phrase, then choose a new photo passphrase for this device.
      </Text>
      <TextField
        label="Recovery phrase"
        multiline
        value={phrase}
        onChangeText={setPhrase}
        style={{ minHeight: 100, textAlignVertical: "top" }}
      />
      <TextField
        label="New photo passphrase"
        secureTextEntry
        value={passphrase}
        onChangeText={setPassphrase}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton
        label={busy ? "Recovering…" : "Restore keys"}
        onPress={onRecover}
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
  },
  error: {
    ...typography.body,
    color: colors.danger,
  },
});
