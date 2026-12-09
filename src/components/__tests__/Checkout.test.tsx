import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Checkout from '../Checkout';

vi.mock('../../firebase', () => ({
  db: null,
  isFirebaseConfigured: false,
}));

vi.mock('../../services/emailService', () => ({
  sendBookingConfirmationEmail: vi.fn().mockResolvedValue(undefined),
  sendOpenPlayInvitationEmail: vi.fn().mockResolvedValue(undefined),
  sendNewCheckoutAdminNotificationEmail: vi.fn().mockResolvedValue(undefined),
  resolveVenueNotificationRecipients: vi.fn().mockResolvedValue([]),
}));

const baseUser = {
  uid: 'player-1',
  name: 'Juan Dela Cruz',
  email: 'juan@test.com',
  phone: '09171234567',
};

const baseOpenPlayDetails = {
  type: 'open_play' as const,
  openPlayEventId: 'ev-1',
  openPlayTitle: 'Friday Night Open Play',
  courtId: 'ev-1',
  courtName: 'Friday Night Open Play',
  courtType: 'Open Play',
  courtImage: '',
  courtLocation: 'Manila',
  date: '2026-12-20',
  slots: ['06:00 PM - 09:00 PM'],
  rentals: [],
  totalCost: 250,
  basePricePerSpot: 250,
  companyId: 'comp-a',
  gcashName: 'Alpha Club',
  gcashNumber: '09170001111',
};

describe('Checkout flow', () => {
  it('allows non-DUPR Open Play checkout to proceed to Step 2 without a DUPR ID and formats 13-digit GCash ref', () => {
    render(
      <Checkout
        setView={vi.fn()}
        user={baseUser}
        checkoutDetails={{ ...baseOpenPlayDetails, isDupr: false }}
        setCheckoutDetails={vi.fn()}
        setSelectedCourtId={vi.fn()}
      />
    );

    const continueBtn = screen.getByRole('button', { name: /Continue to GCash Payment/i });
    fireEvent.click(continueBtn);

    const toVerificationBtn = screen.getByRole('button', { name: /Continue to Verification/i });
    fireEvent.click(toVerificationBtn);

    const refInput = screen.getByPlaceholderText(/e\.g\. 9043 231 523444/i) as HTMLInputElement;
    fireEvent.change(refInput, { target: { value: '9043231523444' } });

    expect(refInput.value).toBe('9043 231 523444');
  });

  it('requires DUPR ID on DUPR-rated Open Play events before proceeding to Step 2', () => {
    render(
      <Checkout
        setView={vi.fn()}
        user={baseUser}
        checkoutDetails={{ ...baseOpenPlayDetails, isDupr: true }}
        setCheckoutDetails={vi.fn()}
        setSelectedCourtId={vi.fn()}
      />
    );

    const continueBtn = screen.getByRole('button', { name: /Continue to GCash Payment/i });
    fireEvent.click(continueBtn);

    expect(screen.queryByPlaceholderText(/9043 231 523444/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/DUPR ID is required/i).length).toBeGreaterThan(0);
  });
});
