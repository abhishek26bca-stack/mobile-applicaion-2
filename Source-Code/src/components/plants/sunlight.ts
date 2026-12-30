import type { Ionicons } from '@expo/vector-icons';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export function sunlightIconName(sunlight: string | null | undefined): IoniconName {
  if (sunlight === 'Full sun') return 'sunny-outline';
  if (sunlight === 'Partial sun') return 'partly-sunny-outline';
  if (sunlight === 'Full shade') return 'leaf-outline';
  return 'sunny-outline';
}
