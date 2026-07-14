import { useAuth, useUser } from "@clerk/clerk-expo";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import { colors, spacing, typography } from "../../constants/theme";
import { useCrypto } from "../../lib/cryptoContext";
import { API_URL } from "../../lib/api";

export default function SettingsScreen() {
  const { signOut } = useAuth();
  const { user } = useUser();
  const { clearLocalKeys, enrollRecoveryBackup, privateKey } = useCrypto();
  const { getToken } = useAuth();
  const router = useRouter();

  const onSignOut = async () => {
    await clearLocalKeys();
    await signOut();
    router.replace("/(auth)/sign-in");
  };

  const onNewRecoveryPhrase = async () => {
    if (!privateKey) return;
    const token = await getToken();
    if (!token) return;
    const phrase = await enrollRecoveryBackup(token, privateKey);
    router.push({ pathname: "/recovery-phrase", params: { phrase } });
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.brand}>Cloud Photos</Text>
      <Text style={styles.body}>Signed in as {user?.primaryEmailAddress?.emailAddress}</Text>

      <View style={styles.card}>
        <Text style={styles.section}>Security</Text>
        <Text style={styles.body}>
          Your photos are end-to-end encrypted. They are encrypted on your device before upload.
          Our servers store only unreadable ciphertext and wrapped keys. Not even we can view your
          photos.
        </Text>
      </View>

      <PrimaryButton label="Create new recovery phrase" onPress={onNewRecoveryPhrase} />
      <PrimaryButton label="Recover with phrase" variant="secondary" onPress={() => router.push("/recover")} />
      <Text style={styles.meta}>API: {API_URL}</Text>
      <PrimaryButton label="Sign out" variant="danger" onPress={onSignOut} />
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
  brand: typography.brand,
  section: typography.title,
  body: typography.body,
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  meta: {
    ...typography.label,
  },
});
