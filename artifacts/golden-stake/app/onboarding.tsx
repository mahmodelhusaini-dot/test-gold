import React, { useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewToken,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";

const { width, height } = Dimensions.get("window");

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
  const flatListRef = useRef<FlatList>(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index != null) {
        setCurrentIndex(viewableItems[0].index);
      }
    },
  ).current;

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  async function handleFinish() {
    await AsyncStorage.setItem("onboarding_done", "true");
    router.replace("/auth/login");
  }

  function handleNext() {
    if (currentIndex < SLIDES.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1 });
    } else {
      handleFinish();
    }
  }

  function handleSkip() {
    handleFinish();
  }

  const slide = SLIDES[currentIndex];

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.skipRow}>
        <TouchableOpacity onPress={handleSkip} style={styles.skipButton}>
          <Text style={styles.skipText}>تخطي</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false },
        )}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        scrollEventThrottle={16}
        renderItem={({ item }: { item: Slide }) => (
          <View style={styles.slide}>
            <View style={[styles.iconContainer, { borderColor: item.accentColor }]}>
              <View style={[styles.iconBg, { backgroundColor: item.accentColor + "22" }]}>
                <Feather name={item.icon} size={64} color={item.accentColor} />
              </View>
            </View>

            <Text style={[styles.title, { color: item.accentColor }]}>
              {item.titleAr}
            </Text>
            <Text style={styles.desc}>{item.descAr}</Text>
          </View>
        )}
      />

      <View style={styles.bottom}>
        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <Animated.View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor: i === currentIndex ? GOLD : "#444",
                  width: i === currentIndex ? 24 : 8,
                },
              ]}
            />
          ))}
        </View>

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
  slide: {
    width,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    paddingVertical: 20,
    flex: 1,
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
