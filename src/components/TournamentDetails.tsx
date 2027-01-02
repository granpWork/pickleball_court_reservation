import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Trophy,
  Calendar,
  Clock,
  MapPin,
  Users,
  ShieldCheck,
  Upload,
  X,
  Check,
  Loader2,
  UserPlus,
  MailCheck,
  AlertCircle,
  Building2,
  Globe,
  CheckCircle2,
  FileText,
  ZoomIn,
  Copy,
  QrCode,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import {
  resolveVenueNotificationRecipients,
  sendNewCheckoutAdminNotificationEmail,
  sendTournamentPlayerVerificationEmail,
  sendTournamentRegistrationEmail,
} from '../services/emailService';
import { FormattedText } from '../utils/formattedTextUtils';
import { compressImageFileToDataUrl } from '../utils/imageCompressionUtils';
import type {
  TournamentEvent,
  TournamentParticipant,
  TournamentRegistration,
} from './admin/adminTypes';

interface TournamentDetailsProps {
  tournament: TournamentEvent;
  user: {
    uid?: string;
    name?: string;
    email?: string;
    phone?: string;
    duprId?: string;
  } | null;
  onBack: () => void;
  onNavigateToLogin: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatGcashReference(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 4) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
}

function formatTime12h(timeStr?: string): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return timeStr;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr || '00'} ${ampm}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefinedDeep(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

export const TournamentDetails: React.FC<TournamentDetailsProps> = ({
  tournament,
  user,
  onBack,
  onNavigateToLogin,
}) => {
  const isDoubles = tournament.matchFormat === 'doubles';
  const requiresDupr = Boolean(tournament.isDupr);

  const [registrations, setRegistrations] = useState<TournamentRegistration[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_tournament_registrations');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });

  // 0 = Event Details Showcase
  // 1 = Step 1: Player & Partner Details
  // 2 = Step 2: GCash Payment Account & QR
  // 3 = Step 3: Reference Number & Receipt Upload
  // 4 = Confirmation & Email Verification Notices
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [copiedGcashNum, setCopiedGcashNum] = useState(false);
  const [isGuidelinesExpanded, setIsGuidelinesExpanded] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('expandGuidelines') === '1' || window.location.hash === '#tournament-guidelines') {
      setIsGuidelinesExpanded(true);
      setTimeout(() => {
        document.getElementById('tournament-guidelines')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !db || !tournament.id) return;
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'tournament_registrations'), where('tournamentId', '==', tournament.id))
        );
        if (cancelled) return;
        const remoteRegs = snap.docs.map((d) => ({ ...(d.data() as TournamentRegistration), id: d.id }));
        setRegistrations((prev) => {
          const map = new Map<string, TournamentRegistration>();
          prev.forEach((r) => {
            if (r?.id) map.set(r.id, r);
          });
          remoteRegs.forEach((r) => {
            if (r?.id) map.set(r.id, r);
          });
          const merged = Array.from(map.values());
          try {
            localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      } catch (err) {
        console.warn('Failed to fetch tournament registrations from Firestore:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tournament.id]);

  const isLongGuidelines = useMemo(() => {
    const text = tournament.guidelines?.trim() || '';
    return text.length > 220 || text.split('\n').length > 4;
  }, [tournament.guidelines]);

  const initialDuprVal =
    user?.duprId ||
    (typeof window !== 'undefined' ? localStorage.getItem('picklepoint_user_duprId') || '' : '');

  // Primary Player Fields
  const [primaryName, setPrimaryName] = useState(user?.name || '');
  const [primaryPhone, setPrimaryPhone] = useState(user?.phone || '');
  const [primaryEmail, setPrimaryEmail] = useState(user?.email || '');
  const [primaryDuprId, setPrimaryDuprId] = useState(initialDuprVal);

  useEffect(() => {
    const cachedDupr =
      user?.duprId ||
      (typeof window !== 'undefined' ? localStorage.getItem('picklepoint_user_duprId') || '' : '');
    if (cachedDupr) setPrimaryDuprId((prev) => prev || cachedDupr);
    if (!user) return;
    if (user.name) setPrimaryName((prev) => prev || user.name || '');
    if (user.phone) setPrimaryPhone((prev) => prev || user.phone || '');
    if (user.email) setPrimaryEmail((prev) => prev || user.email || '');
  }, [user]);

  // +1 Partner Fields (always required for Doubles)
  const [partnerName, setPartnerName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [partnerEmail, setPartnerEmail] = useState('');

  // GCash Checkout Fields
  const [gcashReferenceNumber, setGcashReferenceNumber] = useState('');
  const [receiptImageUrl, setReceiptImageUrl] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationNotices, setVerificationNotices] = useState<string[]>([]);

  const tournamentRegs = useMemo(
    () => registrations.filter((r) => r.tournamentId === tournament.id && r.status !== 'cancelled'),
    [registrations, tournament.id]
  );

  const existingUserReg = useMemo(() => {
    const uEmail = (user?.email || primaryEmail || '').trim().toLowerCase();
    return tournamentRegs.find(
      (r) =>
        (user?.uid && r.userId === user.uid) ||
        (uEmail && r.primaryPlayer.email.toLowerCase() === uEmail) ||
        (uEmail && r.partnerPlayer?.email?.toLowerCase() === uEmail)
    );
  }, [tournamentRegs, user?.uid, user?.email, primaryEmail]);

  const alreadyRegistered = Boolean(existingUserReg);
  const isVerifiedJoining = existingUserReg?.paymentStatus === 'paid';
  const isPendingJoining = Boolean(existingUserReg && existingUserReg.paymentStatus === 'pending_verification');

  const filledSpots = useMemo(
    () =>
      tournamentRegs.reduce(
        (sum, r) => sum + Math.max(r.totalPlayers || 1, r.partnerPlayer ? 2 : 1),
        0
      ),
    [tournamentRegs]
  );
  const spotsRemaining = Math.max(0, tournament.maxPlayers - filledSpots);
  const totalPlayers: 1 | 2 = isDoubles ? 2 : 1;
  const isFull = spotsRemaining < totalPlayers;

  useEffect(() => {
    if (!user || alreadyRegistered || isFull) return;
    try {
      const autoStepId = localStorage.getItem('picklepoint_pending_tournament_autostep');
      if (autoStepId === tournament.id) {
        localStorage.removeItem('picklepoint_pending_tournament_autostep');
        setStep(1);
      }
    } catch (e) {}
  }, [user, tournament.id, alreadyRegistered, isFull]);

  const capacityPercent = tournament.maxPlayers > 0
    ? Math.min(100, Math.round((filledSpots / tournament.maxPlayers) * 100))
    : 0;

  const totalAmount = tournament.entryPrice * totalPlayers;

  const handleCopyGcashNumber = () => {
    if (!tournament.gcashNumber) return;
    try { navigator.clipboard?.writeText(tournament.gcashNumber); } catch (e) {}
    setCopiedGcashNum(true);
    setTimeout(() => setCopiedGcashNum(false), 2000);
  };

  const handleStartRegistration = () => {
    if (alreadyRegistered || isFull) return;
    if (!user) {
      try {
        localStorage.setItem('picklepoint_pending_tournament_id', tournament.id);
        localStorage.setItem('picklepoint_pending_tournament_autostep', tournament.id);
      } catch (e) {}
      onNavigateToLogin();
      return;
    }
    setStep(1);
  };

  const validateStep1 = (): boolean => {
    setErrorMessage(null);
    if (alreadyRegistered) {
      setErrorMessage('You have already registered for this tournament. Only 1 registration per player is allowed.');
      return false;
    }
    if (!primaryName.trim()) {
      setErrorMessage('Primary player full name is required.');
      return false;
    }
    if (!primaryPhone.trim() || primaryPhone.replace(/\D/g, '').length < 10) {
      setErrorMessage('Primary player valid mobile number is required.');
      return false;
    }
    if (!EMAIL_REGEX.test(primaryEmail.trim())) {
      setErrorMessage('Primary player valid email address is required.');
      return false;
    }
    if (requiresDupr && !primaryDuprId.trim()) {
      setErrorMessage('DUPR ID is required for the primary player in this DUPR tournament.');
      return false;
    }

    if (isDoubles) {
      if (!partnerName.trim()) {
        setErrorMessage('Partner full name is required.');
        return false;
      }
      if (!partnerPhone.trim() || partnerPhone.replace(/\D/g, '').length < 10) {
        setErrorMessage('Partner valid mobile number is required.');
        return false;
      }
      if (!EMAIL_REGEX.test(partnerEmail.trim())) {
        setErrorMessage('Partner valid email address is required.');
        return false;
      }
      if (partnerEmail.trim().toLowerCase() === primaryEmail.trim().toLowerCase()) {
        setErrorMessage('Partner email address must be different from primary player email.');
        return false;
      }
      const pNorm = partnerEmail.trim().toLowerCase();
      const partnerAlreadyInTournament = tournamentRegs.some(
        (r) =>
          r.primaryPlayer.email.toLowerCase() === pNorm ||
          r.partnerPlayer?.email?.toLowerCase() === pNorm
      );
      if (partnerAlreadyInTournament) {
        setErrorMessage(`Your partner (${partnerEmail.trim()}) is already registered for this tournament.`);
        return false;
      }
    }

    if (filledSpots + totalPlayers > tournament.maxPlayers) {
      setErrorMessage(`Not enough remaining slots (${spotsRemaining} left).`);
      return false;
    }
    return true;
  };

  const handleContinueFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) return;
    if (totalAmount === 0) {
      setStep(3);
    } else {
      setStep(2);
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    try {
      const compressedDataUrl = await compressImageFileToDataUrl(file);
      setReceiptImageUrl(compressedDataUrl);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to process receipt image. Please try a smaller screenshot.'
      );
    }
  };

  const lookupRegisteredEmails = async (): Promise<Set<string>> => {
    const registered = new Set<string>();
    try {
      const localUsersStr = localStorage.getItem('picklepoint_users');
      if (localUsersStr) {
        const parsed = JSON.parse(localUsersStr);
        if (Array.isArray(parsed)) {
          parsed.forEach((u: { email?: string }) => {
            if (u.email) registered.add(u.email.trim().toLowerCase());
          });
        }
      }
    } catch (e) {}

    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, 'users'));
        snap.forEach((d) => {
          const email = (d.data() as { email?: string }).email;
          if (email) registered.add(email.trim().toLowerCase());
        });
      } catch (err) {
        console.warn('Failed to query users for email verification check:', err);
      }
    }
    return registered;
  };

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!validateStep1()) return;

    if (totalAmount > 0) {
      const rawDigits = gcashReferenceNumber.replace(/\D/g, '');
      if (rawDigits.length !== 13) {
        setErrorMessage('Please enter a valid 13-digit GCash reference number.');
        return;
      }
      if (!receiptImageUrl) {
        setErrorMessage('Please upload your GCash payment receipt screenshot.');
        return;
      }
      if (receiptImageUrl.length > 950_000) {
        setErrorMessage('Your receipt image is too large. Please remove and re-upload a smaller screenshot.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      // Live Firestore capacity re-check to prevent concurrent over-booking
      if (isFirebaseConfigured && db && tournament.maxPlayers > 0) {
        try {
          const liveSnap = await getDocs(
            query(collection(db, 'tournament_registrations'), where('tournamentId', '==', tournament.id))
          );
          const liveFilled = liveSnap.docs.reduce((sum, d) => {
            const data = d.data() as { status?: string; totalPlayers?: number; partnerPlayer?: unknown };
            if (data.status === 'cancelled') return sum;
            return sum + Math.max(data.totalPlayers || 1, data.partnerPlayer ? 2 : 1);
          }, 0);
          const liveRemaining = Math.max(0, tournament.maxPlayers - liveFilled);
          if (liveRemaining < totalPlayers) {
            setErrorMessage(
              liveRemaining === 0
                ? 'This tournament is now full. No remaining slots are available.'
                : `Not enough remaining slots (${liveRemaining} left; ${totalPlayers} required).`
            );
            setIsSubmitting(false);
            return;
          }
        } catch (capErr) {
          console.warn('Live tournament capacity check warning:', capErr);
        }
      }

      const registeredEmails = await lookupRegisteredEmails();
      const regId = `treg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

      const pEmailNorm = primaryEmail.trim().toLowerCase();
      const primaryIsRegistered = registeredEmails.has(pEmailNorm);
      const primaryToken = primaryIsRegistered
        ? undefined
        : `tv-${Date.now()}-p-${Math.random().toString(36).substring(2, 8)}`;

      const primaryPlayer: TournamentParticipant = {
        name: primaryName.trim(),
        email: pEmailNorm,
        phone: primaryPhone.trim(),
        ...(primaryDuprId.trim() ? { duprId: primaryDuprId.trim() } : {}),
        isRegisteredUser: primaryIsRegistered,
        emailVerified: primaryIsRegistered,
        ...(primaryToken ? { verificationToken: primaryToken } : {}),
      };

      let partnerPlayer: TournamentParticipant | undefined;
      if (isDoubles) {
        const gEmailNorm = partnerEmail.trim().toLowerCase();
        const partnerIsRegistered = registeredEmails.has(gEmailNorm);
        const partnerToken = partnerIsRegistered
          ? undefined
          : `tv-${Date.now()}-g-${Math.random().toString(36).substring(2, 8)}`;

        partnerPlayer = {
          name: partnerName.trim(),
          email: gEmailNorm,
          phone: partnerPhone.trim(),
          isRegisteredUser: partnerIsRegistered,
          emailVerified: partnerIsRegistered,
          ...(partnerToken ? { verificationToken: partnerToken } : {}),
        };
      }

      const registration: TournamentRegistration = stripUndefinedDeep({
        id: regId,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        matchFormat: tournament.matchFormat,
        ...(user?.uid ? { userId: user.uid } : {}),
        primaryPlayer,
        ...(partnerPlayer ? { partnerPlayer } : {}),
        totalPlayers,
        totalAmount,
        paymentMethod: totalAmount > 0 ? 'gcash' : 'free',
        paymentStatus: totalAmount > 0 ? 'pending_verification' : 'paid',
        ...(totalAmount > 0 ? { gcashReferenceNumber } : {}),
        ...(totalAmount > 0 && receiptImageUrl ? { receiptImageUrl } : {}),
        status: totalAmount > 0 ? 'pending' : 'confirmed',
        ...(tournament.companyId ? { companyId: tournament.companyId } : {}),
        ...(tournament.companyName ? { companyName: tournament.companyName } : {}),
        createdAt: new Date().toISOString(),
      });

      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'tournament_registrations', regId), stripUndefinedDeep(registration));
      }

      const nextRegs = [...registrations, registration];
      setRegistrations(nextRegs);
      try {
        localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(nextRegs));
      } catch (e) {}

      // Send email verification to any unregistered primary or partner email
      const notices: string[] = [];
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bookpicklecourt.com';
      const guidelinesUrl = `${origin}/?tournamentId=${encodeURIComponent(tournament.id)}&expandGuidelines=1#tournament-guidelines`;
      const eventTimeStr = `${formatTime12h(tournament.startTime)} - ${formatTime12h(tournament.endTime)}`;

      // Send registration confirmation email to primary player & partner
      sendTournamentRegistrationEmail({
        toEmail: primaryPlayer.email,
        playerName: primaryPlayer.name,
        tournamentName: tournament.name,
        tournamentType: tournament.tournamentType,
        matchFormat: tournament.matchFormat,
        eventDate: tournament.eventDate,
        eventTime: eventTimeStr,
        venueLocation: tournament.location || tournament.companyName,
        totalAmount,
        paymentStatus: registration.paymentStatus,
        registrationId: regId,
        partnerName: partnerPlayer?.name,
        guidelinesUrl,
      }).catch((err) => console.warn('Tournament registration email failed:', err));

      if (partnerPlayer?.email) {
        sendTournamentRegistrationEmail({
          toEmail: partnerPlayer.email,
          playerName: partnerPlayer.name,
          tournamentName: tournament.name,
          tournamentType: tournament.tournamentType,
          matchFormat: tournament.matchFormat,
          eventDate: tournament.eventDate,
          eventTime: eventTimeStr,
          venueLocation: tournament.location || tournament.companyName,
          totalAmount,
          paymentStatus: registration.paymentStatus,
          registrationId: regId,
          partnerName: primaryPlayer.name,
          guidelinesUrl,
        }).catch((err) => console.warn('Partner tournament registration email failed:', err));
      }

      // Notify venue admins so they can review in Checkouts
      resolveVenueNotificationRecipients({
        companyId: tournament.companyId,
        companyName: tournament.companyName,
        notificationKey: 'notifyNewCheckouts',
      })
        .then((recipients) => {
          recipients.forEach((recipient) => {
            sendNewCheckoutAdminNotificationEmail({
              adminEmail: recipient.email,
              adminName: recipient.name,
              recipientRole: recipient.roleLabel,
              bookingType: 'tournament',
              itemTitle: tournament.name,
              bookingReference: regId,
              customerName: partnerPlayer ? `${primaryPlayer.name} & ${partnerPlayer.name}` : primaryPlayer.name,
              customerEmail: primaryPlayer.email,
              customerPhone: primaryPlayer.phone,
              date: tournament.eventDate,
              slots: [eventTimeStr],
              totalCost: totalAmount,
              paymentMethod: registration.paymentMethod,
              paymentStatus: registration.paymentStatus,
              gcashReferenceNumber: totalAmount > 0 ? gcashReferenceNumber : undefined,
              ownerCompanyName: tournament.companyName,
            }).catch(() => {});
          });
        })
        .catch(() => {});

      if (!primaryPlayer.isRegisteredUser && primaryPlayer.verificationToken) {
        await sendTournamentPlayerVerificationEmail({
          toEmail: primaryPlayer.email,
          playerName: primaryPlayer.name,
          tournamentName: tournament.name,
          tournamentType: tournament.tournamentType,
          matchFormat: tournament.matchFormat,
          eventDate: tournament.eventDate,
          roleLabel: 'Primary Player',
          verificationUrl: `${origin}/?verify_tournament_player=${encodeURIComponent(primaryPlayer.verificationToken)}`,
          registerUrl: `${origin}/?view=register&source=tournament&email=${encodeURIComponent(primaryPlayer.email)}&name=${encodeURIComponent(primaryPlayer.name)}`,
        });
        notices.push(`Verification email sent to ${primaryPlayer.email} (Primary Player).`);
      }

      if (partnerPlayer && !partnerPlayer.isRegisteredUser && partnerPlayer.verificationToken) {
        await sendTournamentPlayerVerificationEmail({
          toEmail: partnerPlayer.email,
          playerName: partnerPlayer.name,
          tournamentName: tournament.name,
          tournamentType: tournament.tournamentType,
          matchFormat: tournament.matchFormat,
          eventDate: tournament.eventDate,
          roleLabel: 'Partner (+1 Guest)',
          verificationUrl: `${origin}/?verify_tournament_player=${encodeURIComponent(partnerPlayer.verificationToken)}`,
          registerUrl: `${origin}/?view=register&source=tournament&email=${encodeURIComponent(partnerPlayer.email)}&name=${encodeURIComponent(partnerPlayer.name)}`,
        });
        notices.push(`Verification email sent to ${partnerPlayer.email} (Partner).`);
      }

      setVerificationNotices(notices);
      setStep(4);
    } catch (err) {
      console.error('Failed to submit tournament registration:', err);
      setErrorMessage('Failed to complete registration: ' + (err as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="pt-20 sm:pt-28 pb-24 sm:pb-20 px-3 sm:px-6 max-w-6xl mx-auto min-h-screen text-left">
      {/* Top Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4 sm:mb-5">
        <button
          type="button"
          onClick={step === 0 ? onBack : () => setStep(0)}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-brand-lime transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{step === 0 ? 'Back to Tournaments' : 'Back to Tournament Details'}</span>
        </button>
      </div>

      {/* STEP 0: FULL EVENT DETAILS SHOWCASE (Open Play Event Details Style) */}
      {step === 0 && (
        <div className="space-y-6 animate-fade-in">
          <div className="glass-panel border border-slate-800 rounded-3xl p-5 sm:p-8 bg-slate-900/50 relative overflow-hidden shadow-2xl">
            <div className="absolute top-0 right-0 w-96 h-96 bg-brand-lime/5 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Top Badges & Host Venue Pill */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                  <span className="inline-flex items-center gap-1.5 text-brand-lime">
                    <Trophy className="w-4 h-4" /> {tournament.tournamentType}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-black">
                    {isDoubles ? 'Doubles (Primary +1 Partner)' : 'Singles (1 Player)'}
                  </span>
                  {requiresDupr && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> DUPR RATED
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full bg-brand-lime/20 border border-brand-lime/40 text-brand-lime text-[10px] font-black flex items-center gap-1">
                    <Globe className="w-3 h-3" /> Live
                  </span>
                  {isVerifiedJoining && (
                    <span className="px-3 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 text-[10px] font-black flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> JOINING
                    </span>
                  )}
                  {isPendingJoining && (
                    <span className="px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[10px] font-black flex items-center gap-1">
                      <Clock className="w-3 h-3" /> PENDING VERIFICATION
                    </span>
                  )}
                </div>

                {tournament.companyName && (
                  <div className="flex items-center gap-2 py-1.5 px-3.5 rounded-full bg-slate-900/90 border border-slate-800 text-xs shadow-sm">
                    {tournament.companyLogoUrl ? (
                      <img
                        src={tournament.companyLogoUrl}
                        alt={tournament.companyName}
                        className="w-5 h-5 rounded-full object-cover border border-brand-lime/40 shrink-0"
                      />
                    ) : (
                      <Building2 className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                    )}
                    <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Hosted by</span>
                    <span className="text-xs font-black text-white">{tournament.companyName}</span>
                  </div>
                )}
              </div>

              {/* Event Title */}
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight tracking-tight">
                {tournament.name}
              </h1>

              {/* Poster Showcase */}
              {tournament.posterImageUrl && (
                <div
                  onClick={() => setLightboxImage(tournament.posterImageUrl!)}
                  className="relative group rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 max-h-[420px] cursor-pointer"
                >
                  <img
                    src={tournament.posterImageUrl}
                    alt={tournament.name}
                    className="w-full max-h-[420px] object-cover group-hover:scale-[1.01] transition-transform duration-300"
                  />
                  <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/75 border border-slate-700 text-xs font-bold text-white flex items-center gap-1.5 opacity-90 group-hover:opacity-100">
                    <ZoomIn className="w-3.5 h-3.5 text-brand-lime" />
                    <span>View Poster</span>
                  </div>
                </div>
              )}

              {/* Fee & Capacity Summary Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Entry Fee {isDoubles ? '(Per Player)' : ''}
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-brand-lime mt-0.5">
                    {tournament.entryPrice > 0 ? `₱${tournament.entryPrice.toLocaleString()}` : 'FREE ENTRY'}
                  </div>
                  {isDoubles && tournament.entryPrice > 0 && (
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Team Total (+1 Partner): <span className="text-white font-bold">₱{(tournament.entryPrice * 2).toLocaleString()}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Player Capacity</span>
                    <span className="font-bold text-white">
                      {filledSpots} / {tournament.maxPlayers} Players ({spotsRemaining} left)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-brand-lime transition-all"
                      style={{ width: `${capacityPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Complete Schedule & Venue Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-lime" /> Date
                  </div>
                  <div className="text-xs font-bold text-white">{tournament.eventDate}</div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand-lime" /> Time
                  </div>
                  <div className="text-xs font-bold text-white">
                    {formatTime12h(tournament.startTime)} - {formatTime12h(tournament.endTime)}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-brand-lime" /> Venue Location
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    {tournament.location || tournament.companyName || 'TBA'}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-brand-lime" /> Courts
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    {tournament.courtNames && tournament.courtNames.length > 0
                      ? tournament.courtNames.join(', ')
                      : 'Venue Courts'}
                  </div>
                </div>
              </div>

              {/* Description & Prizes */}
              {tournament.description && (
                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-brand-lime">
                    About This Tournament
                  </div>
                  <FormattedText
                    content={tournament.description}
                    className="text-xs sm:text-sm text-slate-300 leading-relaxed"
                  />
                </div>
              )}

              {/* Guidelines & Rules */}
              {tournament.guidelines && (
                <div
                  id="tournament-guidelines"
                  className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-brand-lime flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" /> Tournament Guidelines &amp; Rules
                    </div>
                    {isLongGuidelines && (
                      <button
                        type="button"
                        onClick={() => setIsGuidelinesExpanded((prev) => !prev)}
                        aria-expanded={isGuidelinesExpanded}
                        className="text-[11px] font-bold text-slate-400 hover:text-brand-lime flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>{isGuidelinesExpanded ? 'Collapse' : 'Expand'}</span>
                        {isGuidelinesExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  <div
                    className={
                      isLongGuidelines && !isGuidelinesExpanded
                        ? 'relative max-h-28 overflow-hidden'
                        : undefined
                    }
                  >
                    <FormattedText
                      content={tournament.guidelines}
                      className="text-xs sm:text-sm text-slate-300 leading-relaxed"
                    />
                    {isLongGuidelines && !isGuidelinesExpanded && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent"
                      />
                    )}
                  </div>

                  {isLongGuidelines && (
                    <button
                      type="button"
                      onClick={() => setIsGuidelinesExpanded((prev) => !prev)}
                      aria-expanded={isGuidelinesExpanded}
                      className="pt-1 text-xs font-extrabold text-brand-lime hover:text-lime-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{isGuidelinesExpanded ? 'Show Less' : 'Read Full Guidelines'}</span>
                      {isGuidelinesExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Rules & Guidelines Posters */}
              {tournament.rulesPosterUrls && tournament.rulesPosterUrls.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Rules &amp; Guidelines Posters
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {tournament.rulesPosterUrls.map((url, idx) => (
                      <div
                        key={idx}
                        onClick={() => setLightboxImage(url)}
                        className="relative group rounded-2xl overflow-hidden border border-slate-800 cursor-pointer aspect-video bg-slate-950"
                      >
                        <img
                          src={url}
                          alt={`Tournament guideline ${idx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Player Roster */}
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-[10px] font-black uppercase tracking-wider text-brand-lime flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Player Roster ({filledSpots} / {tournament.maxPlayers})
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">
                    {tournamentRegs.length} {tournamentRegs.length === 1 ? 'Entry' : 'Entries'}
                  </span>
                </div>

                {tournamentRegs.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No players registered yet. Be the first to join!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {tournamentRegs.map((reg, idx) => {
                      const isPaid = reg.paymentStatus === 'paid';
                      return (
                        <div
                          key={reg.id || idx}
                          className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start justify-between gap-2.5 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-white truncate">
                                {reg.primaryPlayer.name}
                              </span>
                              {reg.primaryPlayer.duprId && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                                  DUPR {reg.primaryPlayer.duprId}
                                </span>
                              )}
                            </div>
                            {reg.partnerPlayer && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-cyan-300">
                                <span>Partner: {reg.partnerPlayer.name}</span>
                                {reg.partnerPlayer.duprId && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                                    DUPR {reg.partnerPlayer.duprId}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                              isPaid
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {isPaid ? 'Confirmed' : 'Pending'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Registration CTA Banner */}
              {alreadyRegistered ? (
                <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-black uppercase tracking-wider text-emerald-300">
                        {isVerifiedJoining ? "You're In! Entry Confirmed" : 'Registration Submitted (Pending Verification)'}
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Only 1 registration per player is allowed for this tournament.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled
                    className="px-5 py-2.5 rounded-xl bg-slate-800 text-slate-400 text-xs font-extrabold uppercase tracking-wider cursor-not-allowed"
                  >
                    Already Registered
                  </button>
                </div>
              ) : (
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-t border-slate-800/80">
                  <div className="text-xs text-slate-400">
                    {isDoubles
                      ? 'Doubles Division: Register once for yourself and your +1 Partner.'
                      : 'Singles Division: Register 1 player spot.'}
                    {requiresDupr && ' DUPR ID required.'}
                  </div>
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={handleStartRegistration}
                    className="px-7 py-3.5 rounded-2xl bg-brand-lime text-dark-bg font-black text-xs sm:text-sm uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/20 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isFull ? 'Tournament Full' : isDoubles ? 'Register Team (+1 Partner)' : 'Register Now'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* OPEN PLAY-STYLE 2-COLUMN CHECKOUT (STEPS 1, 2, 3) */}
      {step >= 1 && step <= 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* MOBILE COMPACT SUMMARY BANNER */}
          <div className="lg:hidden glass-panel border border-slate-800 rounded-2xl p-3.5 bg-slate-900/60 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-brand-lime">
                {tournament.tournamentType} &bull; {isDoubles ? 'Doubles (+1)' : 'Singles'}
              </div>
              <div className="text-sm font-bold text-white truncate">{tournament.name}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {tournament.eventDate} &bull; {formatTime12h(tournament.startTime)} - {formatTime12h(tournament.endTime)}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Total</div>
              <div className="text-base font-black text-brand-lime">
                {totalAmount > 0 ? `₱${totalAmount.toLocaleString()}` : 'FREE'}
              </div>
            </div>
          </div>

          {/* LEFT COLUMN (7 cols): 3-Step Checkout Flow */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-5">
            {/* Step Progress Bar */}
            <div className="glass-panel border border-slate-800 rounded-2xl p-3.5 sm:p-4 bg-slate-900/50">
              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-bold mb-2">
                <span className={step === 1 ? 'text-brand-lime' : 'text-slate-400'}>1. Player &amp; Partner</span>
                <span className={step === 2 ? 'text-brand-lime' : 'text-slate-400'}>2. GCash Pay</span>
                <span className={step === 3 ? 'text-brand-lime' : 'text-slate-400'}>3. Receipt</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                <div
                  className="h-full bg-brand-lime transition-all duration-300"
                  style={{ width: `${(step / 3) * 100}%` }}
                />
              </div>
            </div>

            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-red-950/40 border border-red-800/60 text-xs text-red-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* STEP 1: Contact Details & Partner Options */}
            {step === 1 && (
              <form onSubmit={handleContinueFromStep1} className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-5 sm:space-y-6 bg-slate-900/40">
                <div>
                  <h2 className="text-lg font-bold text-white">Step 1: Contact Details &amp; Partner</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isDoubles
                      ? 'Provide your details and your +1 Partner details below.'
                      : 'Provide your player registration details below.'}
                  </p>
                </div>

                {/* Primary Player */}
                <div className="space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-brand-lime">Primary Player</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={primaryName}
                        onChange={(e) => setPrimaryName(e.target.value)}
                        placeholder="Juan Dela Cruz"
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        value={primaryPhone}
                        onChange={(e) => setPrimaryPhone(e.target.value)}
                        placeholder="09171234567"
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">Valid Email Address *</label>
                      <input
                        type="email"
                        required
                        value={primaryEmail}
                        onChange={(e) => setPrimaryEmail(e.target.value)}
                        placeholder="player@example.com"
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className={`text-xs font-bold ${requiresDupr ? 'text-amber-300' : 'text-slate-300'}`}>
                        DUPR ID {requiresDupr ? '*' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        required={requiresDupr}
                        value={primaryDuprId}
                        onChange={(e) => setPrimaryDuprId(e.target.value)}
                        placeholder="e.g. G7MKLM"
                        className={`w-full px-4 py-2.5 rounded-xl bg-slate-950 border text-sm text-white focus:outline-none ${
                          requiresDupr
                            ? 'border-amber-500/40 focus:border-amber-400'
                            : 'border-slate-800 focus:border-brand-lime'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                        <span className="text-[10px] text-slate-400">
                          {requiresDupr ? 'Required for this DUPR tournament.' : 'Optional DUPR profile ID.'}
                        </span>
                        <a
                          href="https://dashboard.dupr.com/signup"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-lime hover:underline"
                        >
                          <span>Don&apos;t have a DUPR account? Sign up</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                {/* +1 Partner Section (for Doubles - always required) */}
                {isDoubles && (
                  <div className="space-y-4 pt-4 border-t border-slate-800">
                    <h3 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4" /> +1 Partner (Doubles Teammate — Required)
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-300">Partner Full Name *</label>
                        <input
                          type="text"
                          required
                          value={partnerName}
                          onChange={(e) => setPartnerName(e.target.value)}
                          placeholder="Maria Santos"
                          className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-300">Partner Mobile Number *</label>
                        <input
                          type="tel"
                          required
                          value={partnerPhone}
                          onChange={(e) => setPartnerPhone(e.target.value)}
                          placeholder="09189998888"
                          className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <label className="text-xs font-bold text-slate-300">Partner Valid Email Address *</label>
                        <input
                          type="email"
                          required
                          value={partnerEmail}
                          onChange={(e) => setPartnerEmail(e.target.value)}
                          placeholder="partner@example.com"
                          className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
                        />
                        <p className="text-[10px] text-slate-400">
                          If your partner doesn&apos;t have an account yet, they&apos;ll receive an email link to register and add their DUPR ID.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-800 flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(0)}
                    className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 cursor-pointer text-center touch-manipulation"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isFull || alreadyRegistered}
                    className="w-full sm:w-auto px-6 py-3.5 sm:py-3 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 touch-manipulation"
                  >
                    <span>{alreadyRegistered ? 'Already Registered' : isFull ? 'Tournament Full' : 'Proceed to Payment'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2: GCASH PAYMENT ACCOUNT DETAILS */}
            {step === 2 && (
              <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-5 bg-slate-900/40">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-white">Step 2: GCash Payment Details</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Transfer <strong className="text-brand-lime">₱{totalAmount.toLocaleString()}</strong> to the official GCash account below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                  >
                    &larr; Edit Players
                  </button>
                </div>

                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-center gap-5">
                  {tournament.gcashQrCode ? (
                    <div
                      onClick={() => setLightboxImage(tournament.gcashQrCode!)}
                      className="w-36 h-36 bg-white p-2 rounded-2xl shrink-0 cursor-pointer hover:ring-2 hover:ring-brand-lime transition-all"
                      title="Click to enlarge QR Code"
                    >
                      <img src={tournament.gcashQrCode} alt="GCash QR" className="w-full h-full object-contain" />
                    </div>
                  ) : (
                    <div className="w-36 h-36 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-slate-500 shrink-0">
                      <QrCode className="w-8 h-8 mb-1" />
                      <span className="text-[10px]">No QR Uploaded</span>
                    </div>
                  )}

                  <div className="flex-1 space-y-2 text-xs text-center sm:text-left">
                    <div className="font-bold text-brand-lime uppercase tracking-wider">Official GCash Account</div>
                    <div className="text-white font-black text-base">{tournament.gcashName || 'Venue GCash Account'}</div>
                    <div className="flex items-center justify-center sm:justify-start gap-2">
                      <span className="text-slate-200 font-mono text-sm font-bold">
                        {tournament.gcashNumber || 'Check venue instructions'}
                      </span>
                      {tournament.gcashNumber && (
                        <button
                          type="button"
                          onClick={handleCopyGcashNumber}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-brand-lime inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedGcashNum ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedGcashNum ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}
                    </div>
                    <div className="text-slate-400 pt-1">
                      Amount to Send: <strong className="text-brand-lime text-sm">₱{totalAmount.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800 flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 cursor-pointer text-center touch-manipulation"
                  >
                    &larr; Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="w-full sm:w-auto px-6 py-3.5 sm:py-3 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer inline-flex items-center justify-center gap-2 touch-manipulation"
                  >
                    <span>I&apos;ve Paid, Enter Reference &amp; Receipt</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: GCASH REFERENCE NUMBER & RECEIPT UPLOAD */}
            {step === 3 && (
              <form onSubmit={handleSubmitCheckout} className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-5 bg-slate-900/40">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-white">Step 3: Reference Code &amp; Receipt</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {totalAmount > 0
                        ? 'Enter your 13-digit GCash reference number and upload your receipt screenshot.'
                        : 'Confirm your free tournament registration.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(totalAmount > 0 ? 2 : 1)}
                    className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                  >
                    &larr; Back
                  </button>
                </div>

                {totalAmount > 0 ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">GCash Reference Number (13 digits) *</label>
                      <input
                        type="text"
                        required
                        value={gcashReferenceNumber}
                        onChange={(e) => setGcashReferenceNumber(formatGcashReference(e.target.value))}
                        placeholder="9043 231 523444"
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white font-mono focus:outline-none focus:border-brand-lime"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-300">Upload GCash Receipt Screenshot *</label>
                      <div className="flex items-center gap-4">
                        <label className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-brand-lime text-xs font-bold text-slate-200 inline-flex items-center gap-2 cursor-pointer">
                          <Upload className="w-4 h-4 text-brand-lime" />
                          <span>{receiptImageUrl ? 'Replace Receipt' : 'Upload Receipt'}</span>
                          <input type="file" accept="image/*" onChange={handleReceiptUpload} className="hidden" />
                        </label>
                        {receiptImageUrl && (
                          <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-700">
                            <img src={receiptImageUrl} alt="Receipt preview" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setReceiptImageUrl(null)}
                              className="absolute top-1 right-1 p-0.5 rounded-full bg-black/80 text-white cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-300">This tournament is free to enter. Click Confirm Registration to finish.</p>
                )}

                <div className="pt-4 border-t border-slate-800 flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(totalAmount > 0 ? 2 : 1)}
                    className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 cursor-pointer text-center touch-manipulation"
                  >
                    &larr; Back
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto px-6 py-3.5 sm:py-3 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 touch-manipulation"
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>Confirm Registration</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* RIGHT COLUMN (5 cols): Tournament Order Summary Card (desktop) */}
          <div className="hidden lg:block lg:col-span-5">
            <div className="glass-panel border border-slate-800 rounded-3xl p-6 bg-slate-900/50 space-y-4 lg:sticky lg:top-24">
              <div className="text-xs font-black uppercase tracking-wider text-brand-lime">
                Registration Summary
              </div>

              {tournament.posterImageUrl && (
                <img
                  src={tournament.posterImageUrl}
                  alt={tournament.name}
                  className="w-full aspect-video object-cover rounded-2xl border border-slate-800"
                />
              )}

              <div>
                <h3 className="text-base font-bold text-white">{tournament.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {tournament.tournamentType} &bull; {isDoubles ? 'Doubles (+1 Partner)' : 'Singles'}
                </p>
              </div>

              <div className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-400">Date</span>
                  <span className="font-bold text-white">{tournament.eventDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Schedule</span>
                  <span className="font-bold text-white">
                    {formatTime12h(tournament.startTime)} - {formatTime12h(tournament.endTime)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Entry Fee</span>
                  <span className="font-bold text-white">
                    {tournament.entryPrice > 0 ? `₱${tournament.entryPrice.toLocaleString()} × ${totalPlayers}` : 'FREE'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-slate-300">Total Due</span>
                <span className="text-2xl font-black text-brand-lime">
                  {totalAmount > 0 ? `₱${totalAmount.toLocaleString()}` : 'FREE'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: CONFIRMATION & EMAIL VERIFICATION NOTICES */}
      {step === 4 && (
        <div className="glass-panel border border-emerald-500/30 rounded-3xl p-8 text-center space-y-4 bg-slate-900/50">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
            <MailCheck className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-white">Tournament Registration Submitted!</h2>
          <p className="text-xs text-slate-300 max-w-md mx-auto">
            {totalAmount > 0
              ? 'Your GCash payment is pending admin verification. You will receive updates once verified.'
              : 'Your spot has been confirmed!'}
          </p>
          {verificationNotices.length > 0 && (
            <div className="max-w-md mx-auto p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-left space-y-1 text-xs text-amber-200">
              {verificationNotices.map((msg, idx) => (
                <div key={idx}>• {msg}</div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider cursor-pointer"
          >
            Back to Tournaments
          </button>
        </div>
      )}

      {/* Poster / Guideline / QR Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </section>
  );
};
