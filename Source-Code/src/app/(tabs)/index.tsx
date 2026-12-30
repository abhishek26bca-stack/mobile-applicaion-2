import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { PlantCard } from '@/components/plants/PlantCard';
import { sunlightIconName } from '@/components/plants/sunlight';
import { AppHeader } from '@/components/ui/AppHeader';
import { TextField } from '@/components/ui/TextField';
import { radius, spacing } from '@/constants/theme';
import { FEATURED_CURATED_PLANT_IDS } from '@/data/curated-plants';
import { setFavoriteLocal } from '@/db/repositories/favorites-repository';
import {
  getPlantsByIdsLocal,
  getSunlightCountsLocal,
} from '@/db/repositories/plants-repository';
import { useLocalUser } from '@/hooks/useLocalUser';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import {
  clearRecentlyViewed,
  getRecentlyViewedIds,
  subscribeToRecentlyViewed,
} from '@/services/recently-viewed';
import { useSync } from '@/sync/SyncContext';
import { useTheme } from '@/theme/ThemeContext';
import { SUNLIGHT_CATEGORIES, type SunlightCategory } from '@/types';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const SUNLIGHT_ACCENTS: Record<
  SunlightCategory,
  { bgLight: string; bgDark: string; fg: string }
> = {
  'Full sun': { bgLight: '#FFF3DC', bgDark: '#3A2D12', fg: '#B26A00' },
  'Partial sun': { bgLight: '#E8F3E4', bgDark: '#203824', fg: '#3D7A44' },
  'Full shade': { bgLight: '#E6F0EC', bgDark: '#1B3029', fg: '#2F6B4F' },
};

