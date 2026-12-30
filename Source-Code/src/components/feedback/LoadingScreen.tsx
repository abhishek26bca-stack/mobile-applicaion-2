import { LoadingIndicator } from '@/components/ui/LoadingIndicator';

export function LoadingScreen({ label = 'Loading…' }: { label?: string }) {
  return <LoadingIndicator label={label} fullScreen />;
}
