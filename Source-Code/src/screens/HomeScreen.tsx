import { StyleSheet, Text, View } from 'react-native';
import { StatusCard } from '../components/StatusCard';
import { env } from '../config/env';

export function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Welcome to AdultPulse</Text>
      <Text style={styles.subtitle}>Your Expo, React Native and Supabase mobile foundation.</Text>
      <StatusCard isConfigured={env.isSupabaseConfigured} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f7f8fa',
    padding: 24,
    justifyContent: 'center',
    gap: 16,
  },
  heading: {
    fontSize: 30,
    fontWeight: '800',
  },
  subtitle: {
    color: '#58606f',
    fontSize: 16,
  },
});
