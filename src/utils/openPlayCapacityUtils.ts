export interface CapacityRegistrationLike {
  playerCount?: number;
  guestCount?: number;
  guests?: unknown[];
  isAddGuestOnly?: boolean;
  status?: string;
}

/**
 * Computes the total number of spots occupied by a single Open Play registration,
 * accounting for both playerCount and guests/guestCount if playerCount was undercounted.
 */
export function getRegistrationSpotCount(reg: CapacityRegistrationLike): number {
  const explicitGuests = Math.max(
    Array.isArray(reg.guests) ? reg.guests.length : 0,
    typeof reg.guestCount === 'number' ? reg.guestCount : 0
  );
  const derivedCount = (reg.isAddGuestOnly === true ? 0 : 1) + explicitGuests;
  return Math.max(reg.playerCount || 1, derivedCount, 1);
}

/**
 * Computes active participant count and remaining available slots for an Open Play event.
 */
export function computeOpenPlayRemainingSlots(
  maxParticipants: number,
  registrations: CapacityRegistrationLike[]
): { activeCount: number; availableSlots: number } {
  const activeCount = registrations.reduce((sum, reg) => {
    const status = (reg.status || '').toLowerCase();
    if (status === 'cancelled' || status === 'waitlisted') return sum;
    return sum + getRegistrationSpotCount(reg);
  }, 0);

  return {
    activeCount,
    availableSlots: Math.max(0, maxParticipants - activeCount),
  };
}

/**
 * Returns the maximum number of guests a user may add given remaining slots.
 * For a new registration (including the primary player), 1 slot is reserved for the player.
 */
export function getMaxAllowedGuests(
  availableSlots: number,
  isAddGuestOnly: boolean = false
): number {
  const safeSlots = Math.max(0, availableSlots);
  return isAddGuestOnly ? safeSlots : Math.max(0, safeSlots - 1);
}
