import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

interface FloatingLeafProps {
  index: number;
  width: number;
  height: number;
  dark: boolean;
}

const LEAF_COUNT = 5;

export function FloatingLeaves({ dark }: { dark: boolean }) {
  const { width, height } = useWindowDimensions();

  return (
    <View pointerEvents="none" style={[styles.container, { width, height }]}>
      {Array.from({ length: LEAF_COUNT }, (_, index) => (
        <FloatingLeaf key={index} index={index} width={width} height={height} dark={dark} />
      ))}
    </View>
  );
}

function FloatingLeaf({ index, width, height, dark }: FloatingLeafProps) {
  const [translateY] = useState(() => new Animated.Value(-90));
  const [translateX] = useState(() => new Animated.Value(0));
  const [rotation] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(0));

  const left = 8 + ((index * 19 + 7) % 84);
  const duration = 16000 + index * 1700;
  const drift = 18 + (index % 3) * 12;
  const size = 19 + (index % 3) * 5;

  useEffect(() => {
    const idleDelay = index * 2300;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(idleDelay),
        Animated.parallel([
          Animated.timing(translateY, {
            toValue: height + 110,
            duration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.timing(translateX, {
              toValue: drift,
              duration: duration * 0.28,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(translateX, {
              toValue: -drift * 0.55,
              duration: duration * 0.44,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(translateX, {
              toValue: drift * 0.35,
              duration: duration * 0.28,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
          Animated.timing(rotation, {
            toValue: index % 2 === 0 ? 240 : -220,
            duration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.timing(opacity, {
              toValue: dark ? 0.16 : 0.12,
              duration: 1800,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.delay(duration - 4200),
            Animated.timing(opacity, {
              toValue: 0,
              duration: 2400,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ]),
      ])
    );

    translateY.setValue(-90);
    translateX.setValue(0);
    rotation.setValue(0);
    opacity.setValue(0);
    loop.start();

    return () => loop.stop();
  }, [dark, duration, drift, height, index, opacity, rotation, translateX, translateY]);

  return (
    <Animated.View
      style={[
        styles.leaf,
        {
          left: `${left}%`,
          width: size,
          height: size * 1.55,
          opacity,
          transform: [
            { translateX },
            { translateY },
            {
              rotate: rotation.interpolate({
                inputRange: [-220, 240],
                outputRange: ['-220deg', '240deg'],
              }),
            },
          ],
        },
      ]}
    >
      <View
        style={[
          styles.leafBody,
          {
            backgroundColor: dark ? '#4F9B70' : '#5E8868',
            borderBottomRightRadius: size * 0.18,
            borderTopLeftRadius: size * 0.92,
            borderTopRightRadius: size * 0.18,
          },
        ]}
      >
        <View
          style={[
            styles.vein,
            {
              backgroundColor: dark ? '#9CCFAF' : '#BFD8C5',
              height: size * 1.15,
            },
          ]}
        />
        <View
          style={[
            styles.veinBranch,
            styles.veinBranchTop,
            { backgroundColor: dark ? '#9CCFAF' : '#BFD8C5' },
          ]}
        />
        <View
          style={[
            styles.veinBranch,
            styles.veinBranchBottom,
            { backgroundColor: dark ? '#9CCFAF' : '#BFD8C5' },
          ]}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 1,
    overflow: 'hidden',
  },
  leaf: {
    position: 'absolute',
  },
  leafBody: {
    width: '100%',
    height: '100%',
    borderBottomLeftRadius: 8,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.12)',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 1, height: 2 },
    elevation: 1,
  },
  vein: {
    position: 'absolute',
    width: 1,
    left: '48%',
    top: '16%',
    opacity: 0.7,
  },
  veinBranch: {
    position: 'absolute',
    width: 7,
    height: 1,
    opacity: 0.55,
  },
  veinBranchTop: {
    top: '35%',
    left: '48%',
    transform: [{ rotate: '-32deg' }],
  },
  veinBranchBottom: {
    top: '58%',
    left: '22%',
    transform: [{ rotate: '28deg' }],
  },
});
