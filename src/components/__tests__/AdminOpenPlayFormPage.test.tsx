import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminDashboard from '../AdminDashboard';

vi.mock('../../firebase', () => ({
  db: null,
  auth: null,
  analytics: null,
  isFirebaseConfigured: false,
}));

const clientAdminUser = {
  uid: 'admin-uid-1',
  name: 'Alpha Admin',
  email: 'admin@alpha.com',
  role: 'client_admin',
  companyId: 'comp-a',
  companyName: 'Alpha Pickleball Club',
};

const seededCourt = {
  id: 'court-a1',
  name: 'Alpha Court 1',
  type: 'Indoor Acrylic',
  dayPrice: 300,
  nightPrice: 400,
  companyId: 'comp-a',
  ownerId: 'admin-uid-1',
  ownerEmail: 'admin@alpha.com',
  location: 'Makati City',
  published: true,
};

const seededEvent = {
  id: 'op-event-1',
  title: 'Alpha Open Play Night',
  location: 'Makati City',
  eventDate: '2099-12-31',
  startTime: '18:00',
  endTime: '21:00',
  category: 'Open to All',
  skillLevel: 'All Skill Levels',
  description: 'Evening open play session',
  maxParticipants: 16,
  registrationFee: 250,
  companyId: 'comp-a',
  companyName: 'Alpha Pickleball Club',
  createdByUid: 'admin-uid-1',
  createdByEmail: 'admin@alpha.com',
  createdAt: '2026-12-01T00:00:00Z',
  status: 'active',
  courtIds: ['court-a1'],
  courtNames: ['Alpha Court 1'],
  isDupr: false,
};

describe('AdminDashboard Open Play dedicated form page', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('picklepoint_companies', JSON.stringify([
      { id: 'comp-a', name: 'Alpha Pickleball Club', clientAdminEmail: 'admin@alpha.com', status: 'active' },
    ]));
    localStorage.setItem('picklepoint_courts', JSON.stringify([seededCourt]));
    localStorage.setItem('picklepoint_openplay_events', JSON.stringify([seededEvent]));
    localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify([]));
  });

  it('opens Edit Open Play as a dedicated page without a modal backdrop and returns to list or Event Details', async () => {
    const { container } = render(
      <AdminDashboard
        setView={vi.fn()}
        user={clientAdminUser as any}
        onLogout={vi.fn()}
      />
    );

    // Switch to Open Play tab
    const openPlayNavBtns = screen.getAllByRole('button', { name: /Open Play/i });
    fireEvent.click(openPlayNavBtns[0]);

    await waitFor(() => {
      expect(screen.getAllByText('Alpha Open Play Night').length).toBeGreaterThan(0);
    });

    // 1. Open Edit from the Open Play list
    const editButtons = screen.getAllByRole('button', { name: /^Edit$/i });
    fireEvent.click(editButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Edit Open Play Event')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Back to Open Play Sessions/i })).toBeTruthy();
    });

    // Must NOT render inside a fixed modal overlay
    expect(container.querySelector('.fixed.inset-0.z-50')).toBeNull();

    // Cancel returns to Open Play list
    fireEvent.click(screen.getByRole('button', { name: /Back to Open Play Sessions/i }));
    await waitFor(() => {
      expect(screen.queryByText('Edit Open Play Event')).toBeNull();
      expect(screen.getAllByText('Alpha Open Play Night').length).toBeGreaterThan(0);
    });

    // 2. Open Event Details, then click Edit from inside Event Details
    fireEvent.click(screen.getAllByText('Alpha Open Play Night')[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Back to Sessions/i })).toBeTruthy();
    });

    const detailsEditBtn = screen.getByRole('button', { name: /^Edit$/i });
    fireEvent.click(detailsEditBtn);

    await waitFor(() => {
      expect(screen.getByText('Edit Open Play Event')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Back to Event Details/i })).toBeTruthy();
    });

    // Returning from Edit inside Event Details goes straight back to Event Details
    fireEvent.click(screen.getByRole('button', { name: /Back to Event Details/i }));
    await waitFor(() => {
      expect(screen.queryByText('Edit Open Play Event')).toBeNull();
      expect(screen.getByRole('button', { name: /Back to Sessions/i })).toBeTruthy();
    });
  });
});
