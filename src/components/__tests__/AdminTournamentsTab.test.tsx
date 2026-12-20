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

const superAdminUser = {
  uid: 'super-uid-1',
  name: 'Super Admin',
  email: 'admin@picklepoint.com',
  role: 'super_admin',
  isAdmin: true,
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

describe('AdminDashboard Tournaments Management', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('picklepoint_companies', JSON.stringify([
      { id: 'comp-a', name: 'Alpha Pickleball Club', clientAdminEmail: 'admin@alpha.com', status: 'active' },
      { id: 'comp-b', name: 'Beta Pickleball Club', clientAdminEmail: 'admin@beta.com', status: 'active' },
    ]));
    localStorage.setItem('picklepoint_courts', JSON.stringify([seededCourt]));
    localStorage.setItem('picklepoint_tournaments', JSON.stringify([
      {
        id: 'trn-b1',
        name: 'Beta Secret Cup',
        tournamentType: 'Mini Tournament',
        matchFormat: 'doubles',
        eventDate: '2099-12-25',
        startTime: '08:00',
        endTime: '17:00',
        maxPlayers: 16,
        entryPrice: 500,
        description: '',
        companyId: 'comp-b',
        companyName: 'Beta Pickleball Club',
        status: 'active',
        isDupr: false,
        createdAt: '2026-12-01T00:00:00Z',
      },
    ]));
  });

  it('allows Client Admin to create, edit, and delete a Mini Tournament via dedicated page (scoped to companyId)', async () => {
    const { container } = render(
      <AdminDashboard
        setView={vi.fn()}
        user={clientAdminUser as any}
        onLogout={vi.fn()}
      />
    );

    // Navigate to Tournaments tab
    fireEvent.click(screen.getAllByRole('button', { name: /Tournaments/i })[0]);

    // Company B tournament must NOT be visible to Company A admin
    await waitFor(() => {
      expect(screen.getByText(/No Tournaments Found/i)).toBeTruthy();
    });
    expect(screen.queryByText('Beta Secret Cup')).toBeNull();

    // Create Tournament opens dedicated page (no modal overlay)
    fireEvent.click(screen.getByRole('button', { name: /Create First Tournament/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Tournament Name/i)).toBeTruthy();
    });
    expect(container.querySelector('.fixed.inset-0.z-50')).toBeNull();

    fireEvent.change(screen.getByLabelText(/Tournament Name/i), {
      target: { value: 'Alpha Mini Smash' },
    });
    fireEvent.change(screen.getByLabelText(/Tournament Type/i), {
      target: { value: 'Mini Tournament' },
    });
    fireEvent.change(screen.getByLabelText(/Max Players/i), {
      target: { value: '24' },
    });
    fireEvent.change(screen.getByLabelText(/Entry Price/i), {
      target: { value: '450' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Create Tournament/i }));

    await waitFor(() => {
      expect(screen.getByText('Alpha Mini Smash')).toBeTruthy();
    });

    // Clicking anywhere on the tournament card opens AdminTournamentDetailsPage
    fireEvent.click(screen.getByText('Alpha Mini Smash'));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Back to Tournaments/i })).toBeTruthy();
      expect(screen.getByText(/Registered Players & Entries/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Public Page/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /QR Code/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /JSON/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Export CSV/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Duplicate/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Cancel Event/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Delete$/i })).toBeTruthy();
    });

    // Edit Tournament from inside AdminTournamentDetailsPage and save returns to details
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
    await waitFor(() => {
      expect(screen.getByText('Edit Tournament')).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText(/Tournament Name/i), {
      target: { value: 'Alpha Mini Smash v2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getByText('Alpha Mini Smash v2')).toBeTruthy();
      expect(screen.getByRole('button', { name: /Back to Tournaments/i })).toBeTruthy();
    });

    // Return to Tournaments list, then Delete Tournament
    fireEvent.click(screen.getByRole('button', { name: /Back to Tournaments/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Delete Alpha Mini Smash v2/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /Delete Alpha Mini Smash v2/i }));
    await waitFor(() => {
      expect(screen.getAllByText('Delete Tournament').length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Delete Tournament$/i }));

    await waitFor(() => {
      expect(screen.queryByText('Alpha Mini Smash v2')).toBeNull();
    });
  });

  it('restricts Super Admin to read-only monitoring in Tournaments tab', async () => {
    render(
      <AdminDashboard
        setView={vi.fn()}
        user={superAdminUser as any}
        onLogout={vi.fn()}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: /Tournaments/i })[0]);

    await waitFor(() => {
      expect(screen.getByText('Beta Secret Cup')).toBeTruthy();
      expect(screen.getByText('Read-Only Monitoring')).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: /Create Tournament/i })).toBeNull();
  });
});
