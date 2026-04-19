import { BlurView } from "expo-blur";
import { Tabs, router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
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
import { UnreadProvider, useUnread } from "@/contexts/UnreadContext";

const HEADER_CONTENT_HEIGHT = 56;
const TICKER_HEIGHT = 36;
const TOTAL_HEADER_HEIGHT = HEADER_CONTENT_HEIGHT + TICKER_HEIGHT;

function GoldHeader() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(0)).current;
  const lastScrollY = useRef(0);
  const topPad = Platform.OS === "web" ? 0 : insets.top;

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const handleScroll = () => {
      const currentY = (window as Window).scrollY;
      const diff = currentY - lastScrollY.current;

      if (diff > 4 && currentY > TOTAL_HEADER_HEIGHT) {
        Animated.timing(translateY, {
          toValue: -(TOTAL_HEADER_HEIGHT + topPad),
          duration: 220,
          useNativeDriver: true,
        }).start();
      } else if (diff < -4) {
        Animated.timing(translateY, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }).start();
      }
      lastScrollY.current = currentY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <Animated.View
      style={[
        styles.header,
        {
          paddingTop: topPad,
          backgroundColor: colors.background,
          borderBottomColor: colors.border,
          transform: [{ translateY }],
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
    </Animated.View>
  );
}

function TabScreens() {
  const colors = useColors();
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  const { user } = useAuth();
  const isAdmin = user?.isAdmin === true;
  const { unreadCount } = useUnread();

  return (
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
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: "#E53E3E",
            color: "#FFFFFF",
            fontSize: 10,
            fontFamily: "Inter_700Bold",
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            lineHeight: 18,
          },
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
  );
}

export default function TabLayout() {
  const { user, isLoading } = useAuth();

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
    <UnreadProvider>
      <GoldHeader />
      <TabScreens />
    </UnreadProvider>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1,
    zIndex: 100,
    position: "relative",
  },
  headerContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 8,
    height: 56,
  },
  logoContainer: {
    alignItems: "flex-end",
    flex: 1,
  },
  logoText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  logoTagline: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
});
