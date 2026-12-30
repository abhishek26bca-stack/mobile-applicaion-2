import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Badge, SyncStateBadge } from '@/components/ui/Badge';
import { radius, spacing } from '@/constants/theme';
import { LOCAL_GUEST_USER_ID } from '@/db/local-user';
import { formatDateShort } from '@/lib/date';
import { useTheme } from '@/theme/ThemeContext';
import type { NoteListItem } from '@/types';

export function NoteCard({
  note,
  onPress,
}: {
  note: NoteListItem;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const preview = note.body.length > 140 ? `${note.body.slice(0, 140)}…` : note.body;
  const isGuestNote = note.userId === LOCAL_GUEST_USER_ID;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open note ${note.title || note.plantCommonName || 'Field note'}`}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && { backgroundColor: colors.surfaceAlt },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.plantName, { color: colors.primaryDark }]} numberOfLines={1}>
          {note.plantCommonName || 'Unknown plant'}
        </Text>
        {isGuestNote ? (
          <Badge label="On this device" tone="success" />
        ) : (
          <SyncStateBadge state={note.syncState} />
        )}
      </View>
      {note.title ? <Text style={[styles.title, { color: colors.text }]}>{note.title}</Text> : null}
      <Text style={[styles.body, { color: colors.text }]}>{preview}</Text>
      <View style={styles.footer}>
        <View style={styles.metaLeft}>
          {note.locationText ? (
            <>
              <Ionicons name="location-outline" size={13} color={colors.textMuted} />
              <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
                {note.locationText}
              </Text>
            </>
          ) : null}
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {note.locationText ? '• ' : ''}
            {formatDateShort(note.observedAt) || formatDateShort(note.updatedAt)}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  plantName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: spacing.xs + 2,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: spacing.xs + 2,
  },
  footer: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  metaLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  meta: {
    fontSize: 12,
  },
});
