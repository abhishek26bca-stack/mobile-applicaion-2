import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';

import { useTheme } from '@/theme/ThemeContext';
import { FloatingLeaves } from '@/components/FloatingLeaves';

const LEAF_GROW_DURATION = 1150;
const TITLE_DURATION = 700;
const HOLD_DURATION = 650;
const EXIT_DURATION = 750;

export function WelcomeScreen({ children }: { children: React.ReactNode }) {
  const { isDark } = useTheme();
  const [visible, setVisible] = useState(true);
  const [gateOpacity] = useState(() => new Animated.Value(1));
  const [leafOpacity] = useState(() => new Animated.Value(0));
  const [leafScale] = useState(() => new Animated.Value(0.25));
  const [leafTranslateY] = useState(() => new Animated.Value(180));
  const [titleOpacity] = useState(() => new Animated.Value(0));
  const [titleTranslateY] = useState(() => new Animated.Value(24));

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(leafOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.parallel([
          Animated.timing(leafScale, {
            toValue: 1,
            duration: LEAF_GROW_DURATION,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(leafTranslateY, {
            toValue: 0,
            duration: LEAF_GROW_DURATION,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.delay(180),
      Animated.parallel([
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: TITLE_DURATION,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(titleTranslateY, {
          toValue: 0,
          duration: TITLE_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(HOLD_DURATION),
      Animated.parallel([
        Animated.timing(leafOpacity, {
          toValue: 0,
          duration: EXIT_DURATION,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(leafScale, {
          toValue: 0.72,
          duration: EXIT_DURATION,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(titleTranslateY, {
          toValue: -28,
          duration: EXIT_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(titleOpacity, {
          toValue: 0,
          duration: EXIT_DURATION,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(gateOpacity, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    animation.start(({ finished }) => {
      if (finished) setVisible(false);
    });
    return () => animation.stop();
  }, [gateOpacity, leafOpacity, leafScale, leafTranslateY, titleOpacity, titleTranslateY]);

  return (
    <View style={styles.root}>
      <View style={styles.appLayer}>{children}</View>
      <FloatingLeaves dark={isDark} />
      {visible ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.overlay,
            {
              backgroundColor: isDark ? '#0E1712' : '#F5F8F4',
              opacity: gateOpacity,
            },
          ]}
        >
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <View style={styles.content}>
            <View style={styles.artwork}>
              <Animated.View
                style={[
                  styles.leafWrap,
                  {
                    opacity: leafOpacity,
                    transform: [
                      { translateY: leafTranslateY },
                      { scale: leafScale },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    styles.stem,
                    { backgroundColor: isDark ? '#93E2B4' : '#2F6B4F' },
                  ]}
                />
                <Ionicons
                  name="leaf"
                  size={116}
                  color={isDark ? '#93E2B4' : '#2F6B4F'}
                  style={styles.leaf}
                />
                <View
                  style={[
                    styles.vein,
                    {
                      backgroundColor: isDark ? '#0E1712' : '#F5F8F4',
                    },
                  ]}
                />
              </Animated.View>
              <Animated.View
                style={[
                  styles.titleWrap,
                  {
                    opacity: titleOpacity,
                    transform: [{ translateY: titleTranslateY }],
                  },
                ]}
              >
                <Text
                  style={[
                    styles.title,
                    { color: isDark ? '#ECF4EE' : '#1F4D37' },
                  ]}
                >
                  Native Plant Finder
                </Text>
                <View
                  style={[
                    styles.titleRule,
                    { backgroundColor: isDark ? '#93E2B4' : '#2F6B4F' },
                  ]}
                />
              </Animated.View>
            </View>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  appLayer: {
    flex: 1,
    zIndex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artwork: {
    alignItems: 'center',
    width: '100%',
  },
  leafWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaf: {
    transform: [{ rotate: '-22deg' }],
  },
  stem: {
    position: 'absolute',
    width: 3,
    height: 94,
    borderRadius: 2,
    bottom: -18,
  },
  vein: {
    position: 'absolute',
    width: 2,
    height: 78,
    borderRadius: 2,
    transform: [{ rotate: '-22deg' }, { translateY: 8 }],
  },
  titleWrap: {
    alignItems: 'center',
    marginTop: 28,
  },
  title: {
    fontSize: 29,
    fontWeight: '700',
    letterSpacing: 0.35,
  },
  titleRule: {
    width: 46,
    height: 2,
    borderRadius: 2,
    marginTop: 14,
  },
});
