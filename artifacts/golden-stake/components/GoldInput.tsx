import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";

interface GoldInputProps extends TextInputProps {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export function GoldInput({
  label,
  error,
  leftIcon,
  rightIcon,
  style,
  ...props
}: GoldInputProps) {
  const colors = useColors();

  return (
    <View style={styles.container}>
      {label ? (
        <Text style={[styles.label, { color: colors.mutedForeground }]}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.destructive : colors.border,
          },
        ]}
      >
        {leftIcon ? (
          <View style={styles.iconLeft}>{leftIcon}</View>
        ) : null}
        <TextInput
          style={[
            styles.input,
            {
              color: colors.foreground,
              paddingLeft: leftIcon ? 40 : 16,
              paddingRight: rightIcon ? 44 : 16,
            },
            style,
          ]}
          placeholderTextColor={colors.mutedForeground}
          {...props}
        />
        {rightIcon ? (
          <View style={styles.iconRight}>{rightIcon}</View>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.destructive }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "right",
  },
  inputContainer: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    height: "100%",
    textAlign: "right",
  },
  iconLeft: {
    position: "absolute",
    left: 14,
    zIndex: 1,
  },
  iconRight: {
    position: "absolute",
    right: 14,
    zIndex: 1,
  },
  error: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
  },
});
