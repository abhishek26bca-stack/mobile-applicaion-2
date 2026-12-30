const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = (
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

export const env = {
  supabaseUrl,
  supabaseAnonKey: supabaseAnonKey || undefined,
  isSupabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/+$/, ''),
};
