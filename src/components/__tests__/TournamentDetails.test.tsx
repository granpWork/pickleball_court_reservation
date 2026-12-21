import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TournamentDetails } from '../TournamentDetails';
import type { TournamentEvent } from '../admin/adminTypes';
import * as emailService from '../../services/emailService';

vi.mock('../../firebase', () => ({
  db: null,
  auth: null,
  analytics: null,
  isFirebaseConfigured: false,
}));

const sendVerificationSpy = vi
  .spyOn(emailService, 'sendTournamentPlayerVerificationEmail')
  .mockResolvedValue({ success: true, message: 'sent' });

const doublesDuprTournament: TournamentEvent = {
  id: 'trn-doubles-1',
  name: 'Makati Mini Doubles DUPR',
  tournamentType: 'Mini Tournament',
  matchFormat: 'doubles',
  eventDate: '2099-12-28',
  startTime: '08:00',
  endTime: '17:00',
  maxPlayers: 16,
  entryPrice: 500,
  description: 'Doubles tournament requiring DUPR',
  guidelines: 'Check in 30 minutes before first match.',
  posterImageUrl: 'data:image/png;base64,poster',
  location: 'Makati City',
  isDupr: true,
  status: 'active',
  companyId: 'comp-a',
  companyName: 'Alpha Pickleball Club',
  createdAt: '2026-12-01T00:00:00Z',
};

