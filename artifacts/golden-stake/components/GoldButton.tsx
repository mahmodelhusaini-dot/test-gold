import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  ViewStyle,
  TextStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";

interface GoldButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "outline" | "danger";
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export function GoldButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = "primary",
  style,
  textStyle,
}: GoldButtonProps) {
  const colors = useColors();

  function handlePress() {
    if (disabled || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }

  const bgColor =
    variant === "primary"
      ? colors.gold
      : variant === "secondary"
        ? colors.surface
        : variant === "danger"
          ? colors.destructive
          : "transparent";

  const textColor =
    variant === "primary"
      ? "#121212"
      : variant === "outline"
        ? colors.gold
        : colors.foreground;

  const borderWidth = variant === "outline" ? 1 : 0;
  const borderColor = variant === "outline" ? colors.gold : "transparent";

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.8}
      disabled={disabled || loading}
      style={[
        styles.button,
        {
          backgroundColor: bgColor,
          borderWidth,
          borderColor,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
      testID="gold-button"
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === "primary" ? "#121212" : colors.gold}
        />
      ) : (
        <Text
          style={[
            styles.text,
            { color: textColor },
            textStyle,
          ]}
        >
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  text: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.3,
  },
});
