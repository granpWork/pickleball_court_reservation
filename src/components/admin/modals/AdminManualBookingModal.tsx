import React, { useState, useMemo, useEffect } from 'react';
import { X, Calendar, Clock, User, Phone, Mail, DollarSign, Check, AlertCircle, CreditCard, FileText, ChevronDown, Building2, Wrench, Trophy, Crown, Tag, ArrowLeft, ArrowRight, Search, UserCheck } from 'lucide-react';
import {
  type Court,
  type Booking,
  type BookingCategory,
  type Company,
  type UserAccount,
  type DailyOperatingHoursMap,
  BOOKING_CATEGORIES,
  DEFAULT_OPERATING_HOURS,
  SLOTS,
  getSlotPrice,
  parseTimeStringToHour,
} from '../adminTypes';
import { type OpenPlayEvent } from '../../OpenPlayDetails';
import { getOpenPlayTimeSlots } from '../../../utils/timeSlotUtils';

interface AdminManualBookingModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  courts: Court[];
  existingBookings: Booking[];
  openPlayEvents?: OpenPlayEvent[];
  myCompany?: Company | null;
  companies?: Company[];
  users?: UserAccount[];
  onSaveBooking: (booking: Partial<Booking>) => Promise<void> | void;
  isSubmitting?: boolean;
  isEmbedded?: boolean;
  initialCourtId?: string;
  initialDate?: string;
  initialSlots?: string[];
}

const EMPTY_OPEN_PLAY_EVENTS: OpenPlayEvent[] = [];
const EMPTY_COMPANIES: Company[] = [];
const EMPTY_USERS: UserAccount[] = [];

