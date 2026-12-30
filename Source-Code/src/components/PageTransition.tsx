import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSegments } from 'expo-router';

import { useTheme } from '@/theme/ThemeContext';

export function PageTransition() {
  const segments = useSegments();
  const { isDark, colors } = useTheme();
  const { width } = useWindowDimensions();
  const isFirstRender = useRef(true);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateX] = useState(() => new Animated.Value(0));
  const segmentsKey = segments.join('/');

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    opacity.setValue(0);
    translateX.setValue(width * 0.012);
    const animation = Animated.parallel([
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: isDark ? 0.09 : 0.065,
          duration: 170,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 330,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(translateX, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [segmentsKey, isDark, opacity, translateX, width]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colors.primary,
            opacity,
            transform: [{ translateX }],
          },
        ]}
      />
    </View>
  );
}
