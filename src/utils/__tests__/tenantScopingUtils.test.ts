import { describe, it, expect } from 'vitest';
import {
  isCourtAssociatedWithCompany,
  isEventInTargetCompany,
  isBookingInTargetCompany,
  deduplicateById,
  resolveCheckoutStatus,
  buildCompanyScopedUsers,
} from '../tenantScopingUtils';
import type { Booking, Company, Court, TournamentRegistration, UserAccount } from '../../components/admin/adminTypes';
import type { OpenPlayEvent } from '../../components/OpenPlayDetails';

const companyA: Company = {
  id: 'comp-a',
  name: 'Alpha Pickleball Club',
  address: 'Manila, Philippines',
  clientAdminEmail: 'admin.a@alpha.com',
  createdAt: '2026-12-01T00:00:00Z',
  status: 'active',
};

const companyB: Company = {
  id: 'comp-b',
  name: 'Beta Pickleball Club',
  address: 'Cebu, Philippines',
  clientAdminEmail: 'admin.b@beta.com',
  createdAt: '2026-12-01T00:00:00Z',
  status: 'active',
};

const courtA: Court = {
  id: 'court-a1',
  name: 'Alpha Court 1',
  type: 'Indoor Acrylic',
  dayPrice: 200,
  nightPrice: 300,
  location: 'Manila',
  companyId: 'comp-a',
  ownerCompanyName: 'Alpha Pickleball Club',
  ownerEmail: 'admin.a@alpha.com',
  ownerId: 'uid-a',
};

const courtB: Court = {
  id: 'court-b1',
  name: 'Beta Court 1',
  type: 'Outdoor Cushion',
  dayPrice: 150,
  nightPrice: 250,
  location: 'Cebu',
  companyId: 'comp-b',
  ownerCompanyName: 'Beta Pickleball Club',
  ownerEmail: 'admin.b@beta.com',
  ownerId: 'uid-b',
};

const eventA: OpenPlayEvent = {
  id: 'ev-a1',
  title: 'Alpha Friday Open Play',
  eventDate: '2026-12-10',
  startTime: '18:00',
  endTime: '21:00',
  category: 'Open to All',
  description: '',
  maxParticipants: 16,
  registrationFee: 200,
  companyId: 'comp-a',
  companyName: 'Alpha Pickleball Club',
  courtIds: ['court-a1'],
  createdByUid: 'uid-a',
  createdByEmail: 'admin.a@alpha.com',
  createdAt: '2026-12-01T00:00:00Z',
  status: 'active',
};

const bookingA: Booking = {
  id: 'bk-a1',
  courtId: 'court-a1',
  courtName: 'Alpha Court 1',
  companyId: 'comp-a',
  ownerCompanyName: 'Alpha Pickleball Club',
  ownerEmail: 'admin.a@alpha.com',
  date: '2026-12-10',
  slots: ['06:00 PM - 07:00 PM'],
  totalCost: 300,
  status: 'pending',
  paymentMethod: 'gcash',
  paymentStatus: 'pending_verification',
  user: { name: 'Player 1', email: 'p1@test.com' },
  createdAt: '2026-12-01T00:00:00Z',
};

describe('Multi-tenant isolation (Company A vs Company B)', () => {
  it('shows Company A courts to Company A and hides them from Company B', () => {
    expect(isCourtAssociatedWithCompany(courtA, companyA)).toBe(true);
    expect(isCourtAssociatedWithCompany(courtA, companyB)).toBe(false);
    expect(isCourtAssociatedWithCompany(courtB, companyB)).toBe(true);
    expect(isCourtAssociatedWithCompany(courtB, companyA)).toBe(false);
  });

  it('shows Company A Open Play events to Company A and hides them from Company B', () => {
    expect(
      isEventInTargetCompany(eventA, {
        isSuperAdmin: false,
        targetScopedCompany: companyA,
        effectiveAdminCourtIds: new Set(['court-a1']),
        currentUserEmail: 'admin.a@alpha.com',
      })
    ).toBe(true);

    expect(
      isEventInTargetCompany(eventA, {
        isSuperAdmin: false,
        targetScopedCompany: companyB,
        effectiveAdminCourtIds: new Set(['court-b1']),
        currentUserEmail: 'admin.b@beta.com',
      })
    ).toBe(false);
  });

  it('shows Company A bookings to Company A and hides them from Company B', () => {
    expect(
      isBookingInTargetCompany(bookingA, {
        isSuperAdmin: false,
        targetScopedCompany: companyA,
        effectiveAdminCourtIds: new Set(['court-a1']),
        effectiveAdminCourts: [courtA],
        effectiveAdminMatrixEvents: [eventA],
        currentUserEmail: 'admin.a@alpha.com',
        currentUserUid: 'uid-a',
      })
    ).toBe(true);

    expect(
      isBookingInTargetCompany(bookingA, {
        isSuperAdmin: false,
        targetScopedCompany: companyB,
        effectiveAdminCourtIds: new Set(['court-b1']),
        effectiveAdminCourts: [courtB],
        effectiveAdminMatrixEvents: [],
        currentUserEmail: 'admin.b@beta.com',
        currentUserUid: 'uid-b',
      })
    ).toBe(false);
  });

  it('allows Super Admin with no company filter to see all bookings and events', () => {
    expect(
      isBookingInTargetCompany(bookingA, {
        isSuperAdmin: true,
        targetScopedCompany: null,
        effectiveAdminCourtIds: new Set(),
        effectiveAdminCourts: [],
        effectiveAdminMatrixEvents: [],
      })
    ).toBe(true);
  });
});

