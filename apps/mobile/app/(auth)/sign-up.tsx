import { useSignUp } from "@clerk/clerk-expo";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import { TextField } from "../../components/TextField";
import { colors, spacing, typography } from "../../constants/theme";

export default function SignUpScreen() {
  const { isLoaded, signUp, setActive } = useSignUp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pendingVerification, setPendingVerification] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSignUp = async () => {
    if (!isLoaded) return;
    setBusy(true);
    setError(null);
    try {
      await signUp.create({
        emailAddress: email.trim(),
        password,
      });
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setPendingVerification(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setBusy(false);
    }
  };

  const onVerify = async () => {
    if (!isLoaded) return;
    setBusy(true);
    setError(null);
    try {
      const result = await signUp.attemptEmailAddressVerification({ code });
      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        router.replace("/setup-keys");
      } else {
        setError("Verification incomplete. Check your code and try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify email");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.wrap}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text style={styles.brand}>Cloud Photos</Text>
      <Text style={styles.sub}>Create an account to start uploading encrypted photos.</Text>
      <View style={styles.form}>
        {!pendingVerification ? (
          <>
            <TextField
              label="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextField
              label="Password"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <PrimaryButton
              label={busy ? "Creating…" : "Create account"}
              onPress={onSignUp}
              disabled={busy}
            />
          </>
        ) : (
          <>
            <Text style={styles.sub}>Enter the code we emailed you.</Text>
            <TextField label="Verification code" value={code} onChangeText={setCode} />
            <PrimaryButton
              label={busy ? "Verifying…" : "Verify email"}
              onPress={onVerify}
              disabled={busy}
            />
          </>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      <Link href="/(auth)/sign-in" style={styles.link}>
        Already have an account? Sign in
      </Link>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.xl,
    justifyContent: "center",
    gap: spacing.lg,
  },
  brand: typography.brand,
  sub: {
    ...typography.body,
    color: colors.inkMuted,
  },
  form: {
    gap: spacing.md,
  },
  error: {
    ...typography.body,
    color: colors.danger,
  },
  link: {
    ...typography.body,
    color: colors.accent,
    textAlign: "center",
    fontWeight: "700",
  },
});
