import { Pressable, StyleSheet, Text, type PressableProps } from "react-native";
import { colors, minTapTarget, typography } from "../constants/theme";

type Props = PressableProps & {
  label: string;
  variant?: "primary" | "secondary" | "danger";
};

export function PrimaryButton({ label, variant = "primary", style, disabled, ...rest }: Props) {
  const backgroundColor =
    variant === "secondary"
      ? colors.surface
      : variant === "danger"
        ? colors.danger
        : colors.accent;
  const textColor = variant === "secondary" ? colors.ink : colors.white;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={(state) => [
        styles.button,
        {
          backgroundColor,
          opacity: disabled ? 0.5 : state.pressed ? 0.85 : 1,
          borderWidth: variant === "secondary" ? 2 : 0,
          borderColor: colors.border,
        },
        typeof style === "function" ? style(state) : style,
      ]}
      {...rest}
    >
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: minTapTarget,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  label: {
    ...typography.button,
  },
});
