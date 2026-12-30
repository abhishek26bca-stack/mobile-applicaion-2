import { useState } from 'react';
import {
  Image,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { PLANT_LOCAL_IMAGES } from '@/data/plant-images';
import { radius } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

export function resolvePlantImageSource(
  plantId: string | undefined,
  imageUrl: string | null | undefined
): ImageSourcePropType | null {
  if (plantId && PLANT_LOCAL_IMAGES[plantId]) {
    return PLANT_LOCAL_IMAGES[plantId];
  }
  if (imageUrl && imageUrl.trim()) {
    return { uri: imageUrl.trim() };
  }
  return null;
}

function getSourceKey(source: ImageSourcePropType | null): string {
  if (!source) return 'none';
  if (typeof source === 'number') return `local:${source}`;
  if (Array.isArray(source)) return `array:${source.length}`;
  if (typeof source === 'object' && 'uri' in source) {
    return `uri:${(source as { uri?: string }).uri ?? 'unknown'}`;
  }
  return 'source';
}

export function PlantImage({
  plantId,
  imageUrl,
  style,
  borderRadius = radius.md,
  iconSize = 30,
  accessibilityLabel,
}: {
  plantId?: string;
  imageUrl?: string | null;
  style?: StyleProp<ImageStyle>;
  borderRadius?: number;
  iconSize?: number;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const source = resolvePlantImageSource(plantId, imageUrl);
  const sourceKey = getSourceKey(source);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  if (!source || failedKey === sourceKey) {
    return (
      <View
        style={[
          styles.fallback,
          { backgroundColor: colors.primarySoft, borderRadius },
          style,
        ]}
        accessibilityLabel={accessibilityLabel}
      >
        <Ionicons name="leaf" size={iconSize} color={colors.primary} />
      </View>
    );
  }

  return (
    <Image
      source={source}
      style={[style, { borderRadius }]}
      resizeMode="cover"
      onError={() => setFailedKey(sourceKey)}
      accessibilityLabel={accessibilityLabel}
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
