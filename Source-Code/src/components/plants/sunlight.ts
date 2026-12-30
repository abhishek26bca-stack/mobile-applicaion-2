import type { Ionicons } from '@expo/vector-icons';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export function sunlightIconName(sunlight: string | null | undefined): IoniconName {
  const normalized = (sunlight ?? '').trim().toLowerCase();
  if (normalized === 'full sun') return 'sunny-outline';
  if (normalized === 'partial sun' || normalized === 'partial shade') return 'partly-sunny-outline';
  if (normalized === 'full shade') return 'leaf-outline';
  return 'sunny-outline';
}
