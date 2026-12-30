/**
 * Dedicated local-only SQLite namespace for guests (browsing without an account).
 * Uses a valid UUID format and never writes to mutation_outbox or sync endpoints.
 */
export const LOCAL_GUEST_USER_ID = 'f0000000-0000-4000-8000-000000000001';

export function isGuestUserId(userId: string): boolean {
  return userId === LOCAL_GUEST_USER_ID;
}
