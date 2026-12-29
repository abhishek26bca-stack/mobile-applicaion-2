import { StyleSheet, Text, View } from 'react-native';

type StatusCardProps = {
  isConfigured: boolean;
};

export function StatusCard({ isConfigured }: StatusCardProps) {
  return (
    <View style={[styles.card, isConfigured ? styles.ready : styles.pending]}>
      <Text style={styles.title}>Supabase</Text>
      <Text style={styles.message}>
        {isConfigured
          ? 'Environment configuration detected.'
          : 'Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    padding: 20,
    width: '100%',
  },
  ready: {
    backgroundColor: '#dff5e7',
  },
  pending: {
    backgroundColor: '#fff1d6',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  message: {
    color: '#30343b',
  },
});
