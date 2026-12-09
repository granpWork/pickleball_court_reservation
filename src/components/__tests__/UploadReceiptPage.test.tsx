import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import UploadReceiptPage from '../UploadReceiptPage';

vi.mock('../../firebase', () => ({
  db: null,
  isFirebaseConfigured: false,
}));

vi.mock('../../services/emailService', () => ({
  resolveVenueNotificationRecipients: vi.fn().mockResolvedValue([]),
  sendNewCheckoutAdminNotificationEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('UploadReceiptPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps receipt upload unlocked when booking has status pending even with legacy paymentStatus paid', async () => {
    localStorage.setItem(
      'picklepoint_bookings',
      JSON.stringify([
        {
          id: 'bk-mixed-1',
          bookingReference: 'OP-MIXED1',
          courtId: 'ev-1',
          courtName: 'Friday Open Play',
          date: '2026-12-20',
          slots: ['06:00 PM - 09:00 PM'],
          rentals: [],
          totalCost: 250,
          userName: 'Juan Dela Cruz',
          userEmail: 'juan@test.com',
          userPhone: '09171234567',
          paymentMethod: 'gcash',
          status: 'pending',
          paymentStatus: 'paid',
        },
      ])
    );

    window.history.replaceState(null, '', '/?upload_receipt=OP-MIXED1');

    render(<UploadReceiptPage setView={vi.fn()} />);

    expect(await screen.findByText(/OP-MIXED1/i)).toBeInTheDocument();
    expect(screen.getByText(/Pending Verification/i)).toBeInTheDocument();
    expect(screen.queryByText(/Approved & Paid/i)).not.toBeInTheDocument();
  });

  it('shows Approved & Paid when booking is truly approved and paid', async () => {
    localStorage.setItem(
      'picklepoint_bookings',
      JSON.stringify([
        {
          id: 'bk-ok-1',
          bookingReference: 'PKL-OK1',
          courtId: 'court-1',
          courtName: 'Alpha Court 1',
          date: '2026-12-20',
          slots: ['06:00 PM - 07:00 PM'],
          rentals: [],
          totalCost: 300,
          userName: 'Maria Clara',
          userEmail: 'maria@test.com',
          userPhone: '09171234568',
          paymentMethod: 'gcash',
          status: 'approved',
          paymentStatus: 'paid',
        },
      ])
    );

    window.history.replaceState(null, '', '/?upload_receipt=PKL-OK1');

    render(<UploadReceiptPage setView={vi.fn()} />);

    expect(await screen.findByText(/PKL-OK1/i)).toBeInTheDocument();
    expect(screen.getByText(/Approved & Paid/i)).toBeInTheDocument();
  });
});
