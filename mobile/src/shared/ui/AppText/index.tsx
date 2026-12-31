import { Text, StyleSheet, type TextProps } from "react-native";

const FONT_FAMILIES: Record<string, string> = {
  "400": "Cairo_400Regular",
  "500": "Cairo_500Medium",
  "600": "Cairo_600SemiBold",
  "700": "Cairo_700Bold",
  "800": "Cairo_800ExtraBold",
  normal: "Cairo_400Regular",
  bold: "Cairo_700Bold",
};

export function AppText({ style, ...props }: TextProps) {
  const flattenedStyle = StyleSheet.flatten(style);
  const weight = String(flattenedStyle?.fontWeight ?? "400");

  const fontFamily =
    flattenedStyle?.fontFamily ?? FONT_FAMILIES[weight] ?? "Cairo_400Regular";

  return <Text {...props} style={[{ fontFamily }, style]} />;
}
