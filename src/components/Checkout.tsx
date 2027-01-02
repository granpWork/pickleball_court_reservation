import { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, ArrowRight, CheckCircle, Calendar, Clock, 
  MapPin, User, Mail, Phone, ShieldCheck, 
  Download, Lock, Check, Shield, X,
  Copy, UploadCloud, ExternalLink, Tag, Sparkles, Users, Building2, Zap, Trophy, QrCode
} from 'lucide-react';
import type { Voucher, VoucherRedemptionRecord } from './admin/adminTypes';
import { db, isFirebaseConfigured } from '../firebase';
import { doc, getDoc, setDoc, getDocs, collection, query, where, updateDoc } from 'firebase/firestore';
import { sendBookingConfirmationEmail, sendOpenPlayInvitationEmail, sendNewCheckoutAdminNotificationEmail, resolveVenueNotificationRecipients } from '../services/emailService';
import { computeOpenPlayRemainingSlots, getMaxAllowedGuests, type CapacityRegistrationLike } from '../utils/openPlayCapacityUtils';

interface CheckoutProps {
  setView: (view: 'landing' | 'login' | 'register' | 'admin' | 'details' | 'checkout' | 'lookup' | 'openplay') => void;
  user: { uid?: string; name: string; email: string; role?: string; isAdmin?: boolean } | null;
  checkoutDetails: {
    type?: 'court' | 'open_play' | 'openplay' | 'tournament' | 'bootcamp' | 'coaching';
    openPlayEventId?: string;
    openPlayTitle?: string;
    openPlayCategory?: string;
    courtId: string;
    courtName: string;
    courtType: string;
    courtImage: string;
    courtLocation: string;
    date: string;
    slots: string[];
    rentals: { id: string; name: string; price: number; pricingType: string; quantity: number }[];
    totalCost: number;
    basePricePerSpot?: number;
    maxAvailableSlots?: number;
    openPlayMaxParticipants?: number;
    companyId?: string;
    courtOwnerId?: string;
    gcashAccountId?: string;
    companyName?: string;
    companyAddress?: string;
    companyLogoUrl?: string;
    ownerCompanyName?: string;
    ownerCompanyAddress?: string;
    hostEmail?: string;
    hostPhone?: string;
    gcashName?: string;
    gcashNumber?: string;
    gcashQrCode?: string;
    isDupr?: boolean;
  };
  setCheckoutDetails: (details: any) => void;
  setSelectedCourtId: (id: string) => void;
  setOpenPlayEventId?: (id: string | null) => void;
}

