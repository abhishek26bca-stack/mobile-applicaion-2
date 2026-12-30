import { useAuth } from '@/features/auth/AuthContext';
import { LOCAL_GUEST_USER_ID } from '@/db/local-user';

export function useLocalUser(): {
  userId: string;
  localUserId: string;
  isGuest: boolean;
} {
  const { user } = useAuth();
  const id = user?.id ?? LOCAL_GUEST_USER_ID;
  return {
    userId: id,
    localUserId: id,
    isGuest: !user,
  };
}
