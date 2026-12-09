import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AdminCheckoutsTab } from '../admin/tabs/AdminCheckoutsTab';
import type { Booking } from '../admin/adminTypes';

const pendingCheckout: Booking = {
  id: 'chk-1',
  bookingReference: 'PKL-998877',
  courtId: 'court-1',
  courtName: 'Alpha Court 1',
  companyId: 'comp-a',
  ownerCompanyName: 'Alpha Pickleball Club',
  date: '2026-12-20',
  slots: ['06:00 PM - 07:00 PM'],
  totalCost: 300,
  status: 'pending',
  paymentMethod: 'gcash',
  paymentStatus: 'pending_verification',
  gcashReferenceNumber: '9043 231 523444',
  user: { name: 'Juan Dela Cruz', email: 'juan@test.com' },
  userName: 'Juan Dela Cruz',
  userEmail: 'juan@test.com',
  createdAt: '2026-12-01T10:00:00Z',
};

describe('AdminCheckoutsTab', () => {
  it('renders pending checkout with Verify & Approve action for Client Admin', () => {
    const onApproveBooking = vi.fn();

    render(
      <AdminCheckoutsTab
        checkouts={[pendingCheckout]}
        filteredCheckouts={[pendingCheckout]}
        checkoutCategoryFilter="all"
        setCheckoutCategoryFilter={vi.fn()}
        checkoutStatusFilter="pending"
        setCheckoutStatusFilter={vi.fn()}
        actionLoading={null}
        onApproveBooking={onApproveBooking}
        onRejectBooking={vi.fn()}
        onRefundBooking={vi.fn()}
        onViewReceipt={vi.fn()}
        isSuperAdmin={false}
      />
    );

    expect(screen.getAllByText(/Juan Dela Cruz/i).length).toBeGreaterThan(0);
    const approveBtns = screen.getAllByRole('button', { name: /Approve|Verify/i });
    fireEvent.click(approveBtns[0]);
    expect(onApproveBooking).toHaveBeenCalledWith(pendingCheckout);
  });

  it('hides Approve/Verify action for Super Admin (read-only monitoring)', () => {
    render(
      <AdminCheckoutsTab
        checkouts={[pendingCheckout]}
        filteredCheckouts={[pendingCheckout]}
        checkoutCategoryFilter="all"
        setCheckoutCategoryFilter={vi.fn()}
        checkoutStatusFilter="pending"
        setCheckoutStatusFilter={vi.fn()}
        actionLoading={null}
        onApproveBooking={vi.fn()}
        onRejectBooking={vi.fn()}
        onRefundBooking={vi.fn()}
        onViewReceipt={vi.fn()}
        isSuperAdmin={true}
      />
    );

    expect(screen.getAllByText(/Juan Dela Cruz/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Approve|Verify/i })).not.toBeInTheDocument();
  });
});