export default function Checkout({ 
  setView, 
  user, 
  checkoutDetails, 
  setCheckoutDetails, 
  setSelectedCourtId,
  setOpenPlayEventId
}: CheckoutProps) {
  // Billing details
  const userPhoneVal = (user as any)?.phone || (user as any)?.mobileNumber || (user as any)?.gcashNumber || (user as any)?.gcashPhone || (user as any)?.contactNumber || '';
  const userDuprVal = (user as any)?.duprId || (typeof window !== 'undefined' ? localStorage.getItem('picklepoint_user_duprId') || '' : '');
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(userPhoneVal);
  const [duprId, setDuprId] = useState(userDuprVal);
  const [duprError, setDuprError] = useState<string | null>(null);
  
  // 3-Step Stepper Wizard State & Scroll Ref
  const [checkoutStep, setCheckoutStep] = useState<1 | 2 | 3>(1);
  const [mobileStage, setMobileStage] = useState<'summary' | 'process'>('summary');
  const stepperRef = useRef<HTMLDivElement>(null);

  const scrollToStepper = () => {
    if (stepperRef.current) {
      stepperRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 100, behavior: 'smooth' });
    }
  };

  // Copy state for micro-interactions
  const [copiedField, setCopiedField] = useState<'number' | 'name' | null>(null);

  // Centralized GCash parameters
  interface GcashAccount {
    id: string;
    paymentName?: string;
    gcashName: string;
    gcashNumber: string;
    gcashQrCode: string;
    isPrimary?: boolean;
    companyId?: string;
    userId?: string;
  }

  const [availableAccounts, setAvailableAccounts] = useState<GcashAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [tempSelectedAccountId, setTempSelectedAccountId] = useState<string>('');
  const [isGcashAccountModalOpen, setIsGcashAccountModalOpen] = useState(false);
  
  // Fallback direct globals
  const [globalGcashName, setGlobalGcashName] = useState('');
  const [globalGcashNumber, setGlobalGcashNumber] = useState('');
  const [globalGcashQr, setGlobalGcashQr] = useState('');

  // Transaction form states
  const [gcashReferenceNumber, setGcashReferenceNumber] = useState('');
  const [receiptImageBase64, setReceiptImageBase64] = useState('');
  const [receiptImageName, setReceiptImageName] = useState('');
  
  // Processing & Success states
  const [isProcessing, setIsProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [bookingRef, setBookingRef] = useState('');
  const [isRefCopied, setIsRefCopied] = useState(false);
  const [error, setError] = useState('');
  const [isErrorModalOpen, setIsErrorModalOpen] = useState(false);
  const [receiptLightboxImage, setReceiptLightboxImage] = useState<string | null>(null);
  const [liveBookingStatus, setLiveBookingStatus] = useState<'pending_verification' | 'approved' | 'paid' | 'cancelled' | 'rejected' | 'pending'>('pending_verification');

  // Lightbox keyboard (Esc) and body scroll lock handlers
  useEffect(() => {
    if (!receiptLightboxImage) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReceiptLightboxImage(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [receiptLightboxImage]);

  const checkLiveBookingStatus = async (targetRef: string) => {
    if (!targetRef) return;
    try {
      const localBookingsStr = localStorage.getItem('picklepoint_bookings');
      if (localBookingsStr) {
        const localBookings = JSON.parse(localBookingsStr);
        const match = localBookings.find((b: any) => b.id === targetRef || b.bookingId === targetRef || b.bookingReference === targetRef);
        if (match) {
          if (match.status === 'approved' || match.paymentStatus === 'paid') {
            setLiveBookingStatus('approved');
            return;
          } else if (match.status === 'cancelled' || match.paymentStatus === 'cancelled') {
            setLiveBookingStatus('cancelled');
            return;
          }
        }
      }

      const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations') || sessionStorage.getItem('picklepoint_openplay_registrations');
      if (localRegsStr) {
        const localRegs = JSON.parse(localRegsStr);
        const match = localRegs.find((r: any) => r.id === targetRef || r.registrationId === targetRef || r.bookingId === targetRef);
        if (match) {
          if (match.status === 'approved' || match.paymentStatus === 'paid') {
            setLiveBookingStatus('approved');
            return;
          } else if (match.status === 'cancelled' || match.paymentStatus === 'cancelled') {
            setLiveBookingStatus('cancelled');
            return;
          }
        }
      }

      if (isFirebaseConfigured && db) {
        try {
          const bookingDoc = await getDoc(doc(db, 'bookings', targetRef));
          if (bookingDoc.exists()) {
            const data = bookingDoc.data();
            if (data.status === 'approved' || data.paymentStatus === 'paid') {
              setLiveBookingStatus('approved');
              return;
            } else if (data.status === 'cancelled' || data.paymentStatus === 'cancelled') {
              setLiveBookingStatus('cancelled');
              return;
            }
          }

          const openPlayRegDoc = await getDoc(doc(db, 'openplay_registrations', targetRef));
          if (openPlayRegDoc.exists()) {
            const data = openPlayRegDoc.data();
            if (data.status === 'approved' || data.paymentStatus === 'paid') {
              setLiveBookingStatus('approved');
              return;
            } else if (data.status === 'cancelled' || data.paymentStatus === 'cancelled') {
              setLiveBookingStatus('cancelled');
              return;
            }
          }
        } catch (e) {
          console.warn('Firestore live status fetch error:', e);
        }
      }
    } catch (err) {
      console.warn('Live status check error:', err);
    }
  };

  // Restore saved submission state on refresh (only if NOT starting a new checkout flow)
  useEffect(() => {
    try {
      // If active checkoutDetails is for a NEW booking (no bookingRef attached), do NOT force old completed receipt screen!
      if (checkoutDetails && !(checkoutDetails as any).bookingRef) {
        return;
      }
      const savedStr = sessionStorage.getItem('picklepoint_last_submitted_booking') || localStorage.getItem('picklepoint_last_submitted_booking');
      if (savedStr) {
        const savedData = JSON.parse(savedStr);
        if (savedData.bookingRef) {
          setBookingRef(savedData.bookingRef);
          if (savedData.checkoutDetails) {
            setCheckoutDetails((prev: any) => ({ ...prev, ...savedData.checkoutDetails }));
          }
          setSuccess(true);
          checkLiveBookingStatus(savedData.bookingRef);
        }
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (success && bookingRef) {
      checkLiveBookingStatus(bookingRef);
    }
  }, [success, bookingRef]);

  // Court Facility Owner Company Info
  const [courtOwnerId, setCourtOwnerId] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [ownerCompanyName, setOwnerCompanyName] = useState('');
  const [ownerCompanyAddress, setOwnerCompanyAddress] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');

  // Service fee state
  const [serviceFee, setServiceFee] = useState<number>(30);
  const [serviceFeeEnabled, setServiceFeeEnabled] = useState<boolean>(true);

  // Promo / Credit Voucher States
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<Voucher | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);

  // Open Play Guest (+1 / +2) States
  const isOpenPlay = checkoutDetails?.type === 'open_play' || checkoutDetails?.type === 'openplay' || !!checkoutDetails?.openPlayEventId;
  const isAddGuestOnly = (checkoutDetails as any)?.isAddGuestOnly === true;
  const isDuprSession = Boolean(
    isOpenPlay && (
      typeof (checkoutDetails as any)?.isDupr === 'boolean'
        ? (checkoutDetails as any).isDupr
        : (
            /\bdupr\b/i.test((checkoutDetails as any)?.openPlayTitle || '') &&
            !/non[- ]?dupr|no[- ]?dupr/i.test((checkoutDetails as any)?.openPlayTitle || '')
          )
    )
  );

  const handleBackToScheduling = () => {
    const targetOpenPlayId = checkoutDetails?.openPlayEventId || (isOpenPlay ? checkoutDetails?.courtId : null);
    if (isOpenPlay && targetOpenPlayId) {
      if (setOpenPlayEventId) {
        setOpenPlayEventId(targetOpenPlayId);
      }
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', `/?eventId=${targetOpenPlayId}`);
      }
      setView('openplay');
    } else {
      if (checkoutDetails?.courtId) {
        setSelectedCourtId(checkoutDetails.courtId);
      }
      setView('details');
    }
  };
  const [playerCount, setPlayerCount] = useState<number>(() => {
    if (isDuprSession) return 1;
    return (checkoutDetails as any)?.initialGuestCount || 1;
  });
  const [guests, setGuests] = useState<{ name: string; email: string }[]>(() => {
    if (isDuprSession) return [];
    if ((checkoutDetails as any)?.isAddGuestOnly) {
      return Array.from({ length: (checkoutDetails as any)?.initialGuestCount || 1 }, () => ({ name: '', email: '' }));
    }
    return [];
  });
  const [guestEmailErrors, setGuestEmailErrors] = useState<{ [key: number]: string }>({});
  const [guestNameErrors, setGuestNameErrors] = useState<{ [key: number]: string }>({});
  const [liveAvailableSlots, setLiveAvailableSlots] = useState<number | null>(() =>
    typeof checkoutDetails?.maxAvailableSlots === 'number' ? checkoutDetails.maxAvailableSlots : null
  );

  const effectiveMaxSlots = liveAvailableSlots !== null
    ? liveAvailableSlots
    : (typeof checkoutDetails?.maxAvailableSlots === 'number' ? checkoutDetails.maxAvailableSlots : 16);
  const maxAllowedGuests = getMaxAllowedGuests(effectiveMaxSlots, isAddGuestOnly);

  const fetchLiveOpenPlayRemainingSlots = async (): Promise<number | null> => {
    const targetEventId = checkoutDetails?.openPlayEventId || (isOpenPlay ? checkoutDetails?.courtId : '');
    if (!isOpenPlay || !targetEventId || !isFirebaseConfigured || !db) return null;

    try {
      let maxParticipants = checkoutDetails?.openPlayMaxParticipants;
      if (typeof maxParticipants !== 'number' || maxParticipants <= 0) {
        const evtSnap = await getDoc(doc(db, 'openplay_events', targetEventId));
        if (evtSnap.exists()) {
          maxParticipants = Number((evtSnap.data() as any).maxParticipants) || 0;
        }
      }
      if (!maxParticipants || maxParticipants <= 0) return null;

      const [opRegsSnap, bookingsSnap] = await Promise.all([
        getDocs(query(collection(db, 'openplay_registrations'), where('eventId', '==', targetEventId))),
        getDocs(query(collection(db, 'bookings'), where('openPlayEventId', '==', targetEventId))),
      ]);

      const merged = new Map<string, CapacityRegistrationLike>();
      bookingsSnap.docs.forEach((d) => {
        merged.set(d.id, d.data() as CapacityRegistrationLike);
      });
      opRegsSnap.docs.forEach((d) => {
        merged.set(d.id, d.data() as CapacityRegistrationLike);
      });

      const { availableSlots } = computeOpenPlayRemainingSlots(maxParticipants, Array.from(merged.values()));
      setLiveAvailableSlots(availableSlots);
      return availableSlots;
    } catch (err) {
      console.warn('Failed to refresh live Open Play capacity:', err);
      return null;
    }
  };

  useEffect(() => {
    if (!isOpenPlay) return;
    fetchLiveOpenPlayRemainingSlots().then((fresh) => {
      if (fresh !== null && fresh >= 1 && playerCount > fresh) {
        handlePlayerCountChange(fresh, fresh);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpenPlay, checkoutDetails?.openPlayEventId, checkoutDetails?.courtId]);

  const handlePlayerCountChange = (newCount: number, overrideMaxSlots?: number) => {
    if (isDuprSession) {
      setPlayerCount(1);
      setGuests([]);
      return;
    }
    const minCount = 1;
    const maxCount = typeof overrideMaxSlots === 'number' ? overrideMaxSlots : effectiveMaxSlots;
    const clamped = Math.max(minCount, Math.min(Math.max(1, maxCount), newCount));
    setPlayerCount(clamped);

    const neededGuests = isAddGuestOnly ? clamped : (clamped - 1);
    setGuests(prev => {
      if (prev.length === neededGuests) return prev;
      if (prev.length < neededGuests) {
        const added = Array.from({ length: neededGuests - prev.length }, () => ({ name: '', email: '' }));
        return [...prev, ...added];
      }
      return prev.slice(0, neededGuests);
    });
  };

  const handleGuestChange = (index: number, field: 'name' | 'email', value: string) => {
    setGuests(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });

    if (field === 'name') {
      const trimmed = value.trim();
      if (!trimmed) {
        setGuestNameErrors(prev => ({ ...prev, [index]: 'Guest name is required' }));
      } else {
        setGuestNameErrors(prev => {
          const updated = { ...prev };
          delete updated[index];
          return updated;
        });
      }
    }

    if (field === 'email') {
      const trimmed = value.trim();
      if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        setGuestEmailErrors(prev => ({ ...prev, [index]: 'Please enter a valid email address' }));
      } else {
        setGuestEmailErrors(prev => {
          const updated = { ...prev };
          delete updated[index];
          return updated;
        });
      }
    }
  };

  // Dynamic cost calculations
  const baseCostPerSpot = checkoutDetails?.basePricePerSpot || checkoutDetails?.totalCost || 0;
  const rawSubtotal = isOpenPlay ? (baseCostPerSpot * playerCount) : checkoutDetails.totalCost;

  const calculateDiscount = () => {
    if (!appliedVoucher) return 0;
    if (appliedVoucher.discountType === 'percentage') {
      return Math.round((rawSubtotal * appliedVoucher.discountValue) / 100);
    }
    return Math.min(appliedVoucher.discountValue, rawSubtotal);
  };

  const discountAmount = calculateDiscount();
  const isFullyCoveredByVoucher = !!appliedVoucher && (
    (appliedVoucher.discountType === 'percentage' && appliedVoucher.discountValue >= 100) ||
    (discountAmount >= rawSubtotal)
  );
  
  const netCourtCost = Math.max(0, rawSubtotal - discountAmount);
  const effectiveServiceFee = isFullyCoveredByVoucher ? 0 : (serviceFeeEnabled ? serviceFee : 0);
  const finalTotal = isFullyCoveredByVoucher ? 0 : (netCourtCost + effectiveServiceFee);

  const handleApplyVoucher = async (codeToTest?: string) => {
    const code = (codeToTest || voucherCodeInput).trim().toUpperCase();
    setVoucherError(null);
    if (!code) {
      setVoucherError('Please enter a voucher code.');
      return;
    }

    setIsValidatingVoucher(true);
    let foundVoucher: Voucher | undefined;

    // 1. Check Cloud Firestore if configured
    if (isFirebaseConfigured && db) {
      try {
        const vSnap = await getDocs(collection(db, 'vouchers'));
        vSnap.forEach((dSnap) => {
          const vData = { id: dSnap.id, ...dSnap.data() } as Voucher;
          if (vData.code && vData.code.trim().toUpperCase() === code) {
            foundVoucher = vData;
          }
        });
      } catch (err) {
        console.warn('Firestore vouchers fetch error (falling back to local):', err);
      }
    }

    // 2. Fallback to LocalStorage
    if (!foundVoucher) {
      const vStr = localStorage.getItem('picklepoint_vouchers');
      if (vStr) {
        try {
          const localVouchers = JSON.parse(vStr) as Voucher[];
          foundVoucher = localVouchers.find(v => v.code && v.code.trim().toUpperCase() === code);
        } catch (e) {
          console.warn('LocalStorage parse error for vouchers:', e);
        }
      }
    }

    setIsValidatingVoucher(false);

    if (!foundVoucher) {
      setVoucherError('Invalid voucher code. Please verify and try again.');
      return;
    }

    if (foundVoucher.status !== 'active') {
      setVoucherError('This voucher code is no longer active.');
      return;
    }

    if ((foundVoucher.usedCount || 0) >= (foundVoucher.maxUses || 1)) {
      setVoucherError('This voucher code has reached its maximum redemption limit.');
      return;
    }

    if (foundVoucher.expiryDate) {
      const expiryTimestamp = new Date(`${foundVoucher.expiryDate}T23:59:59`).getTime();
      if (expiryTimestamp < Date.now()) {
        setVoucherError(`This credit voucher expired on ${foundVoucher.expiryDate} and can no longer be redeemed.`);
        return;
      }
    }

    // 3. User Recipient Isolation
    const currentEmail = (email || user?.email || '').trim().toLowerCase();
    if (foundVoucher.issuedToEmail) {
      const voucherTargetEmail = foundVoucher.issuedToEmail.trim().toLowerCase();
      if (currentEmail && voucherTargetEmail !== currentEmail) {
        setVoucherError(`This credit voucher is exclusively issued to ${foundVoucher.issuedToEmail}.`);
        return;
      }
    }

    // 4. Company & Organization Scoping Isolation
    const currentCourtCompanyId = checkoutDetails.companyId || '';
    const currentCourtOwnerId = checkoutDetails.courtOwnerId || '';
    const currentVenueName = checkoutDetails.ownerCompanyName || checkoutDetails.companyName || checkoutDetails.courtName || 'this venue';

    if (foundVoucher.companyId) {
      if (currentCourtCompanyId && foundVoucher.companyId !== currentCourtCompanyId) {
        setVoucherError(
          `This credit voucher was issued by ${foundVoucher.companyName || 'another venue organization'} and cannot be redeemed at ${currentVenueName}.`
        );
        return;
      }
    }

    // 5. Host / Owner Scoping Isolation (Fallback when no companyId is assigned)
    if (foundVoucher.ownerId && foundVoucher.ownerId !== 'system') {
      if (
        currentCourtOwnerId &&
        currentCourtOwnerId !== 'system' &&
        foundVoucher.ownerId !== currentCourtOwnerId &&
        !foundVoucher.companyId
      ) {
        setVoucherError(
          `This credit voucher is exclusively valid for facilities hosted by ${foundVoucher.companyName || 'the issuing host'}.`
        );
        return;
      }
    }

    // 6. Court-Specific Scoping (If explicitly restricted to single court)
    if (foundVoucher.courtId && foundVoucher.courtId !== checkoutDetails.courtId) {
      setVoucherError('This voucher code is exclusively valid for a specific court.');
      return;
    }

    // 7. Minimum Spend Requirement
    if (foundVoucher.minSpend && rawSubtotal < foundVoucher.minSpend) {
      setVoucherError(
        `This voucher requires a minimum booking subtotal of ₱${foundVoucher.minSpend.toLocaleString()} (current subtotal is ₱${rawSubtotal.toLocaleString()}).`
      );
      return;
    }

    // 8. Minimum Slots / Hours Requirement
    const bookedSlotCount = Array.isArray(checkoutDetails.slots) ? checkoutDetails.slots.length : 1;
    if (foundVoucher.minSlots && bookedSlotCount < foundVoucher.minSlots) {
      setVoucherError(
        `This voucher requires booking at least ${foundVoucher.minSlots} hour(s)/slot(s) (current booking has ${bookedSlotCount} slot(s)).`
      );
      return;
    }

    setAppliedVoucher(foundVoucher);
    setVoucherError(null);
  };

  // Load settings on mount (court owner settings with global fallback)
  useEffect(() => {
    const fetchGlobalSettings = async () => {
      // 1. ALWAYS load global service fee settings (from cloud or localStorage)
      let feeLoaded = false;
      if (isFirebaseConfigured && db) {
        try {
          const globalDoc = await getDoc(doc(db, 'settings', 'checkout'));
          if (globalDoc.exists()) {
            const data = globalDoc.data();
            if (typeof data.serviceFee === 'number') {
              setServiceFee(data.serviceFee);
            }
            if (typeof data.serviceFeeEnabled === 'boolean') {
              setServiceFeeEnabled(data.serviceFeeEnabled);
            }
            feeLoaded = true;
          }
        } catch (err) {
          console.warn('Failed to fetch global checkout settings from cloud:', err);
        }
      }

      if (!feeLoaded) {
        const settingsStr = localStorage.getItem('picklepoint_checkout_settings');
        if (settingsStr) {
          try {
            const data = JSON.parse(settingsStr);
            if (typeof data.serviceFee === 'number') {
              setServiceFee(data.serviceFee);
            }
            if (typeof data.serviceFeeEnabled === 'boolean') {
              setServiceFeeEnabled(data.serviceFeeEnabled);
            }
          } catch (e) {}
        }
      }

      // 2. Load GCash payment accounts (owner-specific or fallback)
      const ownerId = checkoutDetails.courtOwnerId || 'system';
      if (isFirebaseConfigured && db) {
        try {
          let docSnap = await getDoc(doc(db, 'settings', 'checkout', 'users', ownerId));
          let isList = true;
          
          if (!docSnap.exists()) {
            docSnap = await getDoc(doc(db, 'settings', 'checkout'));
            isList = false;
          }
          
          if (docSnap.exists()) {
            const data = docSnap.data();
            if (isList && data.accounts && data.accounts.length > 0) {
              const accs = data.accounts as GcashAccount[];
              setAvailableAccounts(accs);
              const targetAcc = accs.find(a => a.id === checkoutDetails.gcashAccountId) || accs[0];
              setGlobalGcashQr(targetAcc.gcashQrCode || '');
              setGlobalGcashName(targetAcc.gcashName || '');
              setGlobalGcashNumber(targetAcc.gcashNumber || '');
              setSelectedAccountId(targetAcc.id);
            } else {
              const singleAcc: GcashAccount = {
                id: 'global-fallback',
                gcashName: data.gcashName || '',
                gcashNumber: data.gcashNumber || '',
                gcashQrCode: data.gcashQrCode || ''
              };
              setAvailableAccounts([singleAcc]);
              setGlobalGcashQr(singleAcc.gcashQrCode);
              setGlobalGcashName(singleAcc.gcashName);
              setGlobalGcashNumber(singleAcc.gcashNumber);
              setSelectedAccountId(singleAcc.id);
            }
          }
        } catch (err) {
          console.error('Error fetching checkout settings:', err);
        }
      } else {
        const accountsStr = localStorage.getItem(`picklepoint_checkout_settings_accounts_${ownerId}`);
        if (accountsStr) {
          const accs = JSON.parse(accountsStr) as GcashAccount[];
          if (accs.length > 0) {
            setAvailableAccounts(accs);
            const targetAcc = accs.find(a => a.id === checkoutDetails.gcashAccountId) || accs[0];
            setGlobalGcashQr(targetAcc.gcashQrCode || '');
            setGlobalGcashName(targetAcc.gcashName || '');
            setGlobalGcashNumber(targetAcc.gcashNumber || '');
            setSelectedAccountId(targetAcc.id);
            return;
          }
        }

        const settingsStr = localStorage.getItem('picklepoint_checkout_settings');
        if (settingsStr) {
          const data = JSON.parse(settingsStr);
          const singleAcc: GcashAccount = {
            id: 'global-fallback',
            gcashName: data.gcashName || '',
            gcashNumber: data.gcashNumber || '',
            gcashQrCode: data.gcashQrCode || ''
          };
          setAvailableAccounts([singleAcc]);
          setGlobalGcashQr(singleAcc.gcashQrCode);
          setGlobalGcashName(singleAcc.gcashName);
          setGlobalGcashNumber(singleAcc.gcashNumber);
          setSelectedAccountId(singleAcc.id);
        }
      }

      // 3. Load Court / Open Play Facility Owner & Company details
      if (checkoutDetails.courtId || checkoutDetails.openPlayEventId) {
        let rawCourt: any = null;
        let rawOpenPlayEvent: any = null;
        const targetEventId = checkoutDetails.openPlayEventId || (isOpenPlay ? checkoutDetails.courtId : '');

        if (isFirebaseConfigured && db) {
          try {
            if (checkoutDetails.courtId) {
              const cSnap = await getDoc(doc(db, 'courts', checkoutDetails.courtId));
              if (cSnap.exists()) rawCourt = cSnap.data();
            }
            if (!rawCourt && targetEventId) {
              const evSnap = await getDoc(doc(db, 'openplay_events', targetEventId));
              if (evSnap.exists()) rawOpenPlayEvent = evSnap.data();
            }
          } catch (e) {}
        }

        if (!rawCourt && checkoutDetails.courtId) {
          const cStr = localStorage.getItem('picklepoint_courts');
          if (cStr) {
            try {
              const cList = JSON.parse(cStr);
              rawCourt = cList.find((c: any) => c.id === checkoutDetails.courtId);
            } catch (e) {}
          }
        }

        if (!rawOpenPlayEvent && targetEventId) {
          const evStr = localStorage.getItem('picklepoint_openplay_events');
          if (evStr) {
            try {
              const evList = JSON.parse(evStr);
              rawOpenPlayEvent = evList.find((ev: any) => ev.id === targetEventId);
            } catch (e) {}
          }
        }

        let resolvedCompName =
          (checkoutDetails.companyName && checkoutDetails.companyName !== checkoutDetails.courtName)
            ? checkoutDetails.companyName
            : (checkoutDetails.ownerCompanyName && checkoutDetails.ownerCompanyName !== checkoutDetails.courtName)
            ? checkoutDetails.ownerCompanyName
            : (rawOpenPlayEvent?.companyName && rawOpenPlayEvent.companyName !== rawOpenPlayEvent.title)
            ? rawOpenPlayEvent.companyName
            : ((rawCourt?.ownerCompanyName && rawCourt.ownerCompanyName !== rawCourt.name) ? rawCourt.ownerCompanyName : '');
        let resolvedAddress =
          checkoutDetails.companyAddress ||
          rawOpenPlayEvent?.location ||
          rawCourt?.companyAddress ||
          rawCourt?.location ||
          checkoutDetails.courtLocation;
        let resolvedEmail =
          checkoutDetails.hostEmail ||
          (checkoutDetails as any).ownerEmail ||
          rawOpenPlayEvent?.hostEmail ||
          rawOpenPlayEvent?.createdByEmail ||
          rawCourt?.ownerEmail ||
          rawCourt?.contactEmail ||
          '';
        let resolvedPhone =
          checkoutDetails.hostPhone ||
          (checkoutDetails as any).ownerPhone ||
          rawOpenPlayEvent?.hostPhone ||
          rawCourt?.ownerPhone ||
          rawCourt?.contactPhone ||
          '';
        let resolvedCompId =
          checkoutDetails.companyId ||
          rawOpenPlayEvent?.companyId ||
          rawCourt?.companyId ||
          '';

        const ownerId =
          rawCourt?.ownerId ||
          rawOpenPlayEvent?.createdByUid ||
          checkoutDetails.courtOwnerId ||
          resolvedCompId;

        // 2-Step Firestore / LocalStorage Company Resolution
        if (isFirebaseConfigured && db) {
          try {
            let matchedUserEmail = resolvedEmail;
            let matchedUserCompanyId = resolvedCompId;
            if (ownerId && ownerId !== 'system') {
              const uSnap = await getDoc(doc(db, 'users', ownerId));
              if (uSnap.exists()) {
                const uData = uSnap.data();
                if (uData.email) matchedUserEmail = uData.email;
                if (uData.companyId && !matchedUserCompanyId) matchedUserCompanyId = uData.companyId;
                if (uData.companyName && !resolvedCompName) resolvedCompName = uData.companyName;
              }
            }

            const compDocs = await getDocs(collection(db, 'companies'));
            const compList = compDocs.docs.map(d => ({ id: d.id, ...d.data() }) as any);
            const matchedComp = compList.find((c: any) =>
              (resolvedCompId && c.id === resolvedCompId) ||
              (matchedUserCompanyId && c.id === matchedUserCompanyId) ||
              c.id === ownerId ||
              (matchedUserEmail && c.clientAdminEmail?.toLowerCase() === matchedUserEmail.toLowerCase()) ||
              (ownerId && c.clientAdminEmail?.toLowerCase() === ownerId.toLowerCase()) ||
              (resolvedCompName && c.name?.toLowerCase() === resolvedCompName.toLowerCase()) ||
              (rawOpenPlayEvent?.companyName && c.name?.toLowerCase() === rawOpenPlayEvent.companyName.toLowerCase()) ||
              (rawCourt?.ownerCompanyName && c.name?.toLowerCase() === rawCourt.ownerCompanyName.toLowerCase())
            );

            if (matchedComp) {
              if (matchedComp.id) resolvedCompId = matchedComp.id;
              if (matchedComp.name) resolvedCompName = matchedComp.name;
              if (matchedComp.address) resolvedAddress = matchedComp.address;
              if (matchedComp.clientAdminEmail && !resolvedEmail) resolvedEmail = matchedComp.clientAdminEmail;
              if (matchedComp.phone && !resolvedPhone) resolvedPhone = matchedComp.phone;
            }
          } catch (e) {}
        }

        // LocalStorage fallback check
        const compStr = localStorage.getItem('picklepoint_companies');
        const usersStr = localStorage.getItem('picklepoint_users');
        if (compStr) {
          try {
            const localComps = JSON.parse(compStr);
            const localUsers = usersStr ? JSON.parse(usersStr) : [];
            const matchedUser = localUsers.find((u: any) => u.uid === ownerId || u.id === ownerId || u.email?.toLowerCase() === ownerId?.toLowerCase());
            const matchedUserEmail = matchedUser?.email || resolvedEmail;
            const matchedUserCompanyId = resolvedCompId || matchedUser?.companyId;

            const matchedComp = localComps.find((comp: any) =>
              (resolvedCompId && comp.id === resolvedCompId) ||
              (matchedUserCompanyId && comp.id === matchedUserCompanyId) ||
              comp.id === ownerId ||
              (matchedUserEmail && comp.clientAdminEmail?.toLowerCase() === matchedUserEmail.toLowerCase()) ||
              (ownerId && comp.clientAdminEmail?.toLowerCase() === ownerId.toLowerCase()) ||
              (resolvedCompName && comp.name?.toLowerCase() === resolvedCompName.toLowerCase()) ||
              (rawOpenPlayEvent?.companyName && comp.name?.toLowerCase() === rawOpenPlayEvent.companyName.toLowerCase()) ||
              (rawCourt?.ownerCompanyName && comp.name?.toLowerCase() === rawCourt.ownerCompanyName.toLowerCase())
            );

            if (matchedComp) {
              if (matchedComp.id) resolvedCompId = matchedComp.id;
              if (matchedComp.name) resolvedCompName = matchedComp.name;
              if (matchedComp.address) resolvedAddress = matchedComp.address;
              if (matchedComp.clientAdminEmail && !resolvedEmail) resolvedEmail = matchedComp.clientAdminEmail;
              if (matchedComp.phone && !resolvedPhone) resolvedPhone = matchedComp.phone;
            }
          } catch (e) {}
        }

        const isGenericStub = (name?: string) =>
          !name ||
          name.trim().toLowerCase() === 'picklepoint venue' ||
          name.trim().toLowerCase() === 'book picklecourt venue';

        const finalCompName =
          (!isGenericStub(resolvedCompName) ? resolvedCompName : '') ||
          (!isGenericStub(checkoutDetails.companyName) ? checkoutDetails.companyName : '') ||
          (!isGenericStub(checkoutDetails.ownerCompanyName) ? checkoutDetails.ownerCompanyName : '') ||
          resolvedCompName ||
          checkoutDetails.companyName ||
          checkoutDetails.ownerCompanyName ||
          checkoutDetails.courtName ||
          'PickleZone1';

        setCourtOwnerId(ownerId || checkoutDetails.courtOwnerId || '');
        setCompanyId(resolvedCompId);
        setOwnerCompanyName(finalCompName);
        setOwnerCompanyAddress(resolvedAddress);
        setOwnerEmail(resolvedEmail);
        setOwnerPhone(resolvedPhone);
      }
    };
    fetchGlobalSettings();
  }, [checkoutDetails.courtOwnerId, checkoutDetails.gcashAccountId]);

  // Sync user details if user signs in mid-checkout
  useEffect(() => {
    if (user) {
      if (!name) setName(user.name);
      if (!email) setEmail(user.email);
      if (!phone) {
        const uPhone = (user as any).phone || (user as any).mobileNumber || (user as any).gcashNumber || (user as any).gcashPhone || (user as any).contactNumber || '';
        if (uPhone) setPhone(uPhone);
      }
    }
  }, [user]);

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files[0]) return;

    const file = files[0];
    setReceiptImageName(file.name);

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const img = new Image();
      img.src = base64String;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max_width = 600;
        const scale = max_width / img.width;
        if (scale < 1) {
          canvas.width = max_width;
          canvas.height = img.height * scale;
        } else {
          canvas.width = img.width;
          canvas.height = img.height;
        }
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
        setReceiptImageBase64(compressedBase64);
      };
    };
    reader.readAsDataURL(file);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const handleCopy = (text: string, field: 'name' | 'number') => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleDownloadQrCode = () => {
    if (!globalGcashQr) {
      alert("No GCash QR code image is available for download.");
      return;
    }
    const link = document.createElement('a');
    link.href = globalGcashQr;
    link.download = `gcash_qr_${(globalGcashName || 'merchant').toLowerCase().replace(/\s+/g, '_')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const validateStep1 = () => {
    if (!name.trim()) {
      setError('Please enter your full name.');
      return false;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return false;
    }
    if (!phone.trim()) {
      setError('Please enter your mobile contact number.');
      return false;
    }

    if (isDuprSession && !duprId.trim()) {
      setDuprError('DUPR ID is required to complete registration.');
      setError('DUPR ID is required. Please enter your 6-character DUPR ID (e.g. RGDK2E).');
      return false;
    }
    setDuprError(null);

    if (isOpenPlay && guests.length > 0) {
      const nameErrors: { [key: number]: string } = {};
      let hasMissingGuestName = false;

      guests.forEach((g, idx) => {
        if (!g.name.trim()) {
          nameErrors[idx] = `Guest #${idx + 1} name is required`;
          hasMissingGuestName = true;
        }
      });

      if (hasMissingGuestName) {
        setGuestNameErrors(nameErrors);
        setError('Please enter full names for all guest(s) before proceeding.');
        return false;
      }
    }

    setError('');
    return true;
  };

  const handleNextFromStep1 = (e: React.MouseEvent) => {
    e.preventDefault();
    if (validateStep1()) {
      setCheckoutStep(2);
      scrollToStepper();
    }
  };

  const handleNextFromStep2 = (e: React.MouseEvent) => {
    e.preventDefault();
    setCheckoutStep(3);
    scrollToStepper();
  };

  const handleBackToStep1 = () => {
    setCheckoutStep(1);
    scrollToStepper();
  };

  const handleBackToStep2 = () => {
    setCheckoutStep(2);
    scrollToStepper();
  };

  const formatGcashReference = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 13);
    let formatted = '';
    if (clean.length > 0) {
      formatted += clean.slice(0, 4);
    }
    if (clean.length > 4) {
      formatted += ' ' + clean.slice(4, 7);
    }
    if (clean.length > 7) {
      formatted += ' ' + clean.slice(7, 13);
    }
    return formatted;
  };

  // Final booking execution
  const executeBooking = async () => {
    setIsProcessing(true);
    setError('');

    // Pre-submission validation: check if player has schedule conflicts across venues on this date
    const playerEmail = email.trim().toLowerCase();
    const playerUid = user?.uid;
    const requestedSlots = checkoutDetails.slots || [];
    const targetDate = checkoutDetails.date;

    let conflictingSlot: string | null = null;
    let conflictingVenue: string = 'another venue';

    if (isFirebaseConfigured && db) {
      try {
        const bookingsRef = collection(db, 'bookings');
        const q = query(bookingsRef, where('date', '==', targetDate));
        const querySnapshot = await getDocs(q);

        querySnapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.status !== 'cancelled' && data.slots && Array.isArray(data.slots)) {
            const bEmail = data.userEmail?.toLowerCase() || data.user?.email?.toLowerCase();
            const bUid = data.userId || data.user?.uid;
            const isSamePlayer = (playerEmail && bEmail === playerEmail) || (playerUid && bUid === playerUid);
            const isSameEvent = (data.openPlayEventId && checkoutDetails.openPlayEventId && data.openPlayEventId === checkoutDetails.openPlayEventId) ||
                                (data.courtId && checkoutDetails.courtId && data.courtId === checkoutDetails.courtId && data.type === 'open_play');

            if (isSamePlayer && !isSameEvent && !isAddGuestOnly) {
              const overlap = requestedSlots.find((st: string) => data.slots.includes(st));
              if (overlap) {
                conflictingSlot = overlap;
                conflictingVenue = data.courtName || data.ownerCompanyName || 'another court/venue';
              }
            }
          }
        });
      } catch (err) {
        console.warn('Schedule conflict pre-check error:', err);
      }
    } else {
      try {
        const bookingsStr = localStorage.getItem('picklepoint_bookings');
        const localBookings = bookingsStr ? JSON.parse(bookingsStr) : [];
        localBookings.forEach((b: any) => {
          if (b.date === targetDate && b.status !== 'cancelled' && b.slots && Array.isArray(b.slots)) {
            const bEmail = b.userEmail?.toLowerCase() || b.user?.email?.toLowerCase();
            const bUid = b.userId || b.user?.uid;
            const isSamePlayer = (playerEmail && bEmail === playerEmail) || (playerUid && bUid === playerUid);
            const isSameEvent = (b.openPlayEventId && checkoutDetails.openPlayEventId && b.openPlayEventId === checkoutDetails.openPlayEventId) ||
                                (b.courtId && checkoutDetails.courtId && b.courtId === checkoutDetails.courtId && b.type === 'open_play');

            if (isSamePlayer && !isSameEvent && !isAddGuestOnly) {
              const overlap = requestedSlots.find((st: string) => b.slots.includes(st));
              if (overlap) {
                conflictingSlot = overlap;
                conflictingVenue = b.courtName || b.ownerCompanyName || 'another court/venue';
              }
            }
          }
        });
      } catch (err) {}
    }

    if (conflictingSlot) {
      setIsProcessing(false);
      setError(`Schedule Conflict Detected: You already have an active reservation at ${conflictingVenue} for time slot "${conflictingSlot}" on ${formatDate(targetDate)}. A player cannot book overlapping time slots across different venues.`);
      setIsErrorModalOpen(true);
      return;
    }

    // Validate guest emails if provided
    if (isOpenPlay && guests.length > 0) {
      for (let i = 0; i < guests.length; i++) {
        const g = guests[i];
        if (g.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email.trim())) {
          setIsProcessing(false);
          setError(`Invalid Email format for Guest #${i + 1} (${g.email.trim()}). Please correct the email address or leave it blank.`);
          setIsErrorModalOpen(true);
          return;
        }
      }
    }

    const refNum = `PP-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;

    const isGenericStubBooking = (name?: string) =>
      !name ||
      name.trim().toLowerCase() === 'picklepoint venue' ||
      name.trim().toLowerCase() === 'book picklecourt venue';

    const resolvedOwnerCompanyName =
      (!isGenericStubBooking(ownerCompanyName) ? ownerCompanyName : '') ||
      (!isGenericStubBooking(checkoutDetails.companyName) ? checkoutDetails.companyName : '') ||
      (!isGenericStubBooking(checkoutDetails.ownerCompanyName) ? checkoutDetails.ownerCompanyName : '') ||
      ownerCompanyName ||
      checkoutDetails.companyName ||
      checkoutDetails.ownerCompanyName ||
      checkoutDetails.courtName ||
      'PickleZone1';
    const resolvedOwnerCompanyAddress = ownerCompanyAddress || checkoutDetails.companyAddress || checkoutDetails.ownerCompanyAddress || checkoutDetails.courtLocation;
    const resolvedOwnerEmail = ownerEmail || checkoutDetails.hostEmail || '';
    const resolvedOwnerPhone = ownerPhone || checkoutDetails.hostPhone || '';

    const isVoucherPayment = finalTotal === 0 && !!appliedVoucher;
    const resolvedPaymentMethod = isVoucherPayment ? 'voucher' : 'gcash';
    const resolvedPaymentStatus = isVoucherPayment ? 'paid' : 'pending_verification';
    const resolvedBookingStatus = isVoucherPayment ? 'approved' : 'pending';

    const validGuests = guests.map(g => ({ name: g.name.trim(), email: g.email.trim() }));

    const dispatchAdminCheckoutNotifications = () => {
      const targetAdminEmail = resolvedOwnerEmail || ownerEmail || checkoutDetails.hostEmail || '';
      const itemTitle = isOpenPlay
        ? checkoutDetails.openPlayTitle || checkoutDetails.courtName
        : checkoutDetails.courtName;

      const rawType = (checkoutDetails as any).type;
      const bType: 'court' | 'open_play' | 'tournament' | 'bootcamp' = rawType === 'tournament'
        ? 'tournament'
        : rawType === 'bootcamp'
        ? 'bootcamp'
        : isOpenPlay
        ? 'open_play'
        : 'court';

      resolveVenueNotificationRecipients({
        companyId: companyId || checkoutDetails.companyId || '',
        companyName: resolvedOwnerCompanyName,
        courtId: checkoutDetails.courtId,
        fallbackAdminEmail: targetAdminEmail,
        notificationKey: 'notifyNewCheckouts',
      })
        .then((recipients) => {
          recipients.forEach((recipient) => {
            sendNewCheckoutAdminNotificationEmail({
              adminEmail: recipient.email,
              adminName: recipient.name,
              recipientRole: recipient.roleLabel,
              bookingType: bType,
              itemTitle,
              bookingReference: refNum,
              customerName: name,
              customerEmail: email,
              customerPhone: phone,
              date: checkoutDetails.date,
              slots: checkoutDetails.slots,
              totalCost: finalTotal,
              paymentMethod: resolvedPaymentMethod === 'voucher' ? 'Voucher Waiver' : 'GCash',
              paymentStatus: resolvedPaymentStatus === 'paid' ? 'Paid (Voucher)' : 'Pending Verification',
              ownerCompanyName: resolvedOwnerCompanyName,
            }).catch((err) => console.warn(`${recipient.roleLabel} checkout notification failed:`, err));
          });
        })
        .catch((err) => console.warn('Failed to resolve venue checkout notification recipients:', err));
    };

    const docPayload = {
      type: (checkoutDetails as any).type || (isOpenPlay ? 'open_play' : 'court'),
      courtId: checkoutDetails.courtId,
      courtName: checkoutDetails.courtName,
      courtType: checkoutDetails.courtType || '',
      courtOwnerId: courtOwnerId || checkoutDetails.courtOwnerId || '',
      companyId: companyId || checkoutDetails.companyId || '',
      ownerCompanyName: resolvedOwnerCompanyName,
      ownerCompanyAddress: resolvedOwnerCompanyAddress,
      ownerEmail: resolvedOwnerEmail,
      ownerPhone: resolvedOwnerPhone,
      date: checkoutDetails.date,
      slots: checkoutDetails.slots,
      rentals: checkoutDetails.rentals,
      totalCost: finalTotal,
      userId: user?.uid || 'anonymous',
      userName: name,
      userEmail: email,
      userPhone: phone,
      duprId: duprId.trim(),
      paymentMethod: resolvedPaymentMethod,
      paymentStatus: resolvedPaymentStatus,
      bookingReference: refNum,
      createdAt: new Date().toISOString(),
      status: resolvedBookingStatus,
      gcashReferenceNumber: isVoucherPayment ? (appliedVoucher?.code || 'VOUCHER') : gcashReferenceNumber,
      receiptImageUrl: isVoucherPayment ? '' : receiptImageBase64,
      ...(appliedVoucher ? { voucherCode: appliedVoucher.code, discountAmount } : { discountAmount: 0 }),
      ...(isOpenPlay && checkoutDetails.openPlayEventId ? {
        openPlayEventId: checkoutDetails.openPlayEventId,
        openPlayTitle: checkoutDetails.openPlayTitle || checkoutDetails.courtName,
        openPlayCategory: checkoutDetails.openPlayCategory || 'Open Play',
        isAddGuestOnly,
        primaryPlayerName: name,
        primaryPlayerEmail: email,
        duprId: duprId.trim(),
        playerCount: isAddGuestOnly ? playerCount : playerCount,
        guestCount: isAddGuestOnly ? playerCount : guests.length,
        guests: validGuests,
        guestNames: validGuests.map(g => g.name).filter(Boolean),
        guestEmails: validGuests.map(g => g.email).filter(Boolean),
      } : {}),
      user: {
        name,
        email,
        phone,
        duprId: duprId.trim(),
        uid: user?.uid || 'anonymous'
      }
    };

    const cleanPayload = JSON.parse(JSON.stringify(docPayload));

    // Sync player's DUPR ID to their Firestore user profile document & local storage
    if (duprId.trim()) {
      try {
        localStorage.setItem('picklepoint_user_duprId', duprId.trim());
        const uStr = localStorage.getItem('picklepoint_user');
        if (uStr) {
          const uObj = JSON.parse(uStr);
          uObj.duprId = duprId.trim();
          localStorage.setItem('picklepoint_user', JSON.stringify(uObj));
        }
      } catch (e) {}

      if (user?.uid && isFirebaseConfigured && db) {
        try {
          updateDoc(doc(db, 'users', user.uid), { duprId: duprId.trim() }).catch(() => {});
        } catch (err) {}
      }
    }

    // Update voucher usage in both Firestore & LocalStorage
    if (appliedVoucher) {
      const updatedCount = (appliedVoucher.usedCount || 0) + 1;
      const updatedStatus = updatedCount >= (appliedVoucher.maxUses || 1) ? 'exhausted' as const : 'active' as const;

      const newRedemptionRecord: VoucherRedemptionRecord = {
        id: `red_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        bookingReference: refNum,
        customerName: name || user?.name || 'Player',
        customerEmail: (email || user?.email || '').toLowerCase(),
        discountAmount: discountAmount,
        redeemedAt: new Date().toISOString(),
        courtName: checkoutDetails.courtName,
        companyName: checkoutDetails.ownerCompanyName || checkoutDetails.companyName,
      };

      const existingRedemptions = Array.isArray(appliedVoucher.redemptions) ? appliedVoucher.redemptions : [];
      const updatedRedemptions = [newRedemptionRecord, ...existingRedemptions];

      if (isFirebaseConfigured && db) {
        try {
          await updateDoc(doc(db, 'vouchers', appliedVoucher.id), {
            usedCount: updatedCount,
            status: updatedStatus,
            lastUsedAt: new Date().toISOString(),
            redemptions: updatedRedemptions,
          });
        } catch (vErr) {
          console.warn('Failed to update voucher status in Firestore (check security rules):', vErr);
        }
      }

      const vStr = localStorage.getItem('picklepoint_vouchers');
      if (vStr) {
        try {
          const localV = JSON.parse(vStr) as Voucher[];
          const updated = localV.map(v => v.id === appliedVoucher.id || v.code === appliedVoucher.code ? {
            ...v,
            usedCount: updatedCount,
            status: updatedStatus,
            redemptions: updatedRedemptions,
          } : v);
          localStorage.setItem('picklepoint_vouchers', JSON.stringify(updated));
        } catch (e) {}
      }
    }

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'bookings', refNum), cleanPayload);

        // Also sync Open Play checkout registration to 'openplay_registrations' so roster & checkouts stay in lockstep
        if (isOpenPlay && checkoutDetails.openPlayEventId) {
          const regDocPayload = JSON.parse(JSON.stringify({
            id: refNum,
            eventId: checkoutDetails.openPlayEventId,
            openPlayEventId: checkoutDetails.openPlayEventId,
            eventTitle: checkoutDetails.openPlayTitle || checkoutDetails.courtName,
            openPlayTitle: checkoutDetails.openPlayTitle || checkoutDetails.courtName,
            openPlayCategory: checkoutDetails.openPlayCategory || 'Open Play',
            eventDate: checkoutDetails.date,
            date: checkoutDetails.date,
            slots: checkoutDetails.slots || [],
            registrationFee: (checkoutDetails as any).openPlayFeePerPlayer || (checkoutDetails as any).courtPrice || 0,
            totalCost: finalTotal,
            companyId: companyId || checkoutDetails.companyId || '',
            companyName: resolvedOwnerCompanyName,
            ownerCompanyName: resolvedOwnerCompanyName,
            ownerCompanyAddress: resolvedOwnerCompanyAddress,
            ownerEmail: resolvedOwnerEmail,
            ownerPhone: resolvedOwnerPhone,
            courtOwnerId: courtOwnerId || checkoutDetails.courtOwnerId || '',
            playerUid: user?.uid || 'anonymous',
            playerName: name,
            playerEmail: email,
            playerPhone: phone,
            duprId: duprId.trim(),
            playerCount: isAddGuestOnly ? playerCount : playerCount,
            guestCount: isAddGuestOnly ? playerCount : guests.length,
            guests: validGuests,
            guestNames: validGuests.map(g => g.name).filter(Boolean),
            guestEmails: validGuests.map(g => g.email).filter(Boolean),
            isAddGuestOnly,
            primaryPlayerName: name,
            primaryPlayerEmail: email,
            paymentMethod: resolvedPaymentMethod,
            gcashReferenceNumber: isVoucherPayment ? (appliedVoucher?.code || 'VOUCHER') : gcashReferenceNumber,
            receiptImageUrl: isVoucherPayment ? '' : receiptImageBase64,
            paymentStatus: resolvedPaymentStatus,
            status: resolvedBookingStatus,
            bookingReference: refNum,
            createdAt: cleanPayload.createdAt,
          }));
          try {
            await setDoc(doc(db, 'openplay_registrations', refNum), regDocPayload);
          } catch (regErr) {
            console.warn('Firestore openplay_registrations dual-write warning:', regErr);
          }
          try {
            const regsStr = localStorage.getItem('picklepoint_openplay_registrations');
            const localRegs = regsStr ? JSON.parse(regsStr) : [];
            const regIdx = localRegs.findIndex((r: any) => r.id === refNum);
            if (regIdx >= 0) {
              localRegs[regIdx] = regDocPayload;
            } else {
              localRegs.push(regDocPayload);
            }
            localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(localRegs));
          } catch (e) {}
        }
        
        // Sync to LocalStorage for offline and multi-tab instant availability
        try {
          const bookingsStr = localStorage.getItem('picklepoint_bookings');
          const bookings = bookingsStr ? JSON.parse(bookingsStr) : [];
          const localPayload = {
            ...cleanPayload,
            id: refNum,
            bookingId: refNum,
          };
          const existingIdx = bookings.findIndex((b: any) => b.id === refNum || b.bookingReference === refNum);
          if (existingIdx >= 0) {
            bookings[existingIdx] = localPayload;
          } else {
            bookings.push(localPayload);
          }
          localStorage.setItem('picklepoint_bookings', JSON.stringify(bookings));
        } catch (e) {
          console.warn('Local storage booking sync error:', e);
        }
        
        // If free or voucher waiver for Open Play, send guest email invitations immediately
        if (isOpenPlay && checkoutDetails.openPlayEventId && finalTotal === 0 && validGuests.length > 0) {
          validGuests.forEach(g => {
            if (g.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email)) {
              sendOpenPlayInvitationEmail({
                guestEmail: g.email,
                guestName: g.name || 'Guest',
                primaryPlayerName: name,
                eventTitle: checkoutDetails.openPlayTitle || checkoutDetails.courtName,
                eventCategory: checkoutDetails.openPlayCategory || 'Open Play',
                eventDate: checkoutDetails.date,
                timeSlot: checkoutDetails.slots[0] || '',
                location: checkoutDetails.courtLocation,
                companyName: checkoutDetails.companyName,
                registrationReference: refNum,
              }).catch(err => console.warn('Guest email invitation failed:', err));
            }
          });
        }

        setBookingRef(refNum);
        setSuccess(true);
        try {
          const savedBookingInfo = {
            bookingRef: refNum,
            checkoutDetails,
            submittedAt: new Date().toISOString()
          };
          sessionStorage.setItem('picklepoint_last_submitted_booking', JSON.stringify(savedBookingInfo));
          localStorage.setItem('picklepoint_last_submitted_booking', JSON.stringify(savedBookingInfo));
          window.dispatchEvent(new Event('picklepoint_booking_added'));
        } catch (e) {}
        sendBookingConfirmationEmail({
          bookingId: refNum,
          courtName: checkoutDetails.courtName,
          date: checkoutDetails.date,
          slots: checkoutDetails.slots,
          totalCost: finalTotal,
          userEmail: email,
          userName: name,
          paymentMethod: resolvedPaymentMethod,
          bookingReference: refNum,
          ownerCompanyName: ownerCompanyName || checkoutDetails.courtName,
          ownerCompanyAddress: ownerCompanyAddress || checkoutDetails.courtLocation,
          ownerEmail,
          ownerPhone,
        }).catch((err) => console.warn('Automated confirmation email failed:', err));

        // Dispatch instant notification emails to Client Admin (Required) and Managers (Optional)
        dispatchAdminCheckoutNotifications();
      } catch (err) {
        console.error('Error saving checkout booking:', err);
        setError('Failed to record reservation. Please check network connection and try again.');
        setIsErrorModalOpen(true);
      } finally {
        setIsProcessing(false);
      }
    } else {
      setTimeout(() => {
        try {
          const bookingsStr = localStorage.getItem('picklepoint_bookings');
          const bookings = bookingsStr ? JSON.parse(bookingsStr) : [];
          const localPayload = {
            ...docPayload,
            id: refNum,
            bookingId: refNum,
            courtOwnerId: courtOwnerId || checkoutDetails.courtOwnerId || '',
            companyId: companyId || '',
            ownerCompanyName: ownerCompanyName || checkoutDetails.courtName,
            ownerCompanyAddress: ownerCompanyAddress || checkoutDetails.courtLocation,
            ownerEmail,
            ownerPhone,
          };
          bookings.push(localPayload);
          localStorage.setItem('picklepoint_bookings', JSON.stringify(bookings));
          setBookingRef(refNum);
          setSuccess(true);
          try {
            const savedBookingInfo = {
              bookingRef: refNum,
              checkoutDetails,
              submittedAt: new Date().toISOString()
            };
            sessionStorage.setItem('picklepoint_last_submitted_booking', JSON.stringify(savedBookingInfo));
            localStorage.setItem('picklepoint_last_submitted_booking', JSON.stringify(savedBookingInfo));
            window.dispatchEvent(new Event('picklepoint_booking_added'));
          } catch (e) {}
          sendBookingConfirmationEmail({
            bookingId: refNum,
            courtName: checkoutDetails.courtName,
            date: checkoutDetails.date,
            slots: checkoutDetails.slots,
            totalCost: finalTotal,
            userEmail: email,
            userName: name,
            paymentMethod: resolvedPaymentMethod,
            bookingReference: refNum,
            ownerCompanyName: ownerCompanyName || checkoutDetails.courtName,
            ownerCompanyAddress: ownerCompanyAddress || checkoutDetails.courtLocation,
            ownerEmail,
            ownerPhone,
          }).catch((err) => console.warn('Automated confirmation email failed:', err));

          // Dispatch instant notification emails to Client Admin (Required) and Managers (Optional)
          dispatchAdminCheckoutNotifications();
        } catch (err) {
          setError('Failed to record reservation locally.');
          setIsErrorModalOpen(true);
        } finally {
          setIsProcessing(false);
        }
      }, 1200);
    }
  };

  // Handle Form Submission
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOpenPlay) {
      const freshSlots = await fetchLiveOpenPlayRemainingSlots();
      const slotsToCheck = freshSlots !== null ? freshSlots : effectiveMaxSlots;
      if (slotsToCheck <= 0) {
        setError('This Open Play session is fully booked. Registration capacity has been reached.');
        setIsErrorModalOpen(true);
        return;
      }
      if (playerCount > slotsToCheck) {
        const allowedGuests = getMaxAllowedGuests(slotsToCheck, isAddGuestOnly);
        handlePlayerCountChange(slotsToCheck, slotsToCheck);
        setError(
          allowedGuests === 0
            ? `Only ${slotsToCheck} slot remaining. You cannot add guests for this booking.`
            : `Only ${slotsToCheck} slot(s) remaining (max +${allowedGuests} ${allowedGuests === 1 ? 'guest' : 'guests'}). Your guest count has been adjusted.`
        );
        setIsErrorModalOpen(true);
        return;
      }
    }
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError('Please fill in your contact information.');
      setIsErrorModalOpen(true);
      return;
    }
    if (isDuprSession && !duprId.trim()) {
      setError('DUPR ID is required for DUPR rated Open Play sessions.');
      setIsErrorModalOpen(true);
      return;
    }
    if (finalTotal > 0) {
      if (!gcashReferenceNumber.trim()) {
        setError('Please enter your 13-digit GCash Reference Number.');
        setIsErrorModalOpen(true);
        return;
      }
      if (gcashReferenceNumber.replace(/\D/g, '').length !== 13) {
        setError('GCash Reference Number must be exactly 13 digits.');
        setIsErrorModalOpen(true);
        return;
      }
      if (!receiptImageBase64) {
        setError('Please upload your payment receipt/screenshot.');
        setIsErrorModalOpen(true);
        return;
      }
    }
    setError('');
    executeBooking();
  };

  const handlePrint = () => {
    window.print();
  };

  const handleResetToHome = () => {
    try {
      sessionStorage.removeItem('picklepoint_last_submitted_booking');
      localStorage.removeItem('picklepoint_last_submitted_booking');
    } catch (e) {}
    setCheckoutDetails(null);
    setSelectedCourtId('');
    setView('landing');
  };

  // ----------------------------------------------------
  // RENDER SUCCESS STATE (Digital Receipt / Ticket)
  // ----------------------------------------------------
  if (success) {
    const isGenericStubHost = (name?: string) =>
      !name ||
      name.trim().toLowerCase() === 'picklepoint venue' ||
      name.trim().toLowerCase() === 'picklepoint venue host' ||
      name.trim().toLowerCase() === 'book picklecourt venue';

    const displayHostName =
      (!isGenericStubHost(ownerCompanyName) ? ownerCompanyName : '') ||
      (!isGenericStubHost(checkoutDetails.companyName) ? checkoutDetails.companyName : '') ||
      (!isGenericStubHost(checkoutDetails.ownerCompanyName) ? checkoutDetails.ownerCompanyName : '') ||
      checkoutDetails.courtName ||
      'PickleZone1';
    const displayCompanyLogo = checkoutDetails.companyLogoUrl || checkoutDetails.courtImage || '';
    const displayHostAddress = ownerCompanyAddress || checkoutDetails.companyAddress || checkoutDetails.courtLocation || 'Pickleball Court Facility';
    const mapDirectionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(displayHostAddress || checkoutDetails.courtName)}`;

    const computeSlotRangeAndHours = () => {
      const slots = checkoutDetails.slots || [];
      if (!slots.length) return { range: 'N/A', totalHours: '0 Hours Game Play' };

      if (slots.length === 1) {
        const s = slots[0];
        if (s.includes('(')) {
          const parts = s.split('(');
          const range = parts[0].trim();
          const hrs = parts[1].replace(')', '').trim();
          const formattedHrs = hrs.toLowerCase().includes('hr')
            ? hrs.replace(/hrs?/i, 'Hours') + ' Game Play'
            : hrs + ' Game Play';
          return { range, totalHours: formattedHrs };
        }
        return { range: s, totalHours: '1 Hour Game Play' };
      }

      const firstStart = slots[0].split(' - ')[0].trim();
      const lastEnd = slots[slots.length - 1].split(' - ')[1]?.split('(')[0]?.trim() || slots[slots.length - 1].trim();
      return {
        range: `${firstStart} - ${lastEnd}`,
        totalHours: `${slots.length} Hours Game Play`
      };
    };

    const slotRangeInfo = computeSlotRangeAndHours();

    const isApproved = liveBookingStatus === 'approved' || liveBookingStatus === 'paid';
    const isCancelled = liveBookingStatus === 'cancelled' || liveBookingStatus === 'rejected';

    return (
      <div className="max-w-xl mx-auto px-4 py-8 animate-fade-in font-sans">
        <div className="text-center mb-8">
          <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full border mb-4 animate-scale-in ${
            isApproved
              ? 'bg-brand-emerald/10 border-brand-emerald/30 text-brand-emerald shadow-[0_0_20px_rgba(16,185,129,0.3)]'
              : isCancelled
              ? 'bg-red-500/10 border-red-500/30 text-red-400'
              : 'bg-brand-lime/10 border-brand-lime/30 text-brand-lime shadow-[0_0_20px_rgba(181,245,41,0.2)]'
          }`}>
            {isCancelled ? <X className="w-8 h-8" /> : <CheckCircle className="w-8 h-8" />}
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {isApproved ? '✓ Booking Approved & Confirmed!' : isCancelled ? 'Reservation Cancelled' : 'Receipt Submitted!'}
          </h2>
          <p className="text-slate-400 text-xs mt-1.5 px-4 leading-relaxed">
            {isApproved
              ? 'Your GCash payment has been verified and approved by the facility host. Your court pass is active!'
              : isCancelled
              ? 'This reservation request was cancelled or declined by the venue administrator.'
              : 'Your GCash payment is pending administrator review. Your ticket voucher will activate once approved.'}
          </p>
        </div>

        {/* Perforated Printable Ticket */}
        <div className="bg-[#0e1424] border border-slate-800 rounded-3xl overflow-hidden relative shadow-2xl print:border-none print:shadow-none">
          {/* Top colored indicator */}
          <div className={`h-2 bg-gradient-to-r ${
            isApproved
              ? 'from-emerald-500 via-teal-400 to-brand-lime'
              : isCancelled
              ? 'from-red-500 via-rose-500 to-amber-500'
              : 'from-blue-500 via-purple-500 to-brand-lime'
          }`}></div>

          {/* Ticket Header with Large Reference No. */}
          <div className="p-6 pb-5 border-b border-dashed border-slate-800 relative">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider inline-block mb-1.5 ${
                  isApproved
                    ? 'bg-brand-emerald/20 border border-brand-emerald/40 text-brand-emerald'
                    : isCancelled
                    ? 'bg-red-500/20 border border-red-500/40 text-red-400'
                    : 'bg-blue-500/10 border border-blue-500/25 text-blue-400'
                }`}>
                  {isApproved ? '✓ Approved & Confirmed' : isCancelled ? '✗ Cancelled / Rejected' : '⏳ Pending Verification'}
                </span>
                <h3 className="text-xl font-extrabold text-white leading-tight">
                  {checkoutDetails.courtName}
                </h3>
              </div>

              {/* Enlarged Booking Reference No with Copy Clip Icon */}
              <div className="text-left sm:text-right bg-slate-900/90 border border-brand-lime/30 px-3.5 py-2 rounded-2xl shadow-inner flex flex-col sm:items-end">
                <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Booking Reference No</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xl md:text-2xl font-black text-brand-lime font-mono tracking-wider">
                    {bookingRef}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(bookingRef);
                      setIsRefCopied(true);
                      setTimeout(() => setIsRefCopied(false), 2000);
                    }}
                    title="Copy Reference Number"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-brand-lime transition-all cursor-pointer border border-slate-700 flex items-center justify-center flex-shrink-0"
                  >
                    {isRefCopied ? (
                      <Check className="w-4 h-4 text-green-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {isRefCopied && (
                  <span className="text-[9px] text-green-400 font-bold block mt-0.5">Copied to clipboard!</span>
                )}
              </div>
            </div>
            
            {/* Left and Right punches for perforated ticket look */}
            <div className="absolute -bottom-3 -left-3 w-6 h-6 rounded-full bg-dark-bg border-r border-slate-800 z-10"></div>
            <div className="absolute -bottom-3 -right-3 w-6 h-6 rounded-full bg-dark-bg border-l border-slate-800 z-10"></div>
          </div>

          {/* Company Owner & Venue Details Section + Logo + View Map */}
          <div className="px-6 py-4 bg-slate-950/70 border-b border-dashed border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {displayCompanyLogo ? (
                <img src={displayCompanyLogo} alt={displayHostName} className="w-10 h-10 rounded-full object-cover border border-brand-lime/40 flex-shrink-0" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-brand-lime/10 border border-brand-lime/30 text-brand-lime flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
              )}
              <div className="text-left">
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">Venue Host / Facility Owner</span>
                <span className="text-xs font-black text-white block">{displayHostName}</span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 text-slate-500 flex-shrink-0" /> {displayHostAddress}
                </span>
              </div>
            </div>

            {/* View Map Button */}
            <a
              href={mapDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto text-center inline-flex items-center justify-center gap-1.5 text-xs font-extrabold text-brand-lime hover:text-white bg-brand-lime/10 hover:bg-brand-lime/20 border border-brand-lime/30 px-3.5 py-2 rounded-xl transition-all cursor-pointer shadow-sm flex-shrink-0"
            >
              <MapPin className="w-3.5 h-3.5" /> View Map <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Ticket Details (Date, Time Slot Range, Hours Gameplay) */}
          <div className="p-6 py-5 space-y-4 border-b border-dashed border-slate-800 relative">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <span className="text-xs text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-brand-lime" /> Scheduled Date
                </span>
                <span className="text-xs font-bold text-slate-200 block">
                  {formatDate(checkoutDetails.date)}
                </span>
              </div>

              {/* Time Slot Range & Hours Gameplay */}
              <div className="space-y-1">
                <span className="text-xs text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-brand-lime" /> Reserved Time Window
                </span>
                <div className="space-y-1">
                  <span className="text-sm font-black text-brand-lime block font-mono">
                    {slotRangeInfo.range}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-purple-500/10 border border-purple-500/30 text-purple-300 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                    <Zap className="w-3 h-3 text-purple-400" /> {slotRangeInfo.totalHours}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-900/80">
              <div className="space-y-1">
                <span className="text-xs text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-lime" /> Payment Information
                </span>
                <div className="flex items-center justify-between text-xs text-slate-300 pt-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> GCash Reference Code
                  </span>
                  <span className="font-bold text-slate-200 font-mono">
                    {gcashReferenceNumber}
                  </span>
                </div>
              </div>
            </div>

            {/* Equipment list if present */}
            {checkoutDetails.rentals.length > 0 && (
              <div className="pt-3 border-t border-slate-900/60">
                <span className="text-xs text-slate-500 font-bold uppercase tracking-wider block mb-1">Add-ons Selected</span>
                <div className="grid grid-cols-1 gap-1 text-xs text-slate-350">
                  {checkoutDetails.rentals.map((r, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>{r.name} (x{r.quantity})</span>
                      <span className="font-semibold text-slate-200">₱{r.price * r.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Left and Right punches */}
            <div className="absolute -bottom-3 -left-3 w-6 h-6 rounded-full bg-dark-bg border-r border-slate-800 z-10"></div>
            <div className="absolute -bottom-3 -right-3 w-6 h-6 rounded-full bg-dark-bg border-l border-slate-800 z-10"></div>
          </div>

          {/* Ticket Footer / Barcode Area */}
          <div className="p-6 pt-5 bg-slate-900/10 text-center space-y-4">
            <div className="flex justify-between items-baseline font-bold text-sm border-b border-slate-800/60 pb-3">
              <span className="text-xs text-slate-400">Total Charged</span>
              <span className="text-brand-lime font-sans text-lg">₱{finalTotal}</span>
            </div>

            {/* SVG Custom Barcode Mock */}
            <div className="flex flex-col items-center justify-center space-y-2 pt-2">
              <div className="bg-white p-3 rounded-2xl inline-block shadow-inner select-none">
                <svg className="w-64 h-12 text-slate-950" viewBox="0 0 100 20" fill="currentColor">
                  <rect x="0" y="0" width="2" height="20" />
                  <rect x="4" y="0" width="1" height="20" />
                  <rect x="7" y="0" width="3" height="20" />
                  <rect x="12" y="0" width="1" height="20" />
                  <rect x="14" y="0" width="2" height="20" />
                  <rect x="18" y="0" width="4" height="20" />
                  <rect x="24" y="0" width="1" height="20" />
                  <rect x="27" y="0" width="2" height="20" />
                  <rect x="31" y="0" width="3" height="20" />
                  <rect x="36" y="0" width="1" height="20" />
                  <rect x="39" y="0" width="2" height="20" />
                  <rect x="43" y="0" width="1" height="20" />
                  <rect x="46" y="0" width="4" height="20" />
                  <rect x="52" y="0" width="2" height="20" />
                  <rect x="56" y="0" width="1" height="20" />
                  <rect x="59" y="0" width="3" height="20" />
                  <rect x="64" y="0" width="1" height="20" />
                  <rect x="67" y="0" width="2" height="20" />
                  <rect x="71" y="0" width="4" height="20" />
                  <rect x="77" y="0" width="1" height="20" />
                  <rect x="80" y="0" width="2" height="20" />
                  <rect x="84" y="0" width="3" height="20" />
                  <rect x="89" y="0" width="1" height="20" />
                  <rect x="92" y="0" width="2" height="20" />
                  <rect x="96" y="0" width="1" height="20" />
                  <rect x="98" y="0" width="2" height="20" />
                </svg>
                <div className="text-[8px] text-slate-800 font-sans tracking-[0.4em] mt-1 font-bold">
                  {bookingRef.replace(/-/g, '')}
                </div>
              </div>
              <span className="text-[8.5px] text-slate-500 font-sans font-semibold uppercase tracking-wider">
                VOUCHER PENDING REVIEW • SCAN ONCE APPROVED
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons & Cancellation Control */}
        {isCancelled ? (
          <div className="mt-6 p-5 bg-red-500/10 border border-red-500/30 rounded-3xl text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-center gap-2 text-red-400 font-bold text-xs">
              <Check className="w-4 h-4 text-red-400" />
              <span>Reservation Cancelled & Time Slot Released</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed px-2">
              Your reservation request for court time slots on <strong className="text-white">{formatDate(checkoutDetails.date)}</strong> has been cancelled. The time slots are now available for booking again.
            </p>
            <button
              onClick={() => {
                try {
                  sessionStorage.removeItem('picklepoint_last_submitted_booking');
                  localStorage.removeItem('picklepoint_last_submitted_booking');
                } catch (e) {}
                setCheckoutDetails(null);
                setView('details');
              }}
              className="w-full py-3.5 rounded-2xl bg-brand-lime text-dark-bg hover:bg-[#a6e224] transition-all font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-xl shadow-brand-lime/10"
            >
              <ArrowLeft className="w-4 h-4 text-dark-bg" /> Back to Scheduling Calendar
            </button>
          </div>
        ) : (
          <div className="mt-8 space-y-3 print:hidden">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={handlePrint}
                className="w-full py-3.5 rounded-2xl bg-brand-lime text-dark-bg hover:bg-[#a6e224] transition-all font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-xl shadow-brand-lime/10 hover:scale-[1.01]"
              >
                <Download className="w-4 h-4 text-dark-bg" /> Print Ticket
              </button>
              <button
                onClick={() => {
                  try {
                    sessionStorage.removeItem('picklepoint_last_submitted_booking');
                    localStorage.removeItem('picklepoint_last_submitted_booking');
                  } catch (e) {}
                  setCheckoutDetails(null);
                  handleBackToScheduling();
                }}
                className="w-full py-3.5 rounded-2xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-white transition-all font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.01]"
              >
                <ArrowLeft className="w-4 h-4 text-brand-lime" /> Scheduling
              </button>
              <button
                onClick={handleResetToHome}
                className="w-full py-3.5 rounded-2xl bg-slate-900 border border-slate-700 hover:border-slate-500 text-white transition-all font-sans font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.01]"
              >
                <CheckCircle className="w-4 h-4 text-brand-lime" /> Home
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ----------------------------------------------------
  // MAIN PAYMENT AND CHECKOUT RENDER FLOW (GCASH SOLE PAYMENT)
  // ----------------------------------------------------
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 font-sans animate-fade-in">
      {/* Top Breadcrumb Back button */}
      <button
        onClick={handleBackToScheduling}
        className={`${mobileStage === 'summary' ? 'inline-flex' : 'hidden lg:inline-flex'} items-center gap-2 text-slate-400 hover:text-white transition-colors text-xs font-bold uppercase tracking-wider mb-6 cursor-pointer`}
      >
        <ArrowLeft className="w-4 h-4 text-brand-lime" /> Back to Scheduling
      </button>

      <div className="flex flex-col lg:grid lg:grid-cols-12 gap-8 items-stretch lg:items-start w-full">
        
        {/* Left Column - Billing and GCash Payment Forms (Lg spans 7) */}
        <div className={`${mobileStage === 'process' ? 'block' : 'hidden lg:block'} lg:col-span-7 order-2 lg:order-1 space-y-6 w-full animate-fade-in`}>
          
          {/* Mobile Back to Order Summary Banner */}
          <div className="lg:hidden mb-2">
            <button
              type="button"
              onClick={() => {
                setMobileStage('summary');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="w-full py-3 px-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 font-bold text-xs flex items-center justify-between transition-all cursor-pointer shadow-md active:scale-[0.98]"
            >
              <span className="flex items-center gap-2">
                <ArrowLeft className="w-4 h-4 text-brand-lime" />
                <span>Back to Order Summary</span>
              </span>
              <span className="text-brand-lime font-mono font-black text-xs">₱{finalTotal}</span>
            </button>
          </div>

          {/* STEP PROGRESS TRACKER BAR */}
          <div ref={stepperRef} className="glass-panel border border-slate-800 rounded-3xl p-4 shadow-xl w-full scroll-mt-24">
            <div className="flex items-center justify-between relative px-2">
              {/* Background Connecting Line Container */}
              <div className="absolute top-1/2 left-8 right-8 sm:left-12 sm:right-12 -translate-y-1/2 h-1 bg-slate-800/80 rounded-full overflow-hidden -z-0">
                <div
                  className="h-full bg-brand-lime transition-all duration-500 rounded-full shadow-[0_0_10px_rgba(181,245,41,0.5)]"
                  style={{ width: checkoutStep === 1 ? '0%' : checkoutStep === 2 ? '50%' : '100%' }}
                ></div>
              </div>

              {/* Step 1 Badge */}
              <button
                type="button"
                onClick={() => { setCheckoutStep(1); scrollToStepper(); }}
                className={`relative z-10 flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-black transition-all cursor-pointer ${
                  checkoutStep === 1
                    ? 'bg-brand-lime text-dark-bg border-brand-lime shadow-lg shadow-brand-lime/30 scale-105'
                    : checkoutStep > 1
                    ? 'bg-slate-900 text-brand-lime border-brand-lime/40'
                    : 'bg-slate-950 text-slate-500 border-slate-800'
                }`}
              >
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black border border-current">1</span>
                <span className="hidden sm:inline">1. Your Info</span>
              </button>

              {/* Step 2 Badge */}
              <button
                type="button"
                onClick={() => { if (validateStep1()) { setCheckoutStep(2); scrollToStepper(); } }}
                className={`relative z-10 flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-black transition-all cursor-pointer ${
                  checkoutStep === 2
                    ? 'bg-brand-lime text-dark-bg border-brand-lime shadow-lg shadow-brand-lime/30 scale-105'
                    : checkoutStep > 2
                    ? 'bg-slate-900 text-brand-lime border-brand-lime/40'
                    : 'bg-slate-950 text-slate-500 border-slate-800'
                }`}
              >
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black border border-current">2</span>
                <span className="hidden sm:inline">2. Payment</span>
              </button>

              {/* Step 3 Badge */}
              <button
                type="button"
                onClick={() => { if (validateStep1()) { setCheckoutStep(3); scrollToStepper(); } }}
                className={`relative z-10 flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-black transition-all cursor-pointer ${
                  checkoutStep === 3
                    ? 'bg-brand-lime text-dark-bg border-brand-lime shadow-lg shadow-brand-lime/30 scale-105'
                    : 'bg-slate-950 text-slate-500 border-slate-800'
                }`}
              >
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black border border-current">3</span>
                <span className="hidden sm:inline">3. Verification</span>
              </button>
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-6 border border-slate-800 shadow-2xl relative overflow-hidden w-full">
            {/* Ambient subtle light overlay */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-3xl pointer-events-none"></div>

            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-lime" /> Complete Reservation
            </h2>
            <p className="text-xs text-slate-400 mt-1 pb-4 border-b border-slate-800/80">
              {checkoutStep === 1 && 'Step 1: Provide your contact details and guest options to proceed.'}
              {checkoutStep === 2 && 'Step 2: Transfer payment to the official GCash merchant account below.'}
              {checkoutStep === 3 && 'Step 3: Enter your 13-digit GCash reference code and upload receipt proof.'}
            </p>

            {/* Error Message banner */}
            {error && (
              <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-2xl flex items-center gap-2.5 mt-4 select-none animate-fade-in">
                <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0 animate-ping"></span>
                <span className="font-semibold">{error}</span>
              </div>
            )}

            <form id="checkout-form" onSubmit={handlePaymentSubmit} className="space-y-6 pt-5">
              
              {/* STEP 1: Contact Details & Guest Options */}
              {checkoutStep === 1 && (
                <div className="space-y-6 animate-fade-in">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm md:text-base font-bold text-white flex items-center gap-3">
                        <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-sm text-brand-lime font-black shadow-[0_0_15px_rgba(181,245,41,0.15)] flex-shrink-0">1</span>
                        Contact Information
                      </h3>
                      {user && (
                        <span className="text-[10px] bg-brand-lime/10 text-brand-lime px-2 py-0.5 rounded-full border border-brand-lime/20 font-bold uppercase">
                          Signed In
                        </span>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10.5px] font-bold text-slate-400 flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-brand-lime" /> Full Name
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="John Doe"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full bg-slate-900/60 border border-slate-800 hover:border-slate-700 text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20 transition-all"
                        />
                      </div>
                      
                      <div className="space-y-1.5">
                        <label className="text-[10.5px] font-bold text-slate-400 flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-brand-lime" /> Email Address
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="john@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full bg-slate-900/60 border border-slate-800 hover:border-slate-700 text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20 transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[10.5px] font-bold text-slate-400 flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-brand-lime" /> GCash Mobile Number <span className="text-rose-400 font-bold">*</span>
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="09171234567"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                          className="w-full bg-slate-900/60 border border-slate-800 hover:border-slate-700 text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20 transition-all"
                        />
                        <span className="text-[10px] text-slate-500 block leading-normal">
                          Phone number associated with payment tracking.
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[10.5px] font-bold text-slate-400 flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Trophy className="w-3.5 h-3.5 text-brand-lime" /> DUPR ID
                            {isDuprSession && <span className="text-amber-400 font-bold">*</span>}
                          </span>
                          {isDuprSession && (
                            <span className="text-[9.5px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/30 font-bold uppercase">
                              Required for DUPR
                            </span>
                          )}
                        </label>
                        <input
                          type="text"
                          required={isDuprSession}
                          placeholder={isDuprSession ? "e.g. RGDK2E" : "e.g. RGDK2E (Optional)"}
                          value={duprId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDuprId(val);
                            if (val.trim()) setDuprError(null);
                            if (typeof window !== 'undefined') {
                              try {
                                localStorage.setItem('picklepoint_user_duprId', val.trim());
                              } catch (err) {}
                            }
                          }}
                          className={`w-full bg-slate-900/60 border text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none transition-all ${
                            duprError
                              ? 'border-red-500/80 ring-1 ring-red-500/30'
                              : 'border-slate-800 hover:border-slate-700 focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20'
                          }`}
                        />
                        <div className="flex items-center justify-between text-[10px] mt-1 gap-2 flex-wrap">
                          <span className={duprError ? 'text-red-400 font-semibold' : 'text-slate-500'}>
                            {duprError
                              ? duprError
                              : isDuprSession
                              ? 'Required for DUPR rated sessions.'
                              : 'Optional DUPR profile ID.'}
                          </span>
                          <a
                            href="https://dashboard.dupr.com/signup"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-brand-lime hover:underline font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <span>Don't have one? Sign up for DUPR</span>
                            <ExternalLink className="w-3 h-3 text-brand-lime" />
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* OPEN PLAY GUEST (+1 / +2) QUANTITY & EMAIL SELECTOR */}
                    {isOpenPlay && !isDuprSession && (
                      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4 animate-fade-in text-left mt-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                          <div>
                            <h4 className="text-xs md:text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                              <Users className="w-4 h-4 text-brand-lime" /> Reserve Spots / Bring Guests (+1)
                              {isDuprSession && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-extrabold tracking-wide">
                                  Disabled for DUPR
                                </span>
                              )}
                            </h4>
                            <p className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                              <span>
                                {isDuprSession
                                  ? 'Guest reservations (+1) are disabled for DUPR rated sessions.'
                                  : 'Select total spots to reserve for yourself and your guests.'}
                              </span>
                              {!isDuprSession && (
                                <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-brand-lime/30 text-brand-lime text-[10px] font-bold">
                                  {maxAllowedGuests === 0
                                    ? `No guests allowed (${effectiveMaxSlots} slot left)`
                                    : `Max +${maxAllowedGuests} ${maxAllowedGuests === 1 ? 'Guest' : 'Guests'} (${effectiveMaxSlots} ${effectiveMaxSlots === 1 ? 'slot' : 'slots'} left)`}
                                </span>
                              )}
                            </p>
                          </div>

                          {/* Stepper Quantity Control */}
                          <div className={`flex items-center gap-3 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 shadow-inner ${isDuprSession ? 'opacity-50 cursor-not-allowed' : ''}`}>
                            <button
                              type="button"
                              onClick={() => handlePlayerCountChange(playerCount - 1)}
                              disabled={isDuprSession || playerCount <= 1}
                              className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 font-extrabold text-sm flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                              -
                            </button>

                            <div className="text-center min-w-[65px]">
                              <span className="text-xs font-black text-white block">
                                {isAddGuestOnly ? `+${playerCount} ${playerCount === 1 ? 'Guest' : 'Guests'}` : `${playerCount} ${playerCount === 1 ? 'Spot' : 'Spots'}`}
                              </span>
                              {!isAddGuestOnly && playerCount > 1 && (
                                <span className="text-[9px] font-bold text-brand-lime block uppercase">
                                  (+{playerCount - 1} {playerCount - 1 === 1 ? 'Guest' : 'Guests'})
                                </span>
                              )}
                              {isAddGuestOnly && (
                                <span className="text-[9px] font-bold text-purple-300 block uppercase">
                                  Adding Guest(s)
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handlePlayerCountChange(playerCount + 1)}
                              disabled={isDuprSession || playerCount >= effectiveMaxSlots}
                              className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-brand-lime font-extrabold text-sm flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* DUPR Rating Notice */}
                        {isDuprSession && (
                          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-start gap-2.5">
                            <Trophy className="w-4.5 h-4.5 text-amber-400 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold text-amber-300 block">DUPR Rated Session Restriction</span>
                              <p className="text-[11px] text-amber-200/80 mt-0.5 leading-relaxed">
                                Bringing guests is disabled for DUPR rated sessions. Each player must sign up individually with their own account for accurate DUPR ID.
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Guest Input List */}
                        {guests.length > 0 && (
                          <div className="space-y-3 pt-1">
                            <div className="text-[10.5px] font-bold text-brand-lime uppercase tracking-wider flex items-center justify-between">
                              <span>Guest Information ({guests.length})</span>
                              <span className="text-slate-500 font-normal text-[10px]">Guest email receives event invitation</span>
                            </div>

                            {guests.map((guest, idx) => (
                              <div key={idx} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                                <div className="text-[11px] font-bold text-slate-300">
                                  Guest #{idx + 1}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                                      Guest #{idx + 1} Name <span className="text-rose-400 font-bold">* (Required)</span>
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      placeholder={`e.g. Guest ${idx + 1} Name`}
                                      value={guest.name}
                                      onChange={(e) => handleGuestChange(idx, 'name', e.target.value)}
                                      className={`w-full bg-slate-900 border text-white rounded-lg px-3 py-2 text-xs focus:outline-none ${
                                        guestNameErrors[idx] ? 'border-red-500 focus:border-red-500' : 'border-slate-800 focus:border-brand-lime'
                                      }`}
                                    />
                                    {guestNameErrors[idx] && (
                                      <span className="text-[10px] text-red-400 mt-1 block font-semibold">
                                        {guestNameErrors[idx]}
                                      </span>
                                    )}
                                  </div>

                                  <div>
                                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                                      Guest Email <span className="text-slate-500 font-normal">(Optional)</span>
                                    </label>
                                    <input
                                      type="email"
                                      placeholder="guest@example.com"
                                      value={guest.email}
                                      onChange={(e) => handleGuestChange(idx, 'email', e.target.value)}
                                      className={`w-full bg-slate-900 border text-white rounded-lg px-3 py-2 text-xs focus:outline-none ${
                                        guestEmailErrors[idx] ? 'border-red-500 focus:border-red-500' : 'border-slate-800 focus:border-brand-lime'
                                      }`}
                                    />
                                    {guestEmailErrors[idx] && (
                                      <span className="text-[10px] text-red-400 mt-1 block font-semibold">
                                        {guestEmailErrors[idx]}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-6 border-t border-slate-800 flex justify-end">
                    <button
                      type="button"
                      onClick={handleNextFromStep1}
                      className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-brand-lime text-dark-bg font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/10 hover:scale-[1.02]"
                    >
                      <span>Continue to GCash Payment</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: GCash Payment Details */}
              {checkoutStep === 2 && (
                <div className="space-y-6 animate-fade-in">
                  {isFullyCoveredByVoucher ? (
                    /* Section 2: 100% Voucher Waiver Card */
                    <div className="space-y-4 pt-2">
                      <h3 className="text-sm md:text-base font-bold text-white flex items-center gap-3">
                        <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-sm text-brand-lime font-black shadow-[0_0_15px_rgba(181,245,41,0.15)] flex-shrink-0">2</span>
                        Voucher Confirmation & Waiver
                      </h3>

                      <div className="relative overflow-hidden bg-gradient-to-br from-brand-lime/15 via-emerald-950/20 to-slate-900/60 border border-brand-lime/30 rounded-3xl p-5 md:p-6 shadow-xl space-y-4 text-left">
                        <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-brand-lime/10 blur-2xl pointer-events-none"></div>
                        
                        <div className="flex items-center justify-between pb-3 border-b border-brand-lime/20">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-brand-lime/20 border border-brand-lime/40 flex items-center justify-center text-brand-lime">
                              <Tag className="w-4 h-4" />
                            </div>
                            <div>
                              <h4 className="text-xs md:text-sm font-extrabold text-white">100% Covered by Rebooking Voucher</h4>
                              <p className="text-[11px] text-brand-lime font-mono font-bold">{appliedVoucher?.code}</p>
                            </div>
                          </div>
                          <span className="text-[10px] font-black bg-brand-lime/20 border border-brand-lime/40 text-brand-lime px-3 py-1 rounded-full uppercase tracking-wider">
                            ₱0 Due
                          </span>
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-850 space-y-2 text-left">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                            <CheckCircle className="w-4 h-4 text-brand-lime" />
                            <span>No cash transfer or GCash receipt required.</span>
                          </div>
                          <p className="text-[11px] text-slate-400 pl-6 leading-relaxed">
                            Your reservation is completely covered by credit voucher <span className="font-mono font-bold text-brand-lime">{appliedVoucher?.code}</span>. Simply click Continue below to complete your booking.
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Section 2: Standard GCash Manual QR Transfer */
                    <div className="space-y-4 pt-2">
                      <h3 className="text-sm md:text-base font-bold text-white flex items-center gap-3">
                        <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-sm text-brand-lime font-black shadow-[0_0_15px_rgba(181,245,41,0.15)] flex-shrink-0">2</span>
                        GCash QR Payment Transfer
                      </h3>

                      <div className="relative overflow-hidden bg-gradient-to-br from-blue-950/40 via-blue-950/20 to-slate-900/40 border border-blue-500/20 rounded-3xl p-5 md:p-6 shadow-xl space-y-6">
                        {/* Glowing blue accent in background */}
                        <div className="absolute -top-16 -left-16 w-36 h-36 rounded-full bg-blue-600/10 blur-3xl pointer-events-none"></div>
                        
                        {/* Portal Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-blue-900/30">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white shadow-lg">G</div>
                            <div>
                              <h4 className="text-xs font-bold text-white uppercase tracking-wider">GCash Instant QR Checkout</h4>
                              <p className="text-[10px] text-blue-400">Scan QR Code or send manually to the numbers below</p>
                            </div>
                          </div>
                          <span className="text-[10px] font-extrabold bg-blue-600/10 border border-blue-500/20 text-blue-400 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                            Official Payment
                          </span>
                        </div>

                        {/* Merchant Details copy panel */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="bg-slate-950/50 border border-blue-900/20 rounded-2xl p-4 flex flex-col justify-between relative transition-colors">
                            <div>
                              <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest block mb-0.5">GCash Account Name</span>
                              <h5 className="text-sm font-bold text-white truncate">{globalGcashName || 'PicklePoint Merchant'}</h5>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(globalGcashName || 'PicklePoint Merchant', 'name')}
                              className="self-end mt-2 flex items-center gap-1 text-[10px] font-bold text-blue-400 hover:text-white transition-colors cursor-pointer bg-blue-955/50 hover:bg-blue-900/40 px-2.5 py-1 rounded-lg border border-blue-900/30"
                            >
                              {copiedField === 'name' ? (
                                <>
                                  <Check className="w-3 h-3 text-green-400" /> Copied!
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Copy Name
                                </>
                              )}
                            </button>
                          </div>

                          <div className="bg-slate-950/50 border border-blue-900/20 rounded-2xl p-4 flex flex-col justify-between relative transition-colors">
                            <div>
                              <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest block mb-0.5">GCash Account Number</span>
                              <h5 className="text-sm font-mono font-bold text-brand-lime tracking-wider">{globalGcashNumber || '0917-XXX-XXXX'}</h5>
                            </div>
                            <div className="flex gap-2 justify-end mt-2">
                              {availableAccounts.length > 1 && !checkoutDetails.gcashAccountId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTempSelectedAccountId(selectedAccountId);
                                    setIsGcashAccountModalOpen(true);
                                  }}
                                  className="flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-white transition-colors cursor-pointer bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg"
                                >
                                  Switch Account
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopy(globalGcashNumber || '', 'number')}
                                className="flex items-center gap-1 text-[10px] font-bold text-blue-400 hover:text-white transition-colors cursor-pointer bg-blue-955/50 hover:bg-blue-900/40 px-2.5 py-1 rounded-lg border border-blue-900/30"
                              >
                                {copiedField === 'number' ? (
                                  <>
                                    <Check className="w-3 h-3 text-green-400" /> Copied!
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" /> Copy Number
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* QR code and scanning visual instructions */}
                        <div className="flex flex-col sm:flex-row items-center gap-6 bg-slate-950/40 border border-blue-955/60 rounded-2xl p-6">
                          {/* Scanner Mockup Screen */}
                          <div className="relative group flex-shrink-0 mx-auto sm:mx-0">
                            <div className="absolute -inset-1 rounded-3xl bg-gradient-to-tr from-blue-600 to-brand-lime opacity-35 blur group-hover:opacity-75 transition duration-500"></div>
                            <div 
                              onClick={() => setReceiptLightboxImage(globalGcashQr || '/placeholder-qr.png')}
                              className="relative w-56 h-56 sm:w-64 sm:h-64 bg-white rounded-2xl p-3 flex flex-col items-center justify-center overflow-hidden shadow-2xl select-none cursor-pointer group-hover:scale-[1.02] transition-transform duration-300"
                            >
                              {globalGcashQr ? (
                                <img 
                                  src={globalGcashQr} 
                                  alt="Merchant GCash QR Code" 
                                  className="w-full h-full object-contain rounded-lg" 
                                />
                              ) : (
                                <div className="text-slate-850 font-extrabold flex flex-col items-center justify-center p-1 w-full h-full">
                                  <svg className="w-full h-full text-blue-955" viewBox="0 0 100 100" fill="currentColor">
                                    <rect width="100" height="100" fill="white" />
                                    <rect x="8" y="8" width="26" height="26" fill="black" />
                                    <rect x="13" y="13" width="16" height="16" fill="white" />
                                    <rect x="16" y="16" width="10" height="10" fill="black" />
                                    <rect x="66" y="8" width="26" height="26" fill="black" />
                                    <rect x="71" y="13" width="16" height="16" fill="white" />
                                    <rect x="74" y="16" width="10" height="10" fill="black" />
                                    <rect x="8" y="66" width="26" height="26" fill="black" />
                                    <rect x="13" y="71" width="16" height="16" fill="white" />
                                    <rect x="16" y="74" width="10" height="10" fill="black" />
                                    <rect x="44" y="44" width="12" height="12" fill="black" />
                                    <rect x="66" y="66" width="12" height="12" fill="black" />
                                    <rect x="78" y="78" width="14" height="14" fill="black" />
                                    <rect x="56" y="78" width="12" height="12" fill="black" />
                                    <rect x="78" y="56" width="12" height="12" fill="black" />
                                  </svg>
                                </div>
                              )}
                              {/* Hover scan overlay */}
                              <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <span className="text-xs font-extrabold text-white flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-brand-lime/40 shadow-lg">
                                  <ExternalLink className="w-4 h-4 text-brand-lime" /> Tap to Zoom
                                </span>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                <ExternalLink className="w-3 h-3 text-brand-lime" /> Tap to Enlarge
                              </span>
                              {globalGcashQr && (
                                <button
                                  type="button"
                                  onClick={handleDownloadQrCode}
                                  title="Download GCash QR Code Image"
                                  className="px-2.5 py-1 rounded-xl bg-blue-955/80 hover:bg-blue-900 border border-blue-800/60 text-blue-300 hover:text-white transition-all text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-md"
                                >
                                  <Download className="w-3 h-3 text-brand-lime" />
                                  <span>Save QR</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="text-left space-y-3.5">
                            <div className="space-y-1">
                              <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest block">Instructions</span>
                              <p className="text-xs text-slate-300 leading-relaxed">
                                1. Scan the QR code or copy the payment details above.<br />
                                2. Open your GCash app, select **Send Money** &gt; **Express Send** (or scan QR).<br />
                                3. Send exactly <span className="text-brand-lime font-bold">₱{finalTotal}</span> to the merchant.
                              </p>
                            </div>
                            <div className="inline-flex items-center gap-2 bg-blue-955/50 border border-blue-900/40 rounded-xl px-3 py-1.5 text-xs text-blue-300">
                              <Lock className="w-3.5 h-3.5 text-brand-lime" /> Official Merchant Account Secured
                            </div>
                          </div>
                        </div>

                      </div>
                    </div>
                  )}

                  <div className="pt-6 border-t border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleBackToStep1}
                      className="w-full sm:w-auto px-5 py-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer hover:bg-slate-850 whitespace-nowrap"
                    >
                      <ArrowLeft className="w-4 h-4 text-brand-lime" />
                      <span>Back to Info</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNextFromStep2}
                      className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-brand-lime text-dark-bg font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/10 hover:scale-[1.02] whitespace-nowrap"
                    >
                      <span>Continue to Verification</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Reference Code & Verification Upload */}
              {checkoutStep === 3 && (
                <div className="space-y-6 animate-fade-in">
                  <div className="space-y-4 pt-2">
                    <h3 className="text-sm md:text-base font-bold text-white flex items-center gap-3">
                      <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-sm text-brand-lime font-black shadow-[0_0_15px_rgba(181,245,41,0.15)] flex-shrink-0">3</span>
                      Verification & Upload
                    </h3>

                    <div className="space-y-4">
                      {/* Reference Number input */}
                      <div className="space-y-1.5 text-left">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                          13-Digit GCash Reference Number
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={15}
                          placeholder="e.g. 9043 231 523444"
                          value={gcashReferenceNumber}
                          onChange={(e) => setGcashReferenceNumber(formatGcashReference(e.target.value))}
                          className="w-full bg-slate-900 border border-slate-800 text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20 transition-all font-mono tracking-wider font-bold"
                        />
                        <span className="text-[10px] text-slate-500 block leading-none">
                          Type the exactly 13 digits code from the GCash transaction receipt.
                        </span>
                      </div>

                      {/* Receipt File Upload */}
                      <div className="space-y-3 text-left">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                          Upload Screenshot Proof of Payment
                        </label>

                        {receiptImageBase64 ? (
                          /* Redesigned Premium File Preview Card */
                          <div className="relative group overflow-hidden bg-slate-950/60 border border-slate-800 rounded-2xl p-4 shadow-xl transition-all duration-300">
                            <div className="flex flex-col sm:flex-row gap-4 items-center">
                              {/* Large Preview Frame */}
                              <div 
                                className="relative w-24 h-24 rounded-xl overflow-hidden bg-slate-900 border border-slate-850 flex-shrink-0 group-hover:border-slate-700 transition-colors cursor-zoom-in flex items-center justify-center" 
                                onClick={() => setReceiptLightboxImage(receiptImageBase64)}
                              >
                                <img src={receiptImageBase64} alt="Receipt Upload" className="w-full h-full object-cover" />
                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <span className="text-[10px] text-white font-bold uppercase tracking-wider">Zoom</span>
                                </div>
                              </div>

                              {/* File Details and Remove Button */}
                              <div className="flex-1 w-full text-center sm:text-left space-y-3">
                                <div className="space-y-1">
                                  <div className="flex items-center justify-center sm:justify-start gap-1.5 text-brand-lime">
                                    <CheckCircle className="w-4 h-4" />
                                    <span className="text-xs font-bold uppercase tracking-wide">Screenshot Uploaded</span>
                                  </div>
                                  <h5 className="text-xs font-bold text-white truncate max-w-[200px] sm:max-w-[280px] mx-auto sm:mx-0 font-sans" title={receiptImageName}>
                                    {receiptImageName || 'receipt_screenshot.png'}
                                  </h5>
                                  <p className="text-[10px] text-slate-500 font-mono">Secured & Encoded (Base64)</p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setReceiptImageBase64('');
                                    setReceiptImageName('');
                                  }}
                                  className="w-full sm:w-auto px-4 py-2 bg-red-955/40 hover:bg-red-900/50 border border-red-500/20 hover:border-red-500/40 text-red-400 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
                                >
                                  <X className="w-3.5 h-3.5" /> Remove Screenshot
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Redesigned Premium File Selection Dropzone */
                          <div className="relative group rounded-2xl border border-dashed border-slate-800 hover:border-blue-500/40 bg-slate-900/10 hover:bg-blue-955/[0.02] p-8 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center min-h-[140px]">
                            <input
                              type="file"
                              required
                              accept="image/*"
                              onChange={handleReceiptUpload}
                              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                            />
                            <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 group-hover:text-brand-lime group-hover:border-brand-lime/30 transition-all duration-300 shadow-sm mb-3">
                              <UploadCloud className="w-6 h-6 animate-pulse" />
                            </div>
                            <span className="text-xs text-slate-200 font-bold block group-hover:text-white transition-colors">
                              Drag & drop receipt here or click to browse
                            </span>
                            <span className="text-[10px] text-slate-555 block mt-1.5">Supports JPG, PNG (Max 5MB)</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleBackToStep2}
                      className="w-full sm:w-auto px-5 py-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer hover:bg-slate-850 whitespace-nowrap"
                    >
                      <ArrowLeft className="w-4 h-4 text-brand-lime" />
                      <span>Back to Payment</span>
                    </button>

                    <button
                      type="submit"
                      form="checkout-form"
                      disabled={isProcessing}
                      className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-brand-lime text-dark-bg font-black text-xs tracking-wider flex items-center justify-center gap-1.5 hover:scale-[1.01] hover:bg-[#a6e224] transition-all shadow-xl shadow-brand-lime/10 cursor-pointer uppercase border-none outline-none whitespace-nowrap"
                    >
                      {isProcessing ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-slate-650 border-t-dark-bg rounded-full animate-spin"></span>
                          <span>Saving Reservation...</span>
                        </>
                      ) : isFullyCoveredByVoucher ? (
                        <>
                          <Sparkles className="w-4 h-4" /> <span>Confirm Free Rebooking (₱0)</span>
                        </>
                      ) : (
                        <span>Confirm GCash & Book (₱{finalTotal})</span>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Simulated Payment Security Badge */}
            <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-center gap-2 text-slate-500 text-xs font-sans font-bold tracking-wider select-none">
              <Lock className="w-3.5 h-3.5 text-brand-lime/70" /> 256-BIT CRYPTOGRAPHY SECURED CHECKOUT
            </div>
          </div>
        </div>

        {/* Right Column - Booking Summary Card (Lg spans 5) */}
        <div className={`${mobileStage === 'summary' ? 'block' : 'hidden lg:block'} lg:col-span-5 lg:sticky lg:top-[96px] order-1 lg:order-2 space-y-6 w-full animate-fade-in`}>
          <div className="glass-panel rounded-3xl p-6 border border-slate-800 shadow-2xl space-y-5 w-full">
            <div className="pb-3.5 border-b border-slate-800/40 -mx-6 px-6">
              <h3 className="text-base font-semibold text-white">Booking Summary</h3>
              <p className="text-xs text-slate-400 mt-1">Verify details before proceeding to payment.</p>
            </div>

            {/* Venue Card header */}
            <div className="text-left space-y-1">
              <span className="text-[8px] font-extrabold bg-brand-lime/10 border border-brand-lime/25 text-brand-lime px-2 py-0.5 rounded-full uppercase tracking-wider font-sans">
                {checkoutDetails.courtType}
              </span>
              <h4 className="text-base font-extrabold text-white mt-1 leading-snug">{checkoutDetails.courtName}</h4>
            </div>

            {/* Divider */}
            <div className="border-t border-slate-800/40 -mx-6"></div>

            {/* Combined Date & Time Row */}
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-brand-lime mt-0.5 flex-shrink-0" />
              <div className="text-left w-full">
                <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wide block">Date & Time</span>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span className="text-xs font-semibold text-slate-200">{formatDate(checkoutDetails.date)}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {checkoutDetails.slots.map((slot, idx) => (
                      <span 
                        key={idx} 
                        className="text-xs font-bold bg-slate-900 text-brand-lime border border-slate-850 px-2 py-0.5 rounded-md font-mono"
                      >
                        {slot.split(' - ')[0]}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Add-ons list if present */}
            {checkoutDetails.rentals.length > 0 && (
              <>
                <div className="border-t border-slate-800/40 -mx-6"></div>
                <div className="space-y-2">
                  <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wide block">Equipment Add-ons</span>
                  <div className="space-y-1.5">
                    {checkoutDetails.rentals.map((r, idx) => (
                      <div key={idx} className="flex justify-between items-center text-xs text-slate-350">
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-lime"></span>
                          {r.name} <span className="text-slate-500 font-bold font-sans">x{r.quantity}</span>
                        </span>
                        <span className="font-semibold text-slate-200">₱{r.price * r.quantity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* VOUCHER / PROMO CODE PANEL */}
            <div className="border-t border-slate-800/40 -mx-6 px-6 pt-4 space-y-3 text-left">
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-brand-lime" /> Credit Voucher or Promo Code
              </label>

              {appliedVoucher ? (
                <div className="p-3.5 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="font-mono font-extrabold text-brand-lime text-xs block">{appliedVoucher.code}</span>
                    <span className="text-[10px] text-slate-300 font-bold block">
                      {appliedVoucher.discountType === 'percentage' ? `${appliedVoucher.discountValue}% Credit Discount Applied` : `₱${appliedVoucher.discountValue} Discount Applied`}
                    </span>
                    {appliedVoucher.expiryDate && (
                      <span className="text-[9.5px] text-slate-400 font-mono block">
                        Valid until: {appliedVoucher.expiryDate}
                      </span>
                    )}
                    {appliedVoucher.minSpend && (
                      <span className="text-[9.5px] text-amber-300 font-bold block">
                        Min. booking: ₱{appliedVoucher.minSpend.toLocaleString()}
                      </span>
                    )}
                    {appliedVoucher.minSlots && (
                      <span className="text-[9.5px] text-sky-300 font-bold block">
                        Min. duration: {appliedVoucher.minSlots} hour(s)
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAppliedVoucher(null)}
                    className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white text-[10px] font-bold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={voucherCodeInput}
                    onChange={(e) => {
                      setVoucherCodeInput(e.target.value.toUpperCase());
                      setVoucherError(null);
                    }}
                    placeholder="Enter Code (e.g. CREDIT-50-XXXX)"
                    className="flex-1 bg-slate-900 border border-slate-800 text-brand-lime font-mono font-bold text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-brand-lime uppercase"
                  />
                  <button
                    type="button"
                    disabled={isValidatingVoucher}
                    onClick={() => handleApplyVoucher()}
                    className="px-4 py-2.5 rounded-xl bg-brand-lime/20 border border-brand-lime/40 text-brand-lime font-extrabold text-xs hover:bg-brand-lime hover:text-dark-bg transition-all cursor-pointer flex-shrink-0 flex items-center gap-1.5"
                  >
                    {isValidatingVoucher ? (
                      <span className="w-3.5 h-3.5 border-2 border-brand-lime border-t-transparent rounded-full animate-spin"></span>
                    ) : (
                      'Apply'
                    )}
                  </button>
                </div>
              )}

              {voucherError && (
                <p className="text-[11px] text-red-400 font-bold leading-tight">{voucherError}</p>
              )}
            </div>

            {/* Pricing Cost breakdown */}
            <div className="border-t border-slate-800/40 -mx-6 px-6 pt-4 space-y-2.5">
              {isOpenPlay ? (
                <>
                  {/* Itemized Open Play Breakdown */}
                  <div className="space-y-2 pb-2 border-b border-slate-850">
                    <span className="text-[10px] font-extrabold text-brand-lime uppercase tracking-wider block text-left">
                      Itemized Registration Breakdown
                    </span>

                    {/* Primary Player Line */}
                    <div className="flex justify-between text-xs text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-lime"></span>
                        Primary Player ({name || 'You'})
                      </span>
                      <span className="font-bold text-slate-200">
                        {isAddGuestOnly ? (
                          <span className="text-purple-300 font-sans font-bold">₱0 (Already Registered)</span>
                        ) : (
                          baseCostPerSpot > 0 ? `₱${baseCostPerSpot.toLocaleString()}` : 'FREE'
                        )}
                      </span>
                    </div>

                    {/* Guest Line (+1, +2, +3...) */}
                    {((isAddGuestOnly && playerCount >= 1) || (!isAddGuestOnly && playerCount > 1)) && (
                      <div className="flex justify-between text-xs text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
                          Guest Spot(s) (+{isAddGuestOnly ? playerCount : playerCount - 1} {isAddGuestOnly ? (playerCount === 1 ? 'Guest' : 'Guests') : (playerCount - 1 === 1 ? 'Guest' : 'Guests')})
                        </span>
                        <span className="font-bold text-slate-200">
                          ₱{((isAddGuestOnly ? playerCount : playerCount - 1) * baseCostPerSpot).toLocaleString()}
                        </span>
                      </div>
                    )}

                    {/* Session Subtotal */}
                    <div className="flex justify-between text-xs font-bold text-slate-300 pt-1 text-left">
                      <span className="text-slate-400 text-[11px]">
                        {isAddGuestOnly
                          ? `Guest Subtotal (${playerCount} ${playerCount === 1 ? 'Guest' : 'Guests'} @ ₱${baseCostPerSpot} / guest)`
                          : `Subtotal (${playerCount} ${playerCount === 1 ? 'Player' : 'Players'} total @ ${baseCostPerSpot > 0 ? `₱${baseCostPerSpot.toLocaleString()}` : 'Free'} / player)`}
                      </span>
                      <span className="text-brand-lime">
                        ₱{(playerCount * baseCostPerSpot).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Court booking total</span>
                  <span className="font-bold text-slate-200">
                    ₱{checkoutDetails.totalCost - checkoutDetails.rentals.reduce((sum, r) => sum + (r.price * r.quantity), 0)}
                  </span>
                </div>
              )}
              
              {checkoutDetails.rentals.length > 0 && (
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Equipment add-ons total</span>
                  <span className="font-bold text-slate-200">
                    ₱{checkoutDetails.rentals.reduce((sum, r) => sum + (r.price * r.quantity), 0)}
                  </span>
                </div>
              )}

              {discountAmount > 0 && (
                <div className="flex justify-between text-xs text-brand-lime font-bold">
                  <span>Voucher discount ({appliedVoucher?.code})</span>
                  <span>-₱{discountAmount}</span>
                </div>
              )}

              <div className="flex justify-between text-xs text-slate-400">
                <span>Online booking service fee</span>
                <span className={`font-bold ${serviceFeeEnabled ? 'text-slate-200' : 'text-brand-lime font-mono'}`}>
                  {serviceFeeEnabled ? `₱${serviceFee}` : 'FREE (₱0)'}
                </span>
              </div>

              <div className="border-t border-slate-800/40 -mx-6 px-6 pt-3 flex justify-between items-baseline font-bold">
                <span className="text-slate-300 text-xs font-bold uppercase tracking-wider">Total payment due</span>
                <span className="text-brand-lime font-sans text-xl">₱{finalTotal}</span>
              </div>

              {/* Mobile Single-Column CTA: Confirm & Proceed to Reservation Process */}
              <div className="pt-4 border-t border-slate-800/40 lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setMobileStage('process');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full py-4 rounded-2xl bg-brand-lime text-dark-bg font-black text-xs tracking-wider flex items-center justify-center gap-2 hover:bg-[#a6e224] transition-all shadow-xl shadow-brand-lime/20 cursor-pointer uppercase active:scale-[0.98]"
                >
                  <span>Confirm GCash & Booking</span>
                  <ArrowRight className="w-4 h-4 text-dark-bg" />
                </button>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* GCASH ACCOUNT SELECTION MODAL */}
      {isGcashAccountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/85 backdrop-blur-sm transition-all animate-fade-in">
          <div className="w-full max-w-2xl bg-dark-bg border border-slate-800 rounded-3xl p-6 md:p-8 overflow-hidden shadow-2xl relative animate-scale-up text-left my-8">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            {/* Header */}
            <div className="flex justify-between items-center pb-4 border-b border-slate-850 mb-6">
              <div>
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-brand-lime" /> Choose a GCash Account
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Select one of the available GCash accounts below to display its details and QR code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsGcashAccountModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content (Card List) */}
            <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2 mb-6">
              {availableAccounts.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-slate-855 rounded-2xl bg-slate-950/20">
                  <div className="w-12 h-12 rounded-full bg-slate-950 border border-slate-855 flex items-center justify-center text-slate-500 text-lg mx-auto mb-4 select-none">📲</div>
                  <h4 className="text-xs font-black text-white">No GCash accounts are available.</h4>
                  <p className="text-xs text-slate-550 mt-1.5">Please contact admin support.</p>
                </div>
              ) : (
                availableAccounts.map((acc) => {
                  const isSelected = tempSelectedAccountId === acc.id;
                  return (
                    <div
                      key={acc.id}
                      onClick={() => setTempSelectedAccountId(acc.id)}
                      className={`glass-panel border rounded-2xl p-5 relative overflow-hidden transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 group ${
                        isSelected
                          ? 'border-brand-lime bg-brand-lime/[0.03] shadow-[0_0_15px_rgba(181,245,41,0.06)]'
                          : 'border-slate-800 hover:border-slate-700 bg-slate-950/20'
                      }`}
                    >
                      {/* Checkmark badge inside chosen card */}
                      {isSelected && (
                        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-brand-lime flex items-center justify-center shadow-md">
                          <Check className="w-3.5 h-3.5 text-dark-bg stroke-[3]" />
                        </div>
                      )}

                      {/* Left */}
                      <div className="flex items-center gap-3.5">
                        <div className={`w-11 h-11 rounded-full flex items-center justify-center font-extrabold text-sm transition-colors ${
                          isSelected ? 'bg-brand-lime/10 text-brand-lime' : 'bg-slate-900/50 text-slate-400 group-hover:bg-slate-900'
                        }`}>
                          📲
                        </div>
                        <div>
                          {acc.paymentName && (
                            <span className="text-[10px] font-extrabold text-brand-lime uppercase tracking-wider block mb-0.5">
                              {acc.paymentName}
                            </span>
                          )}
                          <h4 className="text-sm font-black text-white">{acc.gcashName || 'Unnamed Account'}</h4>
                          <p className="text-xs font-mono text-slate-400 mt-0.5 font-bold">{acc.gcashNumber || 'No Number'}</p>
                        </div>
                      </div>

                      {/* Right */}
                      <div className="flex flex-col items-center justify-center bg-slate-950/40 p-2.5 rounded-xl border border-slate-900/60 max-w-[120px] self-center sm:self-auto shrink-0 w-full sm:w-auto">
                        <div className="w-16 h-16 bg-white p-1 rounded-lg flex items-center justify-center overflow-hidden mb-1 shadow-inner select-none">
                          {acc.gcashQrCode ? (
                            <img src={acc.gcashQrCode} alt="QR Code" className="w-full h-full object-contain" />
                          ) : (
                            <div className="text-[6px] text-slate-450 font-mono text-center">QR Code</div>
                          )}
                        </div>
                        <span className="text-[8px] font-black uppercase tracking-widest text-slate-500">Scan QR</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="flex gap-3 pt-5 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsGcashAccountModalOpen(false)}
                className="flex-1 py-3 rounded-xl text-xs font-bold text-slate-400 border border-slate-800 hover:bg-slate-900 hover:text-white transition-all cursor-pointer text-center font-sans"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetAcc = availableAccounts.find(a => a.id === tempSelectedAccountId);
                  if (targetAcc) {
                    setGlobalGcashQr(targetAcc.gcashQrCode || '');
                    setGlobalGcashName(targetAcc.gcashName || '');
                    setGlobalGcashNumber(targetAcc.gcashNumber || '');
                    setSelectedAccountId(targetAcc.id);
                  }
                  setIsGcashAccountModalOpen(false);
                }}
                disabled={availableAccounts.length === 0}
                className="flex-1 py-3 rounded-xl text-xs font-bold text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer text-center disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-brand-lime/10 font-sans"
              >
                Confirm Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIGHTBOX FOR QR ENLARGEMENT */}
      {receiptLightboxImage && (
        <div 
          onClick={() => setReceiptLightboxImage(null)}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md overflow-y-auto animate-fade-in cursor-zoom-out select-none"
        >
          {/* Prominent Fixed Top-Right Close Button (Always visible on any device) */}
          <button
            type="button"
            onClick={() => setReceiptLightboxImage(null)}
            className="fixed top-4 right-4 z-[110] flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900/95 hover:bg-slate-800 text-white font-extrabold text-xs border border-slate-700 shadow-2xl backdrop-blur-md cursor-pointer transition-all active:scale-95"
            title="Close Preview (Esc)"
            aria-label="Close Preview"
          >
            <X className="w-4 h-4 text-brand-lime" />
            <span>Close</span>
          </button>

          {/* Modal Container */}
          <div 
            className="relative max-w-lg w-full flex flex-col items-center justify-center animate-scale-up cursor-default my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header bar above image */}
            <div className="flex items-center justify-between w-full mb-3 px-1">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-brand-lime" />
                {receiptLightboxImage === receiptImageBase64 ? 'Receipt Screenshot Preview' : 'GCash QR Code'}
              </span>
              <button
                type="button"
                onClick={() => setReceiptLightboxImage(null)}
                className="p-1.5 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Enlarged Image */}
            <div className="relative w-full flex items-center justify-center bg-white rounded-3xl p-4 sm:p-6 border border-slate-800 shadow-2xl overflow-hidden">
              <img 
                src={receiptLightboxImage} 
                alt="Enlarged Preview" 
                className="max-w-full max-h-[65dvh] sm:max-h-[70vh] object-contain rounded-xl select-none" 
              />
            </div>

            {/* Bottom Actions & Tap Hint */}
            <div className="mt-4 flex flex-col items-center gap-2 w-full">
              <button
                type="button"
                onClick={() => setReceiptLightboxImage(null)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 shadow-lg cursor-pointer transition-all flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98]"
              >
                <X className="w-4 h-4 text-brand-lime" />
                <span>Close Preview</span>
              </button>
              <span className="text-[11px] text-slate-400 text-center font-medium">
                Tap anywhere outside the card or press <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300">Esc</kbd> to close
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ERROR MODAL ALERT */}
      {isErrorModalOpen && error && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/85 backdrop-blur-sm transition-all animate-fade-in">
          <div className="w-full max-w-md bg-dark-bg border border-red-500/30 rounded-3xl p-6 md:p-8 overflow-hidden shadow-[0_0_50px_rgba(239,68,68,0.15)] relative animate-scale-up text-center">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            {/* Warning Icon with pulse glow */}
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-red-500/10 border border-red-500/25 text-red-500 mb-4 animate-bounce">
              <Shield className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-bold text-white tracking-tight">
              Verification Required
            </h3>
            
            <p className="text-slate-400 text-xs mt-3 leading-relaxed">
              {error}
            </p>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => setIsErrorModalOpen(false)}
                className="w-full py-3 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-500 transition-all cursor-pointer text-center font-sans shadow-lg shadow-red-600/15"
              >
                Go Back & Fix
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
