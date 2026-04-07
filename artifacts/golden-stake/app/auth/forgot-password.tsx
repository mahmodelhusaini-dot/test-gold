import React, { useState } from "react";
import {
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { GoldButton } from "@/components/GoldButton";

export default function ForgotPasswordScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [showModal, setShowModal] = useState(true);

  function openWhatsApp() {
    Linking.openURL("https://wa.me/1234567890?text=مرحباً، أريد استعادة كلمة المرور الخاصة بحسابي في Golden Stake");
  }

  function openTelegram() {
    Linking.openURL("https://t.me/goldenstake_support");
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowModal(false);
          router.back();
        }}
      >
        <View style={styles.overlay}>
          <View
            style={[
              styles.modal,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.iconContainer}>
              <Feather name="lock" size={40} color={colors.gold} />
            </View>

            <Text style={[styles.title, { color: colors.foreground }]}>
              استعادة كلمة المرور
            </Text>

            <Text style={[styles.message, { color: colors.mutedForeground }]}>
              لاستعادة كلمة المرور، تواصل مع فريق الدعم عبر إحدى القنوات التالية
            </Text>

            <View style={styles.buttons}>
              <GoldButton
                title="واتساب"
                onPress={openWhatsApp}
                style={{ backgroundColor: "#25D366" }}
                textStyle={{ color: "#ffffff" }}
              />

              <GoldButton
                title="تيليجرام"
                onPress={openTelegram}
                style={{ backgroundColor: "#0088cc" }}
                textStyle={{ color: "#ffffff" }}
              />

              <GoldButton
                title="العودة"
                onPress={() => {
                  setShowModal(false);
                  router.back();
                }}
                variant="outline"
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  modal: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    gap: 20,
    alignItems: "center",
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(212, 175, 55, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  message: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  buttons: {
    width: "100%",
    gap: 12,
  },
});