export default function HomeScreen() {
  const { colors, isDark, toggleTheme } = useTheme();
  const router = useRouter();
  const db = useSQLiteContext();
  const { localUserId, isGuest } = useLocalUser();
  const { triggerDebouncedSync } = useSync();

  const [quickSearch, setQuickSearch] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const load = () => {
      void getRecentlyViewedIds().then((ids) => {
        if (active) setRecentIds(ids);
      });
    };
    load();
    const unsubscribe = subscribeToRecentlyViewed(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const recentKey = recentIds.join(',');

  const { data: homeData } = useLiveQuery(
    async () => {
      const [featured, counts, recent] = await Promise.all([
        getPlantsByIdsLocal(db, localUserId, [...FEATURED_CURATED_PLANT_IDS], {
          publishedOnly: true,
        }),
        getSunlightCountsLocal(db),
        getPlantsByIdsLocal(db, localUserId, recentIds, { publishedOnly: true }),
      ]);
      return { featured, counts, recent };
    },
    [localUserId, recentKey],
    {
      featured: [],
      counts: { 'Full sun': 0, 'Partial sun': 0, 'Full shade': 0 } as Record<
        SunlightCategory,
        number
      >,
      recent: [],
    }
  );

  const { featured, counts, recent } = homeData;
  const totalSpecies = counts['Full sun'] + counts['Partial sun'] + counts['Full shade'];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const navNonceRef = useRef(0);
  const nextNonce = () => {
    navNonceRef.current += 1;
    return String(navNonceRef.current);
  };

  const submitQuickSearch = () => {
    router.push({
      pathname: '/(tabs)/explore',
      params: { q: quickSearch.trim(), sunlight: 'All', t: nextNonce() },
    });
    setQuickSearch('');
  };

  const openSunlight = (category: SunlightCategory | 'All') => {
    router.push({
      pathname: '/(tabs)/explore',
      params: { sunlight: category, q: '', t: nextNonce() },
    });
  };

  const handleToggleFavorite = useCallback(
    async (plantId: string, currentFavorite: boolean) => {
      await setFavoriteLocal(db, localUserId, plantId, !currentFavorite);
      if (!isGuest) triggerDebouncedSync(1000);
    },
    [db, localUserId, isGuest, triggerDebouncedSync]
  );

  const shortcuts: {
    title: string;
    subtitle: string;
    icon: IoniconName;
    href: '/(tabs)/explore' | '/(tabs)/favorites' | '/(tabs)/notes' | '/(tabs)/profile';
    accessibilityLabel: string;
  }[] = [
    {
      title: 'Explore Plants',
      subtitle: `${totalSpecies || 56} native species`,
      icon: 'leaf-outline',
      href: '/(tabs)/explore',
      accessibilityLabel: 'Go to Explore Plants',
    },
    {
      title: 'Favourites',
      subtitle: 'Your saved plants',
      icon: 'heart-outline',
      href: '/(tabs)/favorites',
      accessibilityLabel: 'Go to Favourites',
    },
    {
      title: 'My Notes',
      subtitle: 'Field observations',
      icon: 'journal-outline',
      href: '/(tabs)/notes',
      accessibilityLabel: 'Go to My Notes',
    },
    {
      title: 'Profile',
      subtitle: isGuest ? 'Guest & theme' : 'Account & sync',
      icon: 'person-outline',
      href: '/(tabs)/profile',
      accessibilityLabel: 'Go to Profile',
    },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title="Native Plant Finder"
        subtitle="Field guide & private journal"
        showBack={false}
        right={
          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            style={({ pressed }) => [
              styles.iconButton,
              {
                backgroundColor: colors.surfaceAlt,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons
              name={isDark ? 'sunny-outline' : 'moon-outline'}
              size={20}
              color={colors.primaryDark}
            />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Welcome section */}
        <View style={styles.heroWrapper}>
          <View
            style={[
              styles.heroCard,
              { backgroundColor: isDark ? colors.primarySoft : colors.primaryDark },
            ]}
          >
            <View style={styles.heroBadgeRow}>
              <View style={styles.heroBadge}>
                <Ionicons name="leaf" size={13} color="#D7EBDD" />
                <Text style={styles.heroBadgeText}>
                  {isGuest ? 'Exploring offline' : 'Welcome back'}
                </Text>
              </View>
            </View>
            <Text style={styles.heroGreeting}>{greeting}, nature lover</Text>
            <Text style={styles.heroSubtitle}>
              Discover native wildflowers, grasses, and shrubs — and keep your own field
              journal wherever you wander.
            </Text>
            <View style={styles.heroStatsRow}>
              <View style={styles.heroStatPill}>
                <Text style={styles.heroStatValue}>{totalSpecies || 56}</Text>
                <Text style={styles.heroStatLabel}>Native species</Text>
              </View>
              <View style={styles.heroStatPill}>
                <Text style={styles.heroStatValue}>Offline</Text>
                <Text style={styles.heroStatLabel}>Ready anywhere</Text>
              </View>
            </View>
          </View>

          {/* Quick search overlapping card */}
          <View
            style={[
              styles.quickSearchCard,
              {
                backgroundColor: colors.surface,
                borderColor: isDark ? colors.border : 'transparent',
              },
            ]}
          >
            <TextField
              label=""
              placeholder="Quick search: coneflower, oak, full sun…"
              accessibilityLabel="Quick plant search"
              value={quickSearch}
              onChangeText={setQuickSearch}
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={submitQuickSearch}
              leftIcon="search-outline"
              rightIcon="arrow-forward-circle-outline"
              rightAccessibilityLabel="Submit quick search"
              onRightIconPress={submitQuickSearch}
            />
          </View>
        </View>

        {/* Sunlight category shortcuts */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Browse by sunlight</Text>
          </View>
          <View style={styles.sunlightRow}>
            {SUNLIGHT_CATEGORIES.map((category) => {
              const accent = SUNLIGHT_ACCENTS[category];
              return (
                <Pressable
                  key={category}
                  onPress={() => openSunlight(category)}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${category} plants`}
                  style={({ pressed }) => [
                    styles.sunlightCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.sunlightIconCircle,
                      { backgroundColor: isDark ? accent.bgDark : accent.bgLight },
                    ]}
                  >
                    <Ionicons
                      name={sunlightIconName(category)}
                      size={20}
                      color={isDark ? '#F2C15E' : accent.fg}
                    />
                  </View>
                  <Text
                    style={[styles.sunlightLabel, { color: colors.text }]}
                    numberOfLines={2}
                  >
                    {category === 'Partial sun' ? 'Partial shade' : category}
                  </Text>
                  <Text style={[styles.sunlightCount, { color: colors.textMuted }]}>
                    {counts[category]} species
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Featured native plants */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Featured native plants
            </Text>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/explore',
                  params: { q: '', sunlight: 'All', t: nextNonce() },
                })
              }
              accessibilityRole="button"
              accessibilityLabel="See all featured plants"
              hitSlop={8}
            >
              <Text style={[styles.seeAllText, { color: colors.primaryDark }]}>See all</Text>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {featured.map((item) => (
              <View key={item.id} style={styles.horizontalCardSlot}>
                <PlantCard
                  plant={item}
                  isFavorite={item.isFavorite}
                  layout="vertical"
                  onPress={() =>
                    router.push({
                      pathname: '/plants/[plantId]',
                      params: { plantId: item.id },
                    })
                  }
                  onToggleFavorite={() => {
                    void handleToggleFavorite(item.id, item.isFavorite);
                  }}
                />
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Recently viewed plants */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Recently viewed</Text>
            {recent.length > 0 ? (
              <Pressable
                onPress={() => void clearRecentlyViewed()}
                accessibilityRole="button"
                accessibilityLabel="Clear recently viewed"
                hitSlop={8}
              >
                <Text style={[styles.seeAllText, { color: colors.textMuted }]}>Clear</Text>
              </Pressable>
            ) : null}
          </View>
          {recent.length === 0 ? (
            <View
              style={[
                styles.emptyRecentCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[styles.emptyRecentIcon, { backgroundColor: colors.primarySoft }]}
              >
                <Ionicons name="time-outline" size={22} color={colors.primary} />
              </View>
              <View style={styles.emptyRecentText}>
                <Text style={[styles.emptyRecentTitle, { color: colors.text }]}>
                  No plants viewed yet
                </Text>
                <Text style={[styles.emptyRecentBody, { color: colors.textMuted }]}>
                  Tap any species to view care details — your recent trail stays here.
                </Text>
              </View>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {recent.map((item) => (
                <View key={item.id} style={styles.horizontalCardSlot}>
                  <PlantCard
                    plant={item}
                    isFavorite={item.isFavorite}
                    layout="vertical"
                    onPress={() =>
                      router.push({
                        pathname: '/plants/[plantId]',
                        params: { plantId: item.id },
                      })
                    }
                    onToggleFavorite={() => {
                      void handleToggleFavorite(item.id, item.isFavorite);
                    }}
                  />
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Quick navigation shortcuts */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick shortcuts</Text>
          </View>
          <View style={styles.shortcutsGrid}>
            {shortcuts.map((item) => (
              <Pressable
                key={item.title}
                onPress={() => router.push(item.href)}
                accessibilityRole="button"
                accessibilityLabel={item.accessibilityLabel}
                style={({ pressed }) => [
                  styles.shortcutCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.shortcutTopRow}>
                  <View
                    style={[styles.shortcutIcon, { backgroundColor: colors.primarySoft }]}
                  >
                    <Ionicons name={item.icon} size={20} color={colors.primary} />
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </View>
                <Text style={[styles.shortcutTitle, { color: colors.text }]}>
                  {item.title}
                </Text>
                <Text style={[styles.shortcutSubtitle, { color: colors.textMuted }]}>
                  {item.subtitle}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  heroWrapper: {
    paddingHorizontal: spacing.lg,
  },
  heroCard: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    paddingBottom: spacing.xxl + spacing.lg,
    gap: spacing.sm,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  heroBadgeText: {
    color: '#D7EBDD',
    fontSize: 11,
    fontWeight: '700',
  },
  heroGreeting: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    color: '#D7EBDD',
    fontSize: 14,
    lineHeight: 21,
  },
  heroStatsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  heroStatPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  heroStatValue: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  heroStatLabel: {
    color: '#D7EBDD',
    fontSize: 11,
    marginTop: 1,
  },
  quickSearchCard: {
    marginTop: -spacing.xxl,
    marginHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.xs,
    elevation: 3,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sunlightRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm + 2,
  },
  sunlightCard: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.xs,
    minHeight: 118,
  },
  sunlightIconCircle: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  sunlightLabel: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
  },
  sunlightCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  horizontalList: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  horizontalCardSlot: {
    marginRight: spacing.md,
  },
  emptyRecentCard: {
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyRecentIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyRecentText: {
    flex: 1,
    gap: 2,
  },
  emptyRecentTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyRecentBody: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  shortcutsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  shortcutCard: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  shortcutTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  shortcutIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  shortcutSubtitle: {
    fontSize: 12,
  },
});