describe('TournamentDetails Registration, Partner & Email Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sendVerificationSpy.mockClear();
    localStorage.setItem('picklepoint_users', JSON.stringify([
      { uid: 'u-registered', name: 'Registered Player', email: 'registered@test.com', role: 'player' },
    ]));
  });

  it('requires DUPR ID for both primary and +1 partner in Doubles DUPR tournament and emails unregistered emails', async () => {
    const { container } = render(
      <TournamentDetails
        tournament={doublesDuprTournament}
        user={{ uid: 'u-registered', name: 'Registered Player', email: 'registered@test.com', phone: '09171112222' }}
        onBack={vi.fn()}
        onNavigateToLogin={vi.fn()}
      />
    );

    // Step 0: Event Details Showcase (poster, complete details, Register CTA)
    expect(screen.getByAltText('Makati Mini Doubles DUPR')).toBeTruthy();
    expect(screen.getByText('Check in 30 minutes before first match.')).toBeTruthy();
    expect(screen.getByText(/Team Total \(\+1 Partner\):/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Register Team \(\+1 Partner\)/i }));

    // Total Entry should be 500 * 2 = 1,000 for Doubles (+1 Partner)
    expect(screen.getAllByText('₱1,000').length).toBeGreaterThan(0);

    // Share Event button and Include +1 Partner checkbox should not be rendered
    expect(screen.queryByRole('button', { name: /Share Event/i })).toBeNull();
    expect(screen.queryByText(/Include \+1 Partner/i)).toBeNull();

    // Fill Partner fields WITHOUT Partner DUPR ID -> form should block proceeding
    const duprInputs = screen.getAllByPlaceholderText('e.g. G7MKLM');
    expect(duprInputs.length).toBe(2);

    fireEvent.change(screen.getByPlaceholderText('Maria Santos'), { target: { value: 'New Partner' } });
    fireEvent.change(screen.getByPlaceholderText('09189998888'), { target: { value: '09189998888' } });
    fireEvent.change(screen.getByPlaceholderText('partner@example.com'), { target: { value: 'newpartner@test.com' } });
    fireEvent.change(duprInputs[0], { target: { value: 'G7MKLM' } });

    const form1 = container.querySelector('form')!;
    fireEvent.submit(form1);
    expect(screen.getByText(/DUPR ID is required for your \+1 partner/i)).toBeTruthy();

    // Provide Partner DUPR ID -> proceed to Step 2
    fireEvent.change(duprInputs[1], { target: { value: 'H8NKMP' } });
    fireEvent.submit(form1);

    await waitFor(() => {
      expect(screen.getByText(/Step 2: GCash Payment Details/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /I've Paid, Enter Reference & Receipt/i }));

    await waitFor(() => {
      expect(screen.getByText(/Step 3: Reference Code & Receipt/i)).toBeTruthy();
    });

    // Enter 13-digit GCash Ref & upload fake receipt
    fireEvent.change(screen.getByPlaceholderText('9043 231 523444'), { target: { value: '9043231523444' } });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const fakeFile = new File(['receipt'], 'receipt.png', { type: 'image/png' });
    class MockFileReader {
      result = 'data:image/png;base64,ZmFrZQ==';
      onloadend: (() => void) | null = null;
      readAsDataURL() {
        this.onloadend?.();
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
    fireEvent.change(fileInput, { target: { files: [fakeFile] } });

    const form2 = container.querySelector('form')!;
    fireEvent.submit(form2);

    await waitFor(() => {
      expect(screen.getByText(/Tournament Registration Submitted!/i)).toBeTruthy();
    });

    // Primary email IS registered -> should NOT receive verification email
    // Partner email is NOT registered -> MUST receive verification email
    expect(sendVerificationSpy).toHaveBeenCalledTimes(1);
    expect(sendVerificationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: 'newpartner@test.com',
        playerName: 'New Partner',
        roleLabel: 'Partner (+1 Guest)',
      })
    );

    vi.unstubAllGlobals();
  });

  it('prevents registering more than 1 time per player per tournament', () => {
    localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify([
      {
        id: 'treg-existing',
        tournamentId: 'trn-doubles-1',
        tournamentName: 'Makati Mini Doubles DUPR',
        matchFormat: 'doubles',
        userId: 'u-registered',
        primaryPlayer: {
          name: 'Registered Player',
          email: 'registered@test.com',
          phone: '09171112222',
          isRegisteredUser: true,
          emailVerified: true,
        },
        totalPlayers: 2,
        totalAmount: 1000,
        paymentMethod: 'gcash',
        paymentStatus: 'pending_verification',
        status: 'pending',
        createdAt: '2026-12-02T00:00:00Z',
      },
    ]));

    render(
      <TournamentDetails
        tournament={doublesDuprTournament}
        user={{ uid: 'u-registered', name: 'Registered Player', email: 'registered@test.com' }}
        onBack={vi.fn()}
        onNavigateToLogin={vi.fn()}
      />
    );

    const submitBtn = screen.getByRole('button', { name: /Already Registered/i }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
  });

  it('redirects unauthenticated player to login and auto-opens Step 1 once logged in', () => {
    const onNavigateToLogin = vi.fn();

    const { rerender } = render(
      <TournamentDetails
        tournament={doublesDuprTournament}
        user={null}
        onBack={vi.fn()}
        onNavigateToLogin={onNavigateToLogin}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Register Team \(\+1 Partner\)/i }));

    expect(onNavigateToLogin).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('picklepoint_pending_tournament_id')).toBe('trn-doubles-1');
    expect(localStorage.getItem('picklepoint_pending_tournament_autostep')).toBe('trn-doubles-1');

    // Simulate returning after login/signup -> Step 1 opens automatically with user details filled
    rerender(
      <TournamentDetails
        tournament={doublesDuprTournament}
        user={{ uid: 'u-new', name: 'New Player', email: 'new@test.com', phone: '09170001111', duprId: 'G7MKLM' }}
        onBack={vi.fn()}
        onNavigateToLogin={onNavigateToLogin}
      />
    );

    expect(screen.getByText(/Step 1: Contact Details & Partner/i)).toBeTruthy();
    expect((screen.getByDisplayValue('New Player') as HTMLInputElement).value).toBe('New Player');
    expect((screen.getByDisplayValue('G7MKLM') as HTMLInputElement).value).toBe('G7MKLM');
    expect(localStorage.getItem('picklepoint_pending_tournament_autostep')).toBeNull();
  });
});
