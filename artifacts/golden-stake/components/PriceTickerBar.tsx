import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  StyleSheet,
  Text,
  View,
  Platform,
} from "react-native";
import { useColors } from "@/hooks/useColors";

interface PriceItem {
  symbol: string;
  price: number;
  change: number;
}

const FALLBACK_PRICES: PriceItem[] = [
  { symbol: "BTC", price: 67850, change: 1.24 },
  { symbol: "ETH", price: 3512, change: -0.87 },
  { symbol: "USDT", price: 1.0, change: 0.01 },
  { symbol: "GOLD", price: 2350, change: 0.45 },
];

const ITEM_WIDTH = 140;
const SCROLL_SPEED = 40;

export function PriceTickerBar() {
  const colors = useColors();
  const [prices, setPrices] = useState<PriceItem[]>(FALLBACK_PRICES);
  const translateX = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    fetchPrices();
    const interval = setInterval(fetchPrices, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    startMarquee();
    return () => animRef.current?.stop();
  }, [prices]);

  function startMarquee() {
    animRef.current?.stop();
    const totalWidth = prices.length * ITEM_WIDTH;
    translateX.setValue(0);
    animRef.current = Animated.loop(
      Animated.timing(translateX, {
        toValue: -totalWidth,
        duration: (totalWidth / SCROLL_SPEED) * 1000,
        useNativeDriver: true,
      })
    );
    animRef.current.start();
  }

  async function fetchPrices() {
    try {
      const response = await fetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether,pax-gold&vs_currencies=usd&include_24hr_change=true",
        { headers: { Accept: "application/json" } },
      );
      if (!response.ok) return;
      const data = (await response.json()) as Record<
        string,
        { usd: number; usd_24h_change: number }
      >;
      setPrices([
        {
          symbol: "BTC",
          price: data.bitcoin?.usd || FALLBACK_PRICES[0].price,
          change: data.bitcoin?.usd_24h_change || FALLBACK_PRICES[0].change,
        },
        {
          symbol: "ETH",
          price: data.ethereum?.usd || FALLBACK_PRICES[1].price,
          change: data.ethereum?.usd_24h_change || FALLBACK_PRICES[1].change,
        },
        {
          symbol: "USDT",
          price: data.tether?.usd || FALLBACK_PRICES[2].price,
          change: data.tether?.usd_24h_change || FALLBACK_PRICES[2].change,
        },
        {
          symbol: "GOLD",
          price: data["pax-gold"]?.usd || FALLBACK_PRICES[3].price,
          change: data["pax-gold"]?.usd_24h_change || FALLBACK_PRICES[3].change,
        },
      ]);
    } catch {}
  }

  const doubled = [...prices, ...prices];

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surfaceHigh, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.overflow}>
        <Animated.View
          style={[styles.track, { transform: [{ translateX }] }]}
        >
          {doubled.map((item, idx) => (
            <View key={idx} style={styles.priceItem}>
              <Text style={[styles.symbol, { color: colors.gold }]}>
                {item.symbol}
              </Text>
              <Text style={[styles.price, { color: colors.foreground }]}>
                $
                {item.price >= 1000
                  ? item.price.toLocaleString("en", { maximumFractionDigits: 0 })
                  : item.price.toFixed(2)}
              </Text>
              <Text
                style={[
                  styles.change,
                  {
                    color: item.change >= 0 ? colors.success : colors.destructive,
                  },
                ]}
              >
                {item.change >= 0 ? "+" : ""}
                {item.change.toFixed(2)}%
              </Text>
            </View>
          ))}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 36,
    borderBottomWidth: 1,
    justifyContent: "center",
    overflow: "hidden",
  },
  overflow: {
    overflow: "hidden",
    height: 36,
    justifyContent: "center",
  },
  track: {
    flexDirection: "row",
    alignItems: "center",
  },
  priceItem: {
    flexDirection: "row",
    alignItems: "center",
    width: 140,
    gap: 6,
    paddingHorizontal: 8,
  },
  symbol: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  price: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  change: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
});
