import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AdminOpenPlayMatchManagement } from '../admin/tabs/AdminOpenPlayMatchManagement';
import type { OpenPlayEvent } from '../OpenPlayDetails';
import type { OpenPlayRegistrationItem } from '../admin/tabs/AdminOpenPlayTab';

vi.mock('../../firebase', () => ({
  db: null,
  isFirebaseConfigured: false,
}));

const pastConcludedEvent: OpenPlayEvent = {
  id: 'ev-past-1',
  title: 'Past Concluded Open Play',
  eventDate: '2024-01-10',
  startTime: '18:00',
  endTime: '21:00',
  category: 'Open to All',
  description: '',
  maxParticipants: 16,
  registrationFee: 200,
  companyId: 'comp-a',
  companyName: 'Alpha Pickleball Club',
  courtNames: ['Court 1', 'Court 2'],
  createdByUid: 'uid-a',
  createdByEmail: 'admin@alpha.com',
  createdAt: '2024-01-01T00:00:00Z',
  status: 'completed',
};

const activeFutureEvent: OpenPlayEvent = {
  ...pastConcludedEvent,
  id: 'ev-active-1',
  title: 'Active Open Play',
  eventDate: '2099-12-31',
  status: 'active',
};

describe('AdminOpenPlayMatchManagement', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('allows Client Admin to reopen a completed/expired session and unlocks editing', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <AdminOpenPlayMatchManagement
        event={pastConcludedEvent}
        registrations={[]}
        onBack={vi.fn()}
        isSuperAdmin={false}
      />
    );

    const reopenButtons = screen.getAllByRole('button', { name: /Reopen Session/i });
    expect(reopenButtons.length).toBeGreaterThan(0);

    fireEvent.click(reopenButtons[0]);

    expect(screen.getByRole('button', { name: /Conclude Session/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add New Round/i })).toBeInTheDocument();
  });

  it('excludes unverified pending_verification registrations from the Match Matrix roster pool', () => {
    const regs: OpenPlayRegistrationItem[] = [
      {
        id: 'reg-approved',
        eventId: activeFutureEvent.id,
        playerName: 'Verified Player',
        status: 'approved',
        paymentStatus: 'paid',
      },
      {
        id: 'reg-pending',
        eventId: activeFutureEvent.id,
        playerName: 'Unpaid Pending Player',
        status: 'pending',
        paymentStatus: 'pending_verification',
      },
    ];

    render(
      <AdminOpenPlayMatchManagement
        event={activeFutureEvent}
        registrations={regs}
        onBack={vi.fn()}
        isSuperAdmin={false}
      />
    );

    expect(screen.getByText(/Roster \(1A \/ 0B\)/i)).toBeInTheDocument();
  });
});
