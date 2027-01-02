import { describe, it, expect } from 'vitest';
import {
  getRegistrationSpotCount,
  computeOpenPlayRemainingSlots,
  getMaxAllowedGuests,
} from '../openPlayCapacityUtils';

describe('openPlayCapacityUtils', () => {
  it('limits guests to +1 when 10/12 slots are filled (2 slots remaining)', () => {
    const regs = Array.from({ length: 10 }, () => ({ playerCount: 1, status: 'confirmed' }));
    const { activeCount, availableSlots } = computeOpenPlayRemainingSlots(12, regs);

    expect(activeCount).toBe(10);
    expect(availableSlots).toBe(2);
    expect(getMaxAllowedGuests(availableSlots, false)).toBe(1);
    expect(getMaxAllowedGuests(availableSlots, true)).toBe(2);
  });

  it('allows 0 guests when 11/12 slots are filled (1 slot remaining)', () => {
    const regs = Array.from({ length: 11 }, () => ({ playerCount: 1, status: 'confirmed' }));
    const { activeCount, availableSlots } = computeOpenPlayRemainingSlots(12, regs);

    expect(activeCount).toBe(11);
    expect(availableSlots).toBe(1);
    expect(getMaxAllowedGuests(availableSlots, false)).toBe(0);
  });

  it('accounts for guests.length even when playerCount is missing or 1', () => {
    expect(
      getRegistrationSpotCount({
        playerCount: 1,
        guests: [{ name: 'Guest A' }, { name: 'Guest B' }],
        isAddGuestOnly: false,
      })
    ).toBe(3);

    expect(
      getRegistrationSpotCount({
        playerCount: 1,
        guests: [{ name: 'Guest A' }, { name: 'Guest B' }],
        isAddGuestOnly: true,
      })
    ).toBe(2);
  });
});
