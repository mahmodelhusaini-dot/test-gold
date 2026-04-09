import React, { useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";

const { width } = Dimensions.get("window");

const GOLD = "#D4AF37";
const BG = "#121212";
const SURFACE = "#1C1C1C";

interface Slide {
  id: string;
  icon: keyof typeof Feather.glyphMap;
  titleAr: string;
  descAr: string;
  accentColor: string;
}

const SLIDES: Slide[] = [
  {
    id: "1",
    icon: "award",
    titleAr: "مرحباً بك في Golden Stake",
    descAr:
      "منصة الاستثمار الذهبي المتميزة\nاستثمر في العملات الرقمية والذهب\nبأمان وشفافية تامة",
    accentColor: GOLD,
  },
  {
    id: "2",
    icon: "trending-up",
    titleAr: "عوائد استثمارية مضمونة",
    descAr:
      "احصل على عوائد يومية ثابتة\nمن خطط تراكم الذهب والعملات الرقمية\nمع مرونة كاملة في الإدارة",
    accentColor: "#4CAF50",
  },
  {
    id: "3",
    icon: "users",
    titleAr: "برنامج الإحالة الذهبي",
    descAr:
      "ادعُ أصدقاءك واحصل على عمولة 10%\nمن أرباحهم الصافية\nابنِ فريقك وضاعف دخلك",
    accentColor: "#FF9800",
  },
  {
    id: "4",
    icon: "shield",
    titleAr: "أمان وشفافية 100%",
    descAr:
      "محفظتك محمية بأعلى معايير الأمان\nسجل كامل لجميع معاملاتك\nدعم فوري على مدار الساعة",
    accentColor: "#2196F3",
  },
];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const slide = SLIDES[currentIndex];

  async function handleFinish() {
    await AsyncStorage.setItem("onboarding_done", "true");
    router.replace("/auth/login");
  }

  function goToSlide(nextIndex: number) {
    // Fade out → change slide → fade in
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 150,
      useNativeDriver: Platform.OS !== "web",
    }).start(() => {
      setCurrentIndex(nextIndex);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: Platform.OS !== "web",
      }).start();
    });
  }

  function handleNext() {
    if (currentIndex < SLIDES.length - 1) {
      goToSlide(currentIndex + 1);
    } else {
      handleFinish();
    }
  }

  function handleSkip() {
    handleFinish();
  }

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      {/* Skip button */}
      <View style={styles.skipRow}>
        <TouchableOpacity onPress={handleSkip} style={styles.skipButton}>
          <Text style={styles.skipText}>تخطي</Text>
        </TouchableOpacity>
      </View>

      {/* Animated slide content */}
      <Animated.View style={[styles.slideWrapper, { opacity: fadeAnim }]}>
        <View
          style={[styles.iconContainer, { borderColor: slide.accentColor }]}
        >
          <View
            style={[
              styles.iconBg,
              { backgroundColor: slide.accentColor + "22" },
            ]}
          >
            <Feather name={slide.icon} size={64} color={slide.accentColor} />
          </View>
        </View>

        <Text style={[styles.title, { color: slide.accentColor }]}>
          {slide.titleAr}
        </Text>
        <Text style={styles.desc}>{slide.descAr}</Text>
      </Animated.View>

      {/* Bottom controls */}
      <View style={styles.bottom}>
        {/* Dot indicators — tappable */}
        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => i !== currentIndex && goToSlide(i)}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: i === currentIndex ? GOLD : "#444",
                    width: i === currentIndex ? 24 : 8,
                  },
                ]}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Next / Start button */}
        <TouchableOpacity
          style={[styles.nextButton, { backgroundColor: slide.accentColor }]}
          onPress={handleNext}
          activeOpacity={0.8}
        >
          <Text style={styles.nextText}>
            {currentIndex === SLIDES.length - 1 ? "ابدأ الآن" : "التالي"}
          </Text>
          <Feather
            name={currentIndex === SLIDES.length - 1 ? "check" : "arrow-left"}
            size={20}
            color="#121212"
            style={{ marginRight: 8 }}
          />
        </TouchableOpacity>

        <View style={styles.logoRow}>
          <Text style={styles.logoText}>Golden Stake</Text>
          <Text style={styles.logoSub}>منصة الاستثمار الذهبي</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  skipRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  skipButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: SURFACE,
  },
  skipText: {
    color: "#888",
    fontFamily: "Inter_400Regular",
    fontSize: 14,
  },
  slideWrapper: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    paddingVertical: 20,
    maxWidth: 480,
    alignSelf: "center",
    width: "100%",
  },
  iconContainer: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 40,
  },
  iconBg: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 36,
  },
  desc: {
    fontSize: 16,
    color: "#AAAAAA",
    textAlign: "center",
    lineHeight: 26,
    fontFamily: "Inter_400Regular",
  },
  bottom: {
    paddingHorizontal: 24,
    paddingBottom: 16,
    gap: 20,
    alignItems: "center",
    maxWidth: 480,
    alignSelf: "center",
    width: "100%",
  },
  dotsRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  nextButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 56,
    borderRadius: 28,
    width: "100%",
  },
  nextText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "#121212",
  },
  logoRow: {
    alignItems: "center",
    gap: 4,
  },
  logoText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: GOLD,
    letterSpacing: 1,
  },
  logoSub: {
    fontSize: 12,
    color: "#666",
    fontFamily: "Inter_400Regular",
  },
});