export const AdminManualBookingModal: React.FC<AdminManualBookingModalProps> = ({
  isOpen = false,
  onClose = () => {},
  courts,
  existingBookings,
  openPlayEvents = EMPTY_OPEN_PLAY_EVENTS,
  myCompany = null,
  companies = EMPTY_COMPANIES,
  users = EMPTY_USERS,
  onSaveBooking,
  isSubmitting = false,
  isEmbedded = false,
  initialCourtId,
  initialDate,
  initialSlots,
}) => {
  const getTodayLocalStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const todayStr = getTodayLocalStr();

  const [bookingCategory, setBookingCategory] = useState<BookingCategory>('regular');
  const [selectedCourtId, setSelectedCourtId] = useState<string>(courts[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedSlots, setSelectedSlots] = useState<string[]>([]);
  const [customerName, setCustomerName] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [selectedPlayerUid, setSelectedPlayerUid] = useState<string>('');
  const [playerSearchQuery, setPlayerSearchQuery] = useState<string>('');
  const [isPlayerDropdownOpen, setIsPlayerDropdownOpen] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<string>('cash');
  const [paymentStatus, setPaymentStatus] = useState<'approved' | 'pending'>('pending');
  const [customTotalCost, setCustomTotalCost] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  const isStep1Valid = Boolean(selectedCourtId && selectedDate);
  const isStep2Valid = isStep1Valid && selectedSlots.length > 0;

  const isFormValid = useMemo(() => {
    const hasCourtAndDate = Boolean(selectedCourtId && selectedDate);
    const hasSelectedSlots = selectedSlots.length > 0;
    const hasCustomerDetails = Boolean(customerName.trim());
    const isCostValid = customTotalCost === '' || (!isNaN(parseFloat(customTotalCost)) && parseFloat(customTotalCost) >= 0);

    return hasCourtAndDate && hasSelectedSlots && hasCustomerDetails && isCostValid;
  }, [selectedCourtId, selectedDate, selectedSlots, customerName, customTotalCost]);

  const missingRequirementsText = useMemo(() => {
    if (!selectedCourtId || !selectedDate) return 'Select court & reservation date (Step 1)';
    if (selectedSlots.length === 0) return 'Select at least 1 time slot (Step 2)';
    if (!customerName.trim()) return 'Enter Customer Full Name (Step 3)';
    if (customTotalCost !== '' && (isNaN(parseFloat(customTotalCost)) || parseFloat(customTotalCost) < 0)) {
      return 'Enter a valid total cost amount (Step 3)';
    }
    return '';
  }, [selectedCourtId, selectedDate, selectedSlots, customerName, customTotalCost]);

  const handleGoToStep = (targetStep: 1 | 2 | 3) => {
    if (targetStep === 2 && !isStep1Valid) {
      setErrorMsg('Please select a valid court and reservation date.');
      return;
    }
    if (targetStep === 3 && !isStep2Valid) {
      if (!isStep1Valid) {
        setErrorMsg('Please select a valid court and reservation date.');
      } else {
        setErrorMsg('Please select at least 1 time slot before proceeding.');
      }
      return;
    }
    setErrorMsg('');
    setCurrentStep(targetStep);
  };

  const PRESET_CATEGORY_NOTES = [
    'Blocked for facility maintenance, cleaning, & court surface repairs',
    'Court reserved for internal company matters & staff activities',
    'Official tournament / league court block',
  ];

  const handleSelectCategory = (cat: BookingCategory) => {
    setBookingCategory(cat);
    if (!customerName.trim()) {
      if (cat === 'maintenance') setCustomerName('Court Maintenance & Repairs');
      else if (cat === 'company_block') setCustomerName('Company Event / Private Block');
      else if (cat === 'tournament') setCustomerName('Tournament / League Match');
      else if (cat === 'vip') setCustomerName('VIP Guest');
    }
    if (cat === 'maintenance') {
      setCustomTotalCost('0');
      setPaymentMethod('complimentary');
      setPaymentStatus('approved');
      setInternalNotes(PRESET_CATEGORY_NOTES[0]);
    } else if (cat === 'company_block') {
      setCustomTotalCost('0');
      setPaymentMethod('complimentary');
      setPaymentStatus('approved');
      setInternalNotes(PRESET_CATEGORY_NOTES[1]);
    } else if (cat === 'tournament') {
      setPaymentMethod('cash');
      setPaymentStatus('approved');
      setInternalNotes(PRESET_CATEGORY_NOTES[2]);
    } else if (cat === 'vip') {
      setPaymentMethod('complimentary');
      setPaymentStatus('approved');
      if (PRESET_CATEGORY_NOTES.includes(internalNotes.trim())) {
        setInternalNotes('');
      }
    } else {
      if (PRESET_CATEGORY_NOTES.includes(internalNotes.trim())) {
        setInternalNotes('');
      }
    }
  };

  React.useEffect(() => {
    if ((isOpen || isEmbedded) && courts.length > 0) {
      if (initialCourtId && courts.some((c) => c.id === initialCourtId)) {
        setSelectedCourtId(initialCourtId);
      } else if (!selectedCourtId || !courts.some((c) => c.id === selectedCourtId)) {
        setSelectedCourtId(courts[0].id);
      }
      if (initialDate) {
        setSelectedDate(initialDate);
      }
      if (initialSlots && initialSlots.length > 0) {
        setSelectedSlots(initialSlots);
        setCurrentStep(2);
      }
    }
  }, [isOpen, isEmbedded, courts, initialCourtId, initialDate, initialSlots]);

  const selectedCourt = useMemo(() => {
    return courts.find((c) => c.id === selectedCourtId) || courts[0];
  }, [courts, selectedCourtId]);

  // Determine occupied slots for selected court and date (Regular Bookings + Open Play Sessions)
  const { approvedSlots, pendingSlots } = useMemo(() => {
    const courtIdToUse = selectedCourtId || courts[0]?.id;
    if (!courtIdToUse || !selectedDate) {
      return { approvedSlots: new Set<string>(), pendingSlots: new Set<string>() };
    }

    const approved = new Set<string>();
    const pending = new Set<string>();

    // 1. Regular Court Bookings
    existingBookings.forEach((b) => {
      if (b.status === 'cancelled') return;
      if (b.courtId === courtIdToUse && b.date === selectedDate) {
        if (Array.isArray(b.slots)) {
          const bStatusStr = String(b.status || '');
          const bPaymentStatusStr = String((b as any).paymentStatus || '');
          const isPending =
            bStatusStr === 'pending' ||
            bPaymentStatusStr === 'pending_verification' ||
            bPaymentStatusStr === 'pending';
          const isApproved =
            !isPending &&
            (bStatusStr === 'approved' ||
              bStatusStr === 'confirmed' ||
              bStatusStr === 'completed' ||
              bStatusStr === 'active' ||
              bPaymentStatusStr === 'paid' ||
              bPaymentStatusStr === 'approved');

          if (isApproved) {
            b.slots.forEach((s) => approved.add(s));
          } else {
            b.slots.forEach((s) => pending.add(s));
          }
        }
      }
    });

    // 2. Scheduled Open Play Events
    if (openPlayEvents && openPlayEvents.length > 0) {
      openPlayEvents.forEach((ev) => {
        if (ev.status === 'cancelled') return;
        const evDate = ev.eventDate || (ev as any).date;
        if (evDate === selectedDate) {
          const isCourtMatch =
            !ev.courtIds ||
            ev.courtIds.length === 0 ||
            ev.courtIds.includes(courtIdToUse) ||
            (ev as any).courtId === courtIdToUse;
          if (isCourtMatch) {
            const blockedSlots = getOpenPlayTimeSlots(ev.startTime, ev.endTime);
            blockedSlots.forEach((st) => approved.add(st));
          }
        }
      });
    }

    // Approved slots take precedence over pending
    pending.forEach((st) => {
      if (approved.has(st)) {
        pending.delete(st);
      }
    });

    return { approvedSlots: approved, pendingSlots: pending };
  }, [existingBookings, openPlayEvents, selectedCourtId, courts, selectedDate]);

  const occupiedSlots = useMemo(() => {
    return new Set<string>([...approvedSlots, ...pendingSlots]);
  }, [approvedSlots, pendingSlots]);

  // Calculate default price for selected slots
  const calculatedTotal = useMemo(() => {
    if (!selectedCourt || selectedSlots.length === 0) return 0;
    const dayRate = selectedCourt.dayPrice || 120;
    const nightRate = selectedCourt.nightPrice || 200;

    let total = 0;
    selectedSlots.forEach((slotStr) => {
      const matchedSlot = SLOTS.find((s) => s.time === slotStr);
      const startHour = matchedSlot ? matchedSlot.startHour : 12;
      total += getSlotPrice(startHour, dayRate, nightRate);
    });
    return total;
  }, [selectedCourt, selectedSlots]);

  const currentCategoryMeta = useMemo(() => {
    return BOOKING_CATEGORIES.find((c) => c.id === bookingCategory) || BOOKING_CATEGORIES[0];
  }, [bookingCategory]);

  // Operating Hours Resolution for selected court & date
  const operatingSchedule = useMemo(() => {
    if (!selectedDate) {
      return { isDayOff: false, openHour: 5, closeHour: 23, openTime: '05:00 AM', closeTime: '11:00 PM', dayKey: 'monday' };
    }
    const dateObj = new Date(selectedDate + 'T00:00:00');
    const dayKeys: (keyof DailyOperatingHoursMap)[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayKey = dayKeys[dateObj.getDay()] || 'monday';
    const courtObj = courts.find((c) => c.id === selectedCourtId) || courts[0];
    const targetCompany = companies.find((c) => c.id === courtObj?.companyId) || myCompany;
    const daySched = targetCompany?.operatingHours?.[dayKey] || (courtObj as any)?.operatingHours?.[dayKey] || DEFAULT_OPERATING_HOURS[dayKey];
    const isDayOff = Boolean(daySched?.isDayOff || daySched?.isOpen === false);
    const openHour = parseTimeStringToHour(daySched?.openTime || '07:00 AM');
    const closeHour = parseTimeStringToHour(daySched?.closeTime || '11:00 PM');
    return {
      isDayOff,
      openHour,
      closeHour,
      openTime: daySched?.openTime || '07:00 AM',
      closeTime: daySched?.closeTime || '11:00 PM',
      dayKey,
    };
  }, [selectedDate, selectedCourtId, courts, companies, myCompany]);

  const isSlotInPast = (startHour: number): boolean => {
    const todayLocalStr = getTodayLocalStr();
    if (selectedDate < todayLocalStr) return true;
    if (selectedDate > todayLocalStr) return false;
    const currentHour = new Date().getHours();
    return startHour <= currentHour;
  };

  useEffect(() => {
    setSelectedSlots((prev) => {
      const next = prev.filter((slotTime) => {
        const slotObj = SLOTS.find((s) => s.time === slotTime);
        if (!slotObj) return false;
        if (operatingSchedule.isDayOff) return false;
        if (slotObj.startHour < operatingSchedule.openHour || slotObj.startHour >= operatingSchedule.closeHour) return false;
        if (occupiedSlots.has(slotTime)) return false;
        if (isSlotInPast(slotObj.startHour)) return false;
        return true;
      });
      return next.length === prev.length ? prev : next;
    });
  }, [selectedDate, occupiedSlots, operatingSchedule]);

  const handleToggleSlot = (slotTime: string) => {
    const slotObj = SLOTS.find((s) => s.time === slotTime);
    if (
      operatingSchedule.isDayOff ||
      occupiedSlots.has(slotTime) ||
      (slotObj && (slotObj.startHour < operatingSchedule.openHour || slotObj.startHour >= operatingSchedule.closeHour || isSlotInPast(slotObj.startHour)))
    ) return;
    setSelectedSlots((prev) =>
      prev.includes(slotTime)
        ? prev.filter((s) => s !== slotTime)
        : [...prev, slotTime]
    );
  };

  const handleSelectAllAvailableSlots = () => {
    if (operatingSchedule.isDayOff) {
      setSelectedSlots([]);
      return;
    }
    const available = SLOTS.filter((s) =>
      s.startHour >= operatingSchedule.openHour &&
      s.startHour < operatingSchedule.closeHour &&
      !occupiedSlots.has(s.time) &&
      !isSlotInPast(s.startHour)
    ).map((s) => s.time);
    setSelectedSlots(available);
  };

  const handleClearSlots = () => {
    setSelectedSlots([]);
  };

  const filteredPlayerUsers = useMemo(() => {
    const safeUsers = Array.isArray(users) ? users : [];
    const q = playerSearchQuery.trim().toLowerCase();
    if (!q) return safeUsers.slice(0, 12);
    return safeUsers
      .filter((u) => {
        const uName = (u.name || '').toLowerCase();
        const uEmail = (u.email || '').toLowerCase();
        const uPhone = (u.phone || '').toLowerCase();
        const uDupr = (u.duprId || '').toLowerCase();
        return uName.includes(q) || uEmail.includes(q) || uPhone.includes(q) || uDupr.includes(q);
      })
      .slice(0, 12);
  }, [users, playerSearchQuery]);

  const handleSelectExistingPlayer = (u: UserAccount) => {
    setSelectedPlayerUid(u.uid || (u as any).id || '');
    setCustomerName(u.name || '');
    setCustomerEmail(u.email || '');
    setCustomerPhone(u.phone || '');
    setPlayerSearchQuery(u.name ? `${u.name} (${u.email})` : u.email || '');
    setIsPlayerDropdownOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const targetCourt = selectedCourt || (courts.length > 0 ? courts[0] : null);

    if (!targetCourt) {
      setErrorMsg('Please select a valid court.');
      setCurrentStep(1);
      return;
    }

    if (!selectedDate) {
      setErrorMsg('Please select a date.');
      setCurrentStep(1);
      return;
    }

    if (selectedSlots.length === 0) {
      setErrorMsg('Please select at least one time slot.');
      setCurrentStep(2);
      return;
    }

    if (!customerName.trim()) {
      setErrorMsg('Please enter customer full name in Step 3.');
      setCurrentStep(3);
      return;
    }

    const defaultNameFallback =
      bookingCategory === 'maintenance' ? 'Court Maintenance & Repairs'
      : bookingCategory === 'company_block' ? 'Company Event / Private Block'
      : bookingCategory === 'tournament' ? 'Tournament / League Match'
      : bookingCategory === 'vip' ? 'VIP Guest'
      : 'Walk-in Guest';

    const defaultEmailFallback =
      bookingCategory === 'maintenance' ? 'maintenance@internal'
      : bookingCategory === 'company_block' ? 'events@company.internal'
      : bookingCategory === 'tournament' ? 'league@pickleball.org'
      : bookingCategory === 'vip' ? 'vip@bookpicklecourt.com'
      : 'walkin@bookpicklecourt.com';

    const finalName = customerName.trim() || defaultNameFallback;

    const matchedUserByEmailOrName = (Array.isArray(users) ? users : []).find(
      (u) =>
        (selectedPlayerUid && (u.uid === selectedPlayerUid || (u as any).id === selectedPlayerUid)) ||
        (customerEmail.trim() && u.email?.toLowerCase() === customerEmail.trim().toLowerCase()) ||
        (!customerEmail.trim() && customerName.trim() && u.name?.trim().toLowerCase() === customerName.trim().toLowerCase())
    );
    const resolvedPlayerUid = selectedPlayerUid || matchedUserByEmailOrName?.uid || (matchedUserByEmailOrName as any)?.id || '';
    const finalEmail = customerEmail.trim() || matchedUserByEmailOrName?.email || defaultEmailFallback;
    const resolvedPhone = customerPhone.trim() || matchedUserByEmailOrName?.phone || undefined;

    const finalCost = customTotalCost !== '' ? parseFloat(customTotalCost) : calculatedTotal;
    if (isNaN(finalCost) || finalCost < 0) {
      setErrorMsg('Please enter a valid total cost amount.');
      setCurrentStep(3);
      return;
    }

    const generatedRefCode = `WALKIN-${Math.floor(100000 + Math.random() * 900000)}`;
    // Only use internalNotes as bookingReference if it looks like a clean alphanumeric code (no spaces or slashes, <= 24 chars)
    const customRefCandidate = internalNotes.trim();
    const isCleanCustomRef =
      customRefCandidate.length > 0 &&
      customRefCandidate.length <= 24 &&
      /^[A-Za-z0-9_-]+$/.test(customRefCandidate);
    const finalBookingRef = isCleanCustomRef ? customRefCandidate.toUpperCase() : generatedRefCode;

    const payload: Partial<Booking> = {
      id: `bk_manual_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      bookingId: finalBookingRef,
      type: 'court',
      bookingCategory: bookingCategory,
      isManual: true,
      bookingSource: 'manual',
      companyId: targetCourt.companyId || '',
      courtId: targetCourt.id,
      courtName: targetCourt.name,
      courtType: targetCourt.type || 'Standard Court',
      date: selectedDate,
      slots: selectedSlots,
      totalCost: finalCost,
      status: paymentStatus,
      paymentMethod: paymentMethod,
      paymentStatus: paymentStatus === 'approved' ? 'paid' : 'pending_verification',
      ...(resolvedPlayerUid ? { userId: resolvedPlayerUid } : {}),
      user: {
        ...(resolvedPlayerUid ? { uid: resolvedPlayerUid } : {}),
        name: finalName,
        email: finalEmail,
        phone: resolvedPhone,
      },
      userName: finalName,
      userEmail: finalEmail,
      userPhone: resolvedPhone,
      createdAt: new Date().toISOString(),
      bookingReference: finalBookingRef,
      ...(customRefCandidate ? { adminNotes: customRefCandidate, notes: customRefCandidate } as any : {}),
    };

    try {
      await onSaveBooking(payload);
      // Reset form on success
      setBookingCategory('regular');
      setSelectedSlots([]);
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setSelectedPlayerUid('');
      setPlayerSearchQuery('');
      setIsPlayerDropdownOpen(false);
      setCustomTotalCost('');
      setInternalNotes('');
      setCurrentStep(1);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create manual booking. Please try again.');
    }
  };

  const renderSummaryCard = () => (
    <div className="glass-panel border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 text-left backdrop-blur-md sticky top-4">
      {/* Summary Title Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2 text-white font-extrabold text-sm">
          <FileText className="w-4 h-4 text-brand-lime" />
          <span>Booking Summary</span>
        </div>
        <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full border ${currentCategoryMeta.badgeBg} ${currentCategoryMeta.badgeText} ${currentCategoryMeta.badgeBorder}`}>
          {currentCategoryMeta.shortLabel}
        </span>
      </div>

      {/* Selected Court & Date Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Court Facility</span>
          <span className="text-xs font-extrabold text-white">{selectedCourt?.name || 'Standard Court'}</span>
        </div>
        <div className="flex items-center justify-between border-t border-slate-800/60 pt-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Scheduled Date</span>
          <span className="text-xs font-bold text-brand-lime flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {selectedDate ? new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date'}
          </span>
        </div>
      </div>

      {/* Selected Time Slots */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            Time Slots
          </span>
          <span className="text-[11px] font-mono text-slate-400">
            {selectedSlots.length} slot(s) ({selectedSlots.length}.0 hrs)
          </span>
        </div>

        {selectedSlots.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1 custom-scrollbar">
            {selectedSlots.map((s, idx) => (
              <span
                key={idx}
                className="px-2.5 py-1 bg-brand-lime/15 border border-brand-lime/30 text-brand-lime text-[11px] font-bold rounded-lg"
              >
                {s}
              </span>
            ))}
          </div>
        ) : (
          <div className="p-3 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500 italic">
            No time slots selected yet
          </div>
        )}
      </div>

      {/* Customer Information Preview */}
      <div className="space-y-2 border-t border-slate-800/80 pt-3">
        <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-purple-400" />
          Customer Info
        </span>
        <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800/60 text-xs space-y-1.5">
          <div className="flex justify-between items-center">
            <span className="text-slate-400">Full Name:</span>
            <span className="font-semibold text-white truncate max-w-[170px]">
              {customerName.trim() || (
                bookingCategory === 'maintenance' ? 'Court Maintenance & Repairs'
                : bookingCategory === 'company_block' ? 'Company Event / Private Block'
                : bookingCategory === 'tournament' ? 'Tournament / League Match'
                : bookingCategory === 'vip' ? 'VIP Guest'
                : 'Walk-in Guest'
              )}
            </span>
          </div>
          {customerEmail.trim() && (
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Email:</span>
              <span className="text-slate-300 truncate max-w-[170px]">{customerEmail.trim()}</span>
            </div>
          )}
          {customerPhone.trim() && (
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Phone:</span>
              <span className="text-slate-300 font-mono">{customerPhone.trim()}</span>
            </div>
          )}
        </div>
      </div>

      {/* Payment & Status Summary */}
      <div className="space-y-2 border-t border-slate-800/80 pt-3">
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-400">Payment Method:</span>
          <span className="font-semibold text-white uppercase tracking-wider text-[11px] bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
            {paymentMethod.replace('_', ' ')}
          </span>
        </div>
        <div className="flex justify-between items-center text-xs">
          <span className="text-slate-400">Status:</span>
          <span className={`font-bold text-[11px] px-2 py-0.5 rounded border ${
            paymentStatus === 'approved' ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/50' : 'bg-amber-950/40 text-amber-300 border-amber-800/50'
          }`}>
            {paymentStatus === 'approved' ? 'Approved & Paid' : 'Pending Payment'}
          </span>
        </div>
      </div>

      {/* Price Breakdown & Total */}
      <div className="border-t border-slate-800/80 pt-3 space-y-2">
        <div className="flex justify-between items-center text-xs text-slate-400">
          <span>Calculated Subtotal:</span>
          <span className="font-mono text-slate-300">₱{calculatedTotal.toLocaleString()}</span>
        </div>

        <div className="flex justify-between items-center pt-2 border-t border-slate-800/60">
          <span className="text-xs font-black text-white uppercase tracking-wider">Total Payable</span>
          <span className="text-xl font-mono font-black text-brand-lime">
            ₱{(customTotalCost !== '' ? parseFloat(customTotalCost) || 0 : calculatedTotal).toLocaleString()}
          </span>
        </div>
      </div>

      {/* Requirement status notice when disabled */}
      {!isFormValid && !isSubmitting && (
        <div className="p-2.5 rounded-xl bg-amber-950/30 border border-amber-800/40 text-amber-300 text-[11px] font-semibold text-center flex items-center justify-center gap-1.5 animate-pulse">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Requires: {missingRequirementsText}</span>
        </div>
      )}

      {/* Quick Submit CTA */}
      <button
        type="submit"
        disabled={!isFormValid || isSubmitting}
        className="w-full py-3 px-4 rounded-2xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer shadow-lg flex items-center justify-center gap-2 disabled:bg-slate-800/80 disabled:text-slate-500 disabled:border-slate-800 disabled:shadow-none disabled:cursor-not-allowed bg-brand-lime text-dark-bg hover:bg-[#a6e224] shadow-brand-lime/10"
      >
        {isSubmitting ? (
          <>
            <span className="w-3.5 h-3.5 border-2 border-dark-bg border-t-transparent rounded-full animate-spin"></span>
            <span>Saving Reservation...</span>
          </>
        ) : (
          <>
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Confirm & Save Reservation</span>
          </>
        )}
      </button>
    </div>
  );

  const renderStepperHeader = () => (
    <div className="bg-slate-950/80 border border-slate-800/80 rounded-2xl p-1.5 sm:p-2 shadow-lg w-full mb-6">
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {/* Step 1 Tab */}
        <button
          type="button"
          onClick={() => handleGoToStep(1)}
          className={`flex items-center justify-center gap-1.5 sm:gap-2.5 px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl text-left transition-all cursor-pointer ${
            currentStep === 1
              ? 'bg-brand-lime text-dark-bg font-black shadow-md shadow-brand-lime/20'
              : currentStep > 1
              ? 'bg-slate-900/90 text-brand-lime hover:bg-slate-850 border border-brand-lime/30 font-bold'
              : 'bg-slate-900/40 text-slate-400 hover:text-slate-300 hover:bg-slate-900 border border-slate-800/60 font-semibold'
          }`}
        >
          <span
            className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg sm:rounded-xl flex items-center justify-center text-[10px] sm:text-xs font-black shrink-0 ${
              currentStep === 1
                ? 'bg-dark-bg text-brand-lime'
                : currentStep > 1
                ? 'bg-brand-lime/20 text-brand-lime'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {currentStep > 1 ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" /> : '1'}
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] sm:text-xs font-extrabold truncate">
              Purpose & Court
            </span>
            <span
              className={`hidden md:block text-[10px] leading-none mt-0.5 truncate ${
                currentStep === 1
                  ? 'text-dark-bg/80 font-bold'
                  : currentStep > 1
                  ? 'text-emerald-400/90'
                  : 'text-slate-500'
              }`}
            >
              {currentStep > 1 ? 'Selected' : 'Step 1'}
            </span>
          </div>
        </button>

        {/* Step 2 Tab */}
        <button
          type="button"
          onClick={() => handleGoToStep(2)}
          className={`flex items-center justify-center gap-1.5 sm:gap-2.5 px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl text-left transition-all cursor-pointer ${
            currentStep === 2
              ? 'bg-brand-lime text-dark-bg font-black shadow-md shadow-brand-lime/20'
              : currentStep > 2
              ? 'bg-slate-900/90 text-brand-lime hover:bg-slate-850 border border-brand-lime/30 font-bold'
              : 'bg-slate-900/40 text-slate-400 hover:text-slate-300 hover:bg-slate-900 border border-slate-800/60 font-semibold'
          }`}
        >
          <span
            className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg sm:rounded-xl flex items-center justify-center text-[10px] sm:text-xs font-black shrink-0 ${
              currentStep === 2
                ? 'bg-dark-bg text-brand-lime'
                : currentStep > 2
                ? 'bg-brand-lime/20 text-brand-lime'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {currentStep > 2 ? <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" /> : '2'}
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] sm:text-xs font-extrabold truncate">
              Time Slots
            </span>
            <span
              className={`hidden md:block text-[10px] leading-none mt-0.5 truncate ${
                currentStep === 2
                  ? 'text-dark-bg/80 font-bold'
                  : currentStep > 2
                  ? 'text-emerald-400/90'
                  : 'text-slate-500'
              }`}
            >
              {currentStep > 2 ? `${selectedSlots.length} Slot${selectedSlots.length > 1 ? 's' : ''}` : 'Step 2'}
            </span>
          </div>
        </button>

        {/* Step 3 Tab */}
        <button
          type="button"
          onClick={() => handleGoToStep(3)}
          className={`flex items-center justify-center gap-1.5 sm:gap-2.5 px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl text-left transition-all cursor-pointer ${
            currentStep === 3
              ? 'bg-brand-lime text-dark-bg font-black shadow-md shadow-brand-lime/20'
              : 'bg-slate-900/40 text-slate-400 hover:text-slate-300 hover:bg-slate-900 border border-slate-800/60 font-semibold'
          }`}
        >
          <span
            className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg sm:rounded-xl flex items-center justify-center text-[10px] sm:text-xs font-black shrink-0 ${
              currentStep === 3 ? 'bg-dark-bg text-brand-lime' : 'bg-slate-800 text-slate-400'
            }`}
          >
            3
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] sm:text-xs font-extrabold truncate">
              Customer & Pay
            </span>
            <span
              className={`hidden md:block text-[10px] leading-none mt-0.5 truncate ${
                currentStep === 3 ? 'text-dark-bg/80 font-bold' : 'text-slate-500'
              }`}
            >
              Step 3
            </span>
          </div>
        </button>
      </div>
    </div>
  );

  const formFieldsLeft = (
    <div className="space-y-6">
      {/* STEP 1 CARD: Purpose & Court Selection */}
      {currentStep === 1 && (
        <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl space-y-6 animate-fade-in">
          {/* Card Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime shadow-md">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-white">Booking Type, Purpose & Court</h4>
                <p className="text-xs text-slate-400 font-medium">Select the reservation purpose, facility court, and date.</p>
              </div>
            </div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-brand-lime/10 text-brand-lime border border-brand-lime/30">
              Step 1 of 3
            </span>
          </div>

          {/* Booking Purpose & Category Selection */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-brand-lime" />
              <span>Booking Type / Purpose</span>
              <span className="text-red-400">*</span>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BOOKING_CATEGORIES.map((cat) => {
                const isSelected = bookingCategory === cat.id;
                const Icon = cat.id === 'company_block' ? Building2
                  : cat.id === 'maintenance' ? Wrench
                  : cat.id === 'tournament' ? Trophy
                  : cat.id === 'vip' ? Crown
                  : User;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`p-3 rounded-2xl border text-left transition-all relative flex flex-col justify-between cursor-pointer ${
                      isSelected
                        ? `${cat.badgeBg} ${cat.badgeBorder} border-2 shadow-lg shadow-brand-lime/5`
                        : 'bg-slate-950/60 border-slate-800/80 text-slate-400 hover:border-slate-700 hover:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className={`p-1.5 rounded-xl ${isSelected ? 'bg-slate-900/80 text-white' : 'bg-slate-900/40 text-slate-400'}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-lime stroke-[3]" />}
                    </div>
                    <div>
                      <div className={`text-xs font-black ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                        {cat.shortLabel}
                      </div>
                      <div className="text-[10px] text-slate-400 font-medium line-clamp-1 mt-0.5">
                        {cat.id === 'regular' ? 'Public/Walk-in'
                          : cat.id === 'company_block' ? 'Corporate Block'
                          : cat.id === 'maintenance' ? 'Facility Work'
                          : cat.id === 'tournament' ? 'Match / League'
                          : 'Priority Guest'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Court & Date Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800/60">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
                Select Court <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <select
                  value={selectedCourtId}
                  onChange={(e) => {
                    setSelectedCourtId(e.target.value);
                    setSelectedSlots([]);
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-brand-lime appearance-none pr-10 cursor-pointer shadow-md transition-all"
                >
                  {courts.map((c) => (
                    <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                      {c.name} ({c.type || 'Standard'}) &mdash; ₱{c.dayPrice || 120}/hr
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
                Reservation Date <span className="text-red-400">*</span>
              </label>
              <div>
                <input
                  type="date"
                  value={selectedDate}
                  min={todayStr}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setSelectedSlots([]);
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-brand-lime transition-all cursor-pointer [color-scheme:dark]"
                />
              </div>
            </div>
          </div>

          {/* Step 1 Footer Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            {!isEmbedded ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
            ) : <div />}
            <button
              type="button"
              onClick={() => handleGoToStep(2)}
              className="px-6 py-2.5 rounded-xl bg-brand-lime text-dark-bg text-xs font-black hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/10 flex items-center gap-2"
            >
              <span>Next: Select Time Slots</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 CARD: Select Time Slot (1 Hour) */}
      {currentStep === 2 && (
        <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl space-y-6 animate-fade-in">
          {/* Card Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime shadow-md">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-white">Select Time Slot (1 Hour)</h4>
                <p className="text-xs text-slate-400 font-medium">Choose one or multiple hourly slots for {selectedCourt?.name || 'court'}.</p>
              </div>
            </div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-brand-lime/10 text-brand-lime border border-brand-lime/30">
              Step 2 of 3
            </span>
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-brand-lime" />
                <span>Available Hourly Slots</span>
                <span className="text-red-400">*</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAllAvailableSlots}
                  className="text-xs font-bold text-brand-lime hover:underline cursor-pointer"
                >
                  Select Available
                </button>
                <span className="text-slate-600">|</span>
                {selectedSlots.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSlots}
                    className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                  >
                    Clear Selection
                  </button>
                )}
              </div>
            </div>

            {/* Operating Hours Info Badge */}
            <div className="flex items-center justify-between flex-wrap gap-2 px-3 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs">
              <div className="flex items-center gap-1.5 text-slate-300">
                <Clock className="w-3.5 h-3.5 text-brand-lime" />
                <span className="text-slate-400">Venue Hours ({operatingSchedule.dayKey.charAt(0).toUpperCase() + operatingSchedule.dayKey.slice(1)}):</span>
                <span className={`font-bold ${operatingSchedule.isDayOff ? 'text-amber-400' : 'text-white'}`}>
                  {operatingSchedule.isDayOff ? 'Closed (Day Off)' : `${operatingSchedule.openTime} – ${operatingSchedule.closeTime}`}
                </span>
              </div>
              {!operatingSchedule.isDayOff && (
                <span className="text-[10px] text-slate-400">
                  Off-hours slots are hidden automatically
                </span>
              )}
            </div>

            {operatingSchedule.isDayOff ? (
              <div className="p-8 text-center space-y-2 bg-amber-950/20 rounded-2xl border border-amber-800/40">
                <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                <p className="text-sm font-extrabold text-amber-300">Venue Closed / Day Off</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  The facility is scheduled as closed on {operatingSchedule.dayKey.charAt(0).toUpperCase() + operatingSchedule.dayKey.slice(1)}s in the venue operating hours settings. Please choose a different date in Step 1.
                </p>
              </div>
            ) : (
            <div className="space-y-4 max-h-[320px] overflow-y-auto pr-1 custom-scrollbar">
              {/* AM (Morning) Section */}
              {SLOTS.filter((s) => s.startHour < 12 && s.startHour >= operatingSchedule.openHour && s.startHour < operatingSchedule.closeHour).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800/60">
                      AM (Morning)
                    </span>
                    <div className="h-[1px] bg-slate-800/50 flex-1"></div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {SLOTS.filter((s) => s.startHour < 12 && s.startHour >= operatingSchedule.openHour && s.startHour < operatingSchedule.closeHour).map((slot, idx) => {
                      const isApproved = approvedSlots.has(slot.time);
                      const isPending = pendingSlots.has(slot.time);
                      const isPast = isSlotInPast(slot.startHour);
                      const isSelected = selectedSlots.includes(slot.time);
                      const isDisabled = isApproved || isPending || isPast;
                      const price = getSlotPrice(slot.startHour, selectedCourt?.dayPrice || 120, selectedCourt?.nightPrice || 200);

                      return (
                        <button
                          key={`am-${idx}`}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleToggleSlot(slot.time)}
                          className={`py-2.5 px-3 rounded-xl border text-left text-xs transition-all relative flex justify-between items-center ${
                            isApproved
                              ? 'bg-rose-950/20 border-rose-800/60 text-rose-300/80 cursor-not-allowed opacity-90'
                              : isPending
                              ? 'bg-amber-950/30 border-amber-800/60 text-amber-400 cursor-not-allowed opacity-90'
                              : isPast
                              ? 'bg-slate-900/40 border-slate-800/40 text-slate-500/70 cursor-not-allowed opacity-60'
                              : isSelected
                              ? 'bg-brand-lime text-dark-bg border-brand-lime font-bold font-sans shadow-md'
                              : 'bg-dark-bg/60 border-slate-800 text-slate-350 hover:bg-slate-850'
                          }`}
                        >
                          <span>{slot.time.split(' - ')[0]}</span>
                          <span
                            className={`text-xs font-extrabold ${
                              isApproved
                                ? 'text-rose-400 font-sans'
                                : isPending
                                ? 'text-amber-400 font-sans'
                                : isPast
                                ? 'text-slate-500 font-sans'
                                : isSelected
                                ? 'text-dark-bg/85 font-sans'
                                : 'text-brand-lime font-sans'
                            }`}
                          >
                            {isApproved ? 'Booked' : isPending ? 'Blocked' : isPast ? 'Passed' : `₱${price}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Divider between AM & PM if both exist */}
              {SLOTS.filter((s) => s.startHour < 12 && s.startHour >= operatingSchedule.openHour && s.startHour < operatingSchedule.closeHour).length > 0 &&
               SLOTS.filter((s) => s.startHour >= 12 && s.startHour >= operatingSchedule.openHour && s.startHour < operatingSchedule.closeHour).length > 0 && (
                <div className="border-t border-slate-800/80 my-3" />
              )}

              {/* PM (Afternoon/Evening) Section */}
              {SLOTS.filter((s) => s.startHour >= 12 && s.startHour >= operatingSchedule.openHour && s.startHour < operatingSchedule.closeHour).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800/60">
                      PM (Afternoon/Evening)
                    </span>
                    <div className="h-[1px] bg-slate-800/50 flex-1"></div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {SLOTS.filter((s) => s.startHour >= 12 && s.startHour >= operatingSchedule.openHour && s.startHour < operatingSchedule.closeHour).map((slot, idx) => {
                      const isApproved = approvedSlots.has(slot.time);
                      const isPending = pendingSlots.has(slot.time);
                      const isPast = isSlotInPast(slot.startHour);
                      const isSelected = selectedSlots.includes(slot.time);
                      const isDisabled = isApproved || isPending || isPast;
                      const price = getSlotPrice(slot.startHour, selectedCourt?.dayPrice || 120, selectedCourt?.nightPrice || 200);

                      return (
                        <button
                          key={`pm-${idx}`}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleToggleSlot(slot.time)}
                          className={`py-2.5 px-3 rounded-xl border text-left text-xs transition-all relative flex justify-between items-center ${
                            isApproved
                              ? 'bg-rose-950/20 border-rose-800/60 text-rose-300/80 cursor-not-allowed opacity-90'
                              : isPending
                              ? 'bg-amber-950/30 border-amber-800/60 text-amber-400 cursor-not-allowed opacity-90'
                              : isPast
                              ? 'bg-slate-900/40 border-slate-800/40 text-slate-500/70 cursor-not-allowed opacity-60'
                              : isSelected
                              ? 'bg-brand-lime text-dark-bg border-brand-lime font-bold font-sans shadow-md'
                              : 'bg-dark-bg/60 border-slate-800 text-slate-350 hover:bg-slate-850'
                          }`}
                        >
                          <span>{slot.time.split(' - ')[0]}</span>
                          <span
                            className={`text-xs font-extrabold ${
                              isApproved
                                ? 'text-rose-400 font-sans'
                                : isPending
                                ? 'text-amber-400 font-sans'
                                : isPast
                                ? 'text-slate-500 font-sans'
                                : isSelected
                                ? 'text-dark-bg/85 font-sans'
                                : 'text-brand-lime font-sans'
                            }`}
                          >
                            {isApproved ? 'Booked' : isPending ? 'Blocked' : isPast ? 'Passed' : `₱${price}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Total / Selected Summary */}
            {selectedSlots.length > 0 && (
              <div className="flex items-center justify-between pt-3 border-t border-slate-800/80 text-xs">
                <span className="text-slate-400">
                  Selected: <strong className="text-brand-lime font-extrabold">{selectedSlots.length} slot(s)</strong> ({selectedSlots.length}.0 hrs)
                </span>
                <span className="text-slate-400 font-medium">
                  Subtotal: <strong className="text-brand-lime font-mono font-bold text-sm">₱{calculatedTotal}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Step 2 Footer Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => handleGoToStep(1)}
              className="px-4 py-2.5 rounded-xl border border-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-all cursor-pointer flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Purpose & Court</span>
            </button>
            <button
              type="button"
              onClick={() => handleGoToStep(3)}
              className="px-6 py-2.5 rounded-xl bg-brand-lime text-dark-bg text-xs font-black hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/10 flex items-center gap-2"
            >
              <span>Next: Customer & Payment</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 CARD: Customer Information, Payment & Status */}
      {currentStep === 3 && (
        <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl space-y-6 animate-fade-in">
          {/* Card Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime shadow-md">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-extrabold text-white">Customer Information, Payment & Status</h4>
                <p className="text-xs text-slate-400 font-medium">Provide customer contact info, select payment method & confirm booking status.</p>
              </div>
            </div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-brand-lime/10 text-brand-lime border border-brand-lime/30">
              Step 3 of 3
            </span>
          </div>

          {/* Section 3: Customer Information */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-cyan-400" />
                Customer Details
              </h5>
              {selectedPlayerUid && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-lime/15 border border-brand-lime/30 text-brand-lime text-[10px] font-black uppercase tracking-wider">
                  <UserCheck className="w-3 h-3" /> Linked Registered Player
                </span>
              )}
            </div>

            {/* Search & Link Registered Player Combobox */}
            {Array.isArray(users) && users.length > 0 && (
              <div className="relative">
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Search Registered Player (Auto-fills & links player account)
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-brand-lime absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={playerSearchQuery}
                    onFocus={() => setIsPlayerDropdownOpen(true)}
                    onChange={(e) => {
                      setPlayerSearchQuery(e.target.value);
                      setIsPlayerDropdownOpen(true);
                      if (!e.target.value.trim()) {
                        setSelectedPlayerUid('');
                      }
                    }}
                    placeholder="Search player by name, email, or phone..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-brand-lime"
                  />
                  {(playerSearchQuery || selectedPlayerUid) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerSearchQuery('');
                        setSelectedPlayerUid('');
                        setIsPlayerDropdownOpen(false);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      title="Clear player selection"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isPlayerDropdownOpen && filteredPlayerUsers.length > 0 && (
                  <div className="absolute z-30 mt-1 w-full max-h-52 overflow-y-auto rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl divide-y divide-slate-800/60">
                    {filteredPlayerUsers.map((u, idx) => (
                      <button
                        key={u.uid || u.email || idx}
                        type="button"
                        onClick={() => handleSelectExistingPlayer(u)}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-900 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {u.name || u.email?.split('@')[0] || 'Player'}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono truncate">
                            {u.email} {u.phone ? `• ${u.phone}` : ''}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-brand-lime/10 border border-brand-lime/30 text-brand-lime text-[10px] font-extrabold uppercase shrink-0">
                          Select
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Full Name <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Juan Dela Cruz"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="e.g. juan@example.com"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 09171234567"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Payment Details */}
          <div className="space-y-3 pt-4 border-t border-slate-800/60">
            <h5 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
              Payment & Booking Status
            </h5>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Payment Method
                </label>
                <div className="relative">
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-brand-lime appearance-none pr-9 cursor-pointer shadow-md transition-all font-semibold"
                  >
                    <option value="cash" className="bg-slate-900 text-white">Cash (Over the counter)</option>
                    <option value="gcash" className="bg-slate-900 text-white">GCash Direct</option>
                    <option value="bank_transfer" className="bg-slate-900 text-white">Bank Transfer</option>
                    <option value="complimentary" className="bg-slate-900 text-white">Complimentary / VIP</option>
                    <option value="other" className="bg-slate-900 text-white">Other</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Booking Status
                </label>
                <div className="relative">
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-brand-lime appearance-none pr-9 cursor-pointer shadow-md transition-all font-semibold"
                  >
                    <option value="approved" className="bg-slate-900 text-emerald-400">Approved & Paid</option>
                    <option value="pending" className="bg-slate-900 text-amber-400">Pending Payment</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Total Cost (₱)
                </label>
                <div className="relative">
                  <DollarSign className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    value={customTotalCost !== '' ? customTotalCost : (calculatedTotal > 0 ? calculatedTotal : '')}
                    onChange={(e) => {
                      const val = e.target.value.replace(/^0+(?=\d)/, '');
                      setCustomTotalCost(val);
                    }}
                    placeholder={calculatedTotal.toString()}
                    min="0"
                    step="1"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono font-bold text-brand-lime focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Internal Notes / Reference (Optional)
              </label>
              <div className="relative">
                <FileText className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <textarea
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="e.g. Walk-in paid cash to reception staff"
                  rows={2}
                  className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-brand-lime"
                />
              </div>
            </div>
          </div>

          {/* Step 3 Footer Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => handleGoToStep(2)}
              className="px-4 py-2.5 rounded-xl border border-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-all cursor-pointer flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Time Slots</span>
            </button>
            <button
              type="submit"
              disabled={!isFormValid || isSubmitting}
              className="px-6 py-3 rounded-xl font-black text-xs hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg flex items-center gap-1.5 disabled:bg-slate-800/80 disabled:text-slate-500 disabled:border-slate-800 disabled:shadow-none disabled:cursor-not-allowed bg-brand-lime text-dark-bg shadow-brand-lime/10"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-dark-bg border-t-transparent rounded-full animate-spin"></span>
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Create Reservation</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (!isEmbedded && !isOpen) return null;

  if (isEmbedded) {
    return (
      <div className="space-y-6 animate-fade-in max-w-6xl mx-auto text-left">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column Container: Manual Court Reservation Panel */}
          <div className="lg:col-span-7 space-y-6">
            {/* Header Card */}
            <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime shadow-md">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-white">Manual Court Reservation</h3>
                    <p className="text-xs text-slate-400 font-medium">Create a court booking directly on behalf of a walk-in player or phone reservation.</p>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-900/50 text-red-300 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {renderStepperHeader()}
            {formFieldsLeft}
          </div>

          {/* Right Column: Independent Booking Summary Panel */}
          <div className="lg:col-span-5">
            {renderSummaryCard()}
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-8 text-left">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Manual / Walk-in Reservation</h3>
              <p className="text-xs text-slate-400 font-medium">Create a court booking on behalf of a player</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 max-h-[85vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-900/50 text-red-300 text-xs font-semibold flex items-center gap-2 mb-6">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-6">
              {renderStepperHeader()}
              {formFieldsLeft}
            </div>
            <div className="lg:col-span-5">
              {renderSummaryCard()}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
