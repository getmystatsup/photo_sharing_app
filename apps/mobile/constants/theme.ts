/**
 * High-contrast, older-user-friendly tokens.
 * Avoids purple/indigo AI-default palettes.
 */
export const colors = {
  background: "#F3EFE7",
  backgroundAlt: "#E7E1D5",
  surface: "#FFFCF7",
  ink: "#1A2B3C",
  inkMuted: "#4A5A6A",
  accent: "#0F6B5C",
  accentPressed: "#0B5246",
  danger: "#9B2C2C",
  border: "#C9C0B2",
  lock: "#0F6B5C",
  white: "#FFFFFF",
};

export const spacing = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const typography = {
  brand: {
    fontSize: 40,
    fontWeight: "700" as const,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  title: {
    fontSize: 28,
    fontWeight: "700" as const,
    color: colors.ink,
  },
  body: {
    fontSize: 18,
    fontWeight: "400" as const,
    lineHeight: 28,
    color: colors.ink,
  },
  label: {
    fontSize: 16,
    fontWeight: "600" as const,
    color: colors.inkMuted,
  },
  button: {
    fontSize: 20,
    fontWeight: "700" as const,
    color: colors.white,
  },
};

export const hitSlop = { top: 12, bottom: 12, left: 12, right: 12 };

export const minTapTarget = 52;
