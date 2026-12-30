import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SyncStateBadge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { formatDateShort } from '@/lib/date';
import type { NoteListItem } from '@/types';

export function NoteCard({
  note,
  onPress,
}: {
  note: NoteListItem;
  onPress: () => void;
}) {
  const preview = note.body.length > 140 ? `${note.body.slice(0, 140)}…` : note.body;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.headerRow}>
        <Text style={styles.plantName} numberOfLines={1}>
          {note.plantCommonName || 'Unknown plant'}
        </Text>
        <SyncStateBadge state={note.syncState} />
      </View>
      {note.title ? <Text style={styles.title}>{note.title}</Text> : null}
      <Text style={styles.body}>{preview}</Text>
      <View style={styles.footer}>
        <Text style={styles.meta}>
          {note.locationText ? `${note.locationText} • ` : ''}
          {formatDateShort(note.observedAt) || formatDateShort(note.updatedAt)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  pressed: {
    backgroundColor: colors.surfaceAlt,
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
    color: colors.primaryDark,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.xs,
  },
  body: {
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  footer: {
    marginTop: spacing.sm,
  },
  meta: {
    fontSize: 12,
    color: colors.textMuted,
  },
});
