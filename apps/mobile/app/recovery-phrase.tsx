import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../components/PrimaryButton";
import { colors, spacing, typography } from "../constants/theme";

export default function RecoveryPhraseScreen() {
  const { phrase } = useLocalSearchParams<{ phrase?: string }>();
  const router = useRouter();
  const words = (phrase ?? "").split(" ").filter(Boolean);

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Save your recovery phrase</Text>
      <Text style={styles.body}>
        Write these 12 words down and store them somewhere safe. If you forget your photo
        passphrase, this is the only way to restore access. We cannot recover it for you.
      </Text>
      <View style={styles.card}>
        <Text style={styles.phrase}>{words.join("  ")}</Text>
      </View>
      <PrimaryButton
        label="I saved my phrase"
        onPress={() => router.replace("/(app)/photos")}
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
  card: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.lg,
  },
  phrase: {
    ...typography.body,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
});
