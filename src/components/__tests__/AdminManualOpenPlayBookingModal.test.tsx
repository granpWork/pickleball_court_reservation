import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdminManualOpenPlayBookingModal } from '../admin/modals/AdminManualOpenPlayBookingModal';
import type { OpenPlayEvent } from '../OpenPlayDetails';
import type { UserAccount } from '../admin/adminTypes';

const futureEvent: OpenPlayEvent = {
  id: 'ev-future-1',
  title: 'Alpha Open Play Night',
  eventDate: '2099-12-31',
  startTime: '18:00',
  endTime: '21:00',
  category: 'Open to All',
  description: '',
  maxParticipants: 16,
  registrationFee: 250,
  companyId: 'comp-a',
  companyName: 'Alpha Pickleball Club',
  createdByUid: 'uid-admin',
  createdByEmail: 'admin@alpha.com',
  createdAt: '2026-12-01T00:00:00Z',
  status: 'active',
  isDupr: false,
};

const existingUsers: UserAccount[] = [
  {
    uid: 'player-uid-99',
    name: 'Carlos Mendoza',
    email: 'carlos@test.com',
    role: 'player',
    phone: '09179998888',
  },
];

describe('AdminManualOpenPlayBookingModal', () => {
  it('auto-links existing player UID by email in Walk-in mode and stamps companyId and OP reference', async () => {
    const onSaveManualBooking = vi.fn().mockResolvedValue(undefined);

    render(
      <AdminManualOpenPlayBookingModal
        isOpen={true}
        onClose={vi.fn()}
        event={futureEvent}
        currentRegistrations={[]}
        users={existingUsers}
        onSaveManualBooking={onSaveManualBooking}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Walk-in Player/i }));

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Juan Cruz/i), {
      target: { value: 'Carlos Mendoza' },
    });
    fireEvent.change(screen.getByPlaceholderText(/player@example\.com/i), {
      target: { value: 'carlos@test.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Registration/i }));

    await waitFor(() => {
      expect(onSaveManualBooking).toHaveBeenCalledTimes(1);
    });

    const payload = onSaveManualBooking.mock.calls[0][0];
    expect(payload.companyId).toBe('comp-a');
    expect(payload.companyName).toBe('Alpha Pickleball Club');
    expect(payload.playerUid).toBe('player-uid-99');
    expect(payload.userId).toBe('player-uid-99');
    expect(payload.bookingReference).toMatch(/^OP-/);
  });

  it('disables guest additions on DUPR-rated Open Play events', () => {
    render(
      <AdminManualOpenPlayBookingModal
        isOpen={true}
        onClose={vi.fn()}
        event={{ ...futureEvent, isDupr: true }}
        currentRegistrations={[]}
        users={existingUsers}
        onSaveManualBooking={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /\+ Add Guest/i })).not.toBeInTheDocument();
  });
});
