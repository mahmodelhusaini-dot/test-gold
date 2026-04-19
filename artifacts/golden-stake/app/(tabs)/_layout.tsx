import { BlurView } from "expo-blur";
import { Tabs, router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { PriceTickerBar } from "@/components/PriceTickerBar";
import { useAuth } from "@/contexts/AuthContext";

function GoldHeader() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.header,
        {
          paddingTop:
            Platform.OS === "web" ? 67 : insets.top,
          backgroundColor: colors.background,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={styles.headerContent}>
        <View style={styles.logoContainer}>
          <Text style={[styles.logoText, { color: colors.gold }]}>
            Golden Stake
          </Text>
          <Text style={[styles.logoTagline, { color: colors.mutedForeground }]}>
            منصة الاستثمار الذهبي
          </Text>
        </View>
      </View>
      <PriceTickerBar />
    </View>
  );
}

export default function TabLayout() {
  const colors = useColors();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const { user, isLoading } = useAuth();
  const isAdmin = user?.isAdmin === true;

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/auth/login");
    }
  }, [user, isLoading]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: "#121212", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#D4AF37" />
      </View>
    );
  }

  if (!user) return null;

  return (
    <>
      <GoldHeader />
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.gold,
          tabBarInactiveTintColor: colors.mutedForeground,
          headerShown: false,
          tabBarStyle: {
            position: "absolute",
            backgroundColor: isIOS ? "transparent" : colors.background,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            elevation: 0,
            ...(isWeb ? { height: 84 } : {}),
          },
          tabBarBackground: () =>
            isIOS ? (
              <BlurView
                intensity={100}
                tint="dark"
                style={StyleSheet.absoluteFill}
              />
            ) : null,
          tabBarLabelStyle: {
            fontFamily: "Inter_500Medium",
            fontSize: 11,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "الرئيسية",
            tabBarIcon: ({ color }) => (
              <Feather name="home" size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="investment"
          options={{
            title: "الاستثمار",
            tabBarIcon: ({ color }) => (
              <Feather name="trending-up" size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="referral"
          options={{
            title: "الإحالة",
            tabBarIcon: ({ color }) => (
              <Feather name="users" size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="wallet"
          options={{
            title: "المحفظة",
            tabBarIcon: ({ color }) => (
              <Feather name="credit-card" size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="notifications"
          options={{
            title: "تواصل",
            tabBarIcon: ({ color }) => (
              <Feather name="message-square" size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: "الإعدادات",
            tabBarIcon: ({ color }) => (
              <Feather name="settings" size={22} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="admin"
          options={
            isAdmin
              ? {
                  title: "الإدارة",
                  tabBarIcon: ({ color }) => (
                    <Feather name="shield" size={22} color={color} />
                  ),
                  tabBarBadgeStyle: { backgroundColor: colors.gold },
                }
              : { href: null }
          }
        />
      </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1,
    zIndex: 10,
  },
  headerContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  logoContainer: {
    alignItems: "flex-end",
    flex: 1,
  },
  logoText: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  logoTagline: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
});
