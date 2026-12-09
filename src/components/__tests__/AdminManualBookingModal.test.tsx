import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AdminManualBookingModal } from '../admin/modals/AdminManualBookingModal';
import type { Court, Company } from '../admin/adminTypes';

const mockCourts: Court[] = [
  {
    id: 'court-1',
    name: 'Alpha Court 1',
    type: 'Indoor Acrylic',
    dayPrice: 200,
    nightPrice: 300,
    location: 'Manila',
    companyId: 'comp-a',
  },
];

const mockCompany: Company = {
  id: 'comp-a',
  name: 'Alpha Pickleball Club',
  address: 'Manila, Philippines',
  clientAdminEmail: 'admin@alpha.com',
  createdAt: '2026-12-01T00:00:00Z',
  status: 'active',
};

describe('AdminManualBookingModal', () => {
  it('transitions from isOpen=false to isOpen=true without throwing a React Hooks error', () => {
    const onSave = vi.fn();
    const { rerender } = render(
      <AdminManualBookingModal
        isOpen={false}
        onClose={vi.fn()}
        courts={mockCourts}
        existingBookings={[]}
        myCompany={mockCompany}
        companies={[mockCompany]}
        users={[]}
        onSaveBooking={onSave}
      />
    );

    expect(screen.queryByText(/Manual \/ Walk-in Reservation/i)).not.toBeInTheDocument();

    rerender(
      <AdminManualBookingModal
        isOpen={true}
        onClose={vi.fn()}
        courts={mockCourts}
        existingBookings={[]}
        myCompany={mockCompany}
        companies={[mockCompany]}
        users={[]}
        onSaveBooking={onSave}
      />
    );

    expect(screen.getByText(/Manual \/ Walk-in Reservation/i)).toBeInTheDocument();
  });

  it('renders embedded Manual Court Reservation view cleanly', () => {
    render(
      <AdminManualBookingModal
        isEmbedded={true}
        courts={mockCourts}
        existingBookings={[]}
        myCompany={mockCompany}
        companies={[mockCompany]}
        users={[]}
        onSaveBooking={vi.fn()}
      />
    );

    expect(screen.getByText(/Manual Court Reservation/i)).toBeInTheDocument();
  });

  it('pre-populates court, date, and slot when opened in embedded mode from Calendar View', () => {
    render(
      <AdminManualBookingModal
        isEmbedded={true}
        courts={mockCourts}
        existingBookings={[]}
        myCompany={mockCompany}
        companies={[mockCompany]}
        users={[]}
        onSaveBooking={vi.fn()}
        initialCourtId="court-1"
        initialDate="2099-12-31"
        initialSlots={['06:00 PM - 07:00 PM']}
      />
    );

    expect(screen.getByText(/Manual Court Reservation/i)).toBeInTheDocument();
    expect(screen.getAllByText(/06:00 PM - 07:00 PM/i).length).toBeGreaterThan(0);
  });
});