describe('Registration deduplication', () => {
  it('collapses duplicate entries with the same id into a single entry', () => {
    const first = { id: 'reg-1', playerName: 'Juan Dela Cruz', status: 'approved' };
    const duplicate = { id: 'reg-1', playerName: 'Juan Dela Cruz', status: 'approved' };
    const second = { id: 'reg-2', playerName: 'Maria Clara', status: 'pending' };

    const result = deduplicateById([first, duplicate, second]);
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.id)).toEqual(['reg-1', 'reg-2']);
  });
});

describe('Checkout status precedence', () => {
  it('treats pending status as pending even if legacy paymentStatus is paid', () => {
    const res = resolveCheckoutStatus({ status: 'pending', paymentStatus: 'paid' });
    expect(res.isPending).toBe(true);
    expect(res.isApproved).toBe(false);
    expect(res.isCancelled).toBe(false);
  });

  it('treats missing status and paymentStatus as pending (never auto-approved)', () => {
    const res = resolveCheckoutStatus({});
    expect(res.isPending).toBe(true);
    expect(res.isApproved).toBe(false);
  });

  it('marks approved + paid as approved', () => {
    const res = resolveCheckoutStatus({ status: 'approved', paymentStatus: 'paid' });
    expect(res.isApproved).toBe(true);
    expect(res.isPending).toBe(false);
  });

  it('marks cancelled or failed as cancelled', () => {
    const res = resolveCheckoutStatus({ status: 'cancelled', paymentStatus: 'failed' });
    expect(res.isCancelled).toBe(true);
    expect(res.isApproved).toBe(false);
    expect(res.isPending).toBe(false);
  });

  it('strictly hides Company A event/tournament from Company B even if createdByEmail or companyName matches', () => {
    const compATournament = {
      id: 'trn-a1',
      title: 'Alpha Cup',
      eventDate: '2099-12-20',
      startTime: '08:00',
      endTime: '17:00',
      category: 'Open to All',
      description: '',
      maxParticipants: 16,
      registrationFee: 500,
      companyId: 'comp-a',
      companyName: 'Beta Pickleball Club',
      createdByEmail: 'admin.b@beta.com',
      createdAt: '2026-12-01T00:00:00Z',
      status: 'active',
    } as OpenPlayEvent;

    const visibleToB = isEventInTargetCompany(compATournament, {
      isSuperAdmin: false,
      targetScopedCompany: companyB,
      effectiveAdminCourtIds: new Set(['court-b1']),
      currentUserEmail: 'admin.b@beta.com',
    });

    expect(visibleToB).toBe(false);
  });

  it('includes company-associated players from court bookings, Open Play, and Tournaments (including walk-ins) while isolating other companies', () => {
    const users: UserAccount[] = [
      { uid: 'staff-a', name: 'Staff A', email: 'admin.a@alpha.com', role: 'client_admin', companyId: 'comp-a' },
      { uid: 'player-court', name: 'Court Renter', email: 'renter@test.com', role: 'player' },
      { uid: 'player-op', name: 'OP Player', email: 'op@test.com', role: 'player' },
      { uid: 'player-other', name: 'Beta Only Player', email: 'betaonly@test.com', role: 'player' },
    ];

    const bookingsA: Booking[] = [
      {
        id: 'bk-1',
        courtId: 'court-a1',
        courtName: 'Alpha Court 1',
        companyId: 'comp-a',
        date: '2026-12-20',
        slots: ['08:00 AM - 09:00 AM'],
        totalCost: 200,
        status: 'approved',
        createdAt: '2026-12-20T00:00:00Z',
        user: { uid: 'player-court', name: 'Court Renter', email: 'renter@test.com' },
      },
    ];

    const openPlayRegsA = [
      { id: 'opr-1', userId: 'player-op', playerName: 'OP Player', playerEmail: 'op@test.com' },
    ];

    const tournamentRegsA: TournamentRegistration[] = [
      {
        id: 'treg-1',
        tournamentId: 'trn-1',
        tournamentName: 'Alpha Mini',
        matchFormat: 'doubles',
        primaryPlayer: {
          name: 'Walkin Primary',
          email: 'walkin.primary@test.com',
          phone: '09171112222',
          isRegisteredUser: false,
          emailVerified: false,
        },
        partnerPlayer: {
          name: 'Walkin Partner',
          email: 'walkin.partner@test.com',
          phone: '09181112222',
          isRegisteredUser: false,
          emailVerified: false,
        },
        totalPlayers: 2,
        totalAmount: 1000,
        paymentMethod: 'gcash',
        paymentStatus: 'paid',
        status: 'confirmed',
        companyId: 'comp-a',
        createdAt: '2026-12-20T00:00:00Z',
      },
    ];

    const scopedA = buildCompanyScopedUsers({
      users,
      isSuperAdmin: false,
      targetScopedCompany: companyA,
      isStaffMember: (u) => u.companyId === 'comp-a',
      bookings: bookingsA,
      openPlayRegistrations: openPlayRegsA,
      tournamentRegistrations: tournamentRegsA,
    });

    const emails = scopedA.map((u) => u.email);
    expect(emails).toContain('admin.a@alpha.com');
    expect(emails).toContain('renter@test.com');
    expect(emails).toContain('op@test.com');
    expect(emails).toContain('walkin.primary@test.com');
    expect(emails).toContain('walkin.partner@test.com');
    expect(emails).not.toContain('betaonly@test.com');
  });
});

