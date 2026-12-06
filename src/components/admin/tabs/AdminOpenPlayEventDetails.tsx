import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Users,
  Trophy,
  Copy,
  Edit2,
  Trash2,
  Download,
  UserCheck,
  LayoutGrid,
  List,
  Search,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Globe,
  Mail,
  Phone,
  Check,
  Share2,
  Repeat,
  Building2,
  CreditCard,
  FileCode,
  QrCode,
  ExternalLink,
  DollarSign,
  FileText,
  X,
  AlertTriangle,
  Send,
  Loader2,
  Ban,
  Maximize2,
  Bell,
  Clock,
  UserPlus,
  Hourglass,
  BookOpen,
  ShieldAlert,
  ArrowRightLeft,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../../../firebase';
import { type OpenPlayEvent } from '../../OpenPlayDetails';
import { type OpenPlayRegistrationItem } from './AdminOpenPlayTab';
import { AdminMoveOpenPlayPlayerModal } from '../modals/AdminMoveOpenPlayPlayerModal';
import { AdminModalAlert, type AdminModalAlertData } from '../modals/AdminModalAlert';
import { AdminMessengerPreviewModal } from '../modals/AdminMessengerPreviewModal';
import { type BookingMessengerData } from '../../../utils/messengerTemplateUtils';
import {
  sendOpenPlayEventCancellationEmail,
  sendOpenPlayGameReminderEmail
} from '../../../services/emailService';
import {
  calculateTargetSendTime,
  getScheduledReminderForEvent,
  scheduleReminderForEvent,
  cancelScheduledReminderForEvent,
  type ScheduledReminderJob
} from '../../../utils/reminderScheduler';
import { DuprRatingBadge } from '../../../utils/duprColorUtils';
import { OpenPlayRulesPostersManager } from './openplay/OpenPlayRulesPostersManager';

interface AdminOpenPlayEventDetailsProps {
  event: OpenPlayEvent;
  registrations: OpenPlayRegistrationItem[];
  onBack: () => void;
  onOpenEditModal: (event: OpenPlayEvent) => void;
  onDeleteEvent: (eventId: string) => void;
  onCopyShareLink: (eventId: string) => void;
  onDuplicateEvent?: (event: OpenPlayEvent) => void;
  onToggleStatus?: (event: OpenPlayEvent) => void;
  onCancelEvent?: (eventId: string, reason: string, notifyEmails: boolean) => void;
  onExportRoster?: (event: OpenPlayEvent) => void;
  onViewReceipt?: (receiptUrl: string) => void;
  onOpenManualBookingModal?: (event: OpenPlayEvent) => void;
  onUpdateRulesPosters?: (eventId: string, rulesPosterUrls: string[]) => Promise<void>;
  onOpenQrModal: (event: OpenPlayEvent) => void;
  onOpenJsonModal: (event: OpenPlayEvent) => void;
  onOpenMatchManagement?: (event: OpenPlayEvent, initialView?: 'matrix' | 'leaderboard') => void;
  allEvents?: OpenPlayEvent[];
  onRefreshEvents?: () => void;
  formatEventDateLong?: (dateStr: string) => string;
  formatTime12h?: (time24h: string) => string;
  isSuperAdmin?: boolean;
  companies?: Array<{ id: string; name: string; logoUrl?: string; [key: string]: any }>;
}

export interface RosterAttendee {
  id: string;
  registrationId: string;
  type: 'primary' | 'guest';
  name: string;
  email: string;
  phone: string;
  duprId?: string;
  adminDuprId?: string;
  duprRating?: string;
  adminDuprRating?: string;
  playerUid?: string;
  photoUrl?: string;
  hostName?: string;
  guestIndex?: number;
  paymentStatus: string;
  status: string;
  gcashReferenceNumber?: string;
  receiptImageUrl?: string;
  createdAt?: string;
}

export const AdminOpenPlayEventDetails: React.FC<AdminOpenPlayEventDetailsProps> = ({
  event,
  registrations,
  onBack,
  onOpenEditModal,
  onDeleteEvent,
  onCopyShareLink,
  onDuplicateEvent,
  onToggleStatus,
  onCancelEvent,
  onExportRoster,
  onViewReceipt,
  onOpenManualBookingModal,
  onUpdateRulesPosters,
  onOpenQrModal,
  onOpenJsonModal,
  onOpenMatchManagement,
  allEvents = [],
  onRefreshEvents,
  formatEventDateLong = (d) => d,
  formatTime12h = (t) => t,
  isSuperAdmin = false,
  companies = [],
}) => {
  // Roster View state
  const [rosterViewMode, setRosterViewMode] = useState<'cards' | 'list' | 'table'>('cards');
  const [rosterSearchQuery, setRosterSearchQuery] = useState('');
  const [rosterFilterRole, setRosterFilterRole] = useState<'all' | 'primary' | 'guest' | 'waitlist'>('all');
  const [copiedShareLink, setCopiedShareLink] = useState<boolean>(false);

  // Resolved Company Branding
  const matchedCompany = companies.find(
    (c: any) => c.id === event.companyId || (event.companyName && c.name?.trim().toLowerCase() === event.companyName.trim().toLowerCase())
  );
  const companyName = event.companyName || matchedCompany?.name || 'Pickleball Facility';
  const companyLogo = event.companyLogoUrl || matchedCompany?.logoUrl;

  // Messenger Modal State
  const [messengerBookingData, setMessengerBookingData] = useState<BookingMessengerData | null>(null);
  const [isMessengerModalOpen, setIsMessengerModalOpen] = useState<boolean>(false);

  const handleOpenMessengerForAttendee = (att: any) => {
    setMessengerBookingData({
      playerName: att.name || 'Pickleball Player',
      venueName: event.companyName || event.location || 'Pickleball Facility',
      bookingRef: att.referenceNumber || (event as any).bookingReference || event.id || '',
      courtName: event.title,
      date: event.eventDate,
      timeSlot: `${event.startTime} - ${event.endTime}`,
      playerCount: '1 spot',
      totalCost: event.registrationFee || 0,
      paymentStatus:
        att.paymentStatus === 'pending_verification' || att.status === 'pending'
          ? 'Pending Verification'
          : att.paymentStatus === 'paid'
            ? 'Paid'
            : 'Confirmed',
      venueAddress: event.location,
      voucherLink: att.referenceNumber
        ? `https://bookpicklecourt.com/?view=lookup&ref=${encodeURIComponent(att.referenceNumber)}`
        : undefined,
    });
    setIsMessengerModalOpen(true);
  };

  // Poster Lightbox Modal State
  const [isPosterModalOpen, setIsPosterModalOpen] = useState<boolean>(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState<boolean>(false);
  const [rulesPosters, setRulesPosters] = useState<string[]>(() =>
    Array.isArray(event.rulesPosterUrls) ? event.rulesPosterUrls.slice(0, 3) : []
  );
  const [isSavingRulesPosters, setIsSavingRulesPosters] = useState<boolean>(false);
  const [activeLightboxPosterUrl, setActiveLightboxPosterUrl] = useState<string | null>(null);

  useEffect(() => {
    setRulesPosters(Array.isArray(event.rulesPosterUrls) ? event.rulesPosterUrls.slice(0, 3) : []);
  }, [event.id, event.rulesPosterUrls]);

  const handleRulesPostersChange = async (nextPosters: string[]) => {
    const clean = nextPosters.slice(0, 3);
    setRulesPosters(clean);
    setIsSavingRulesPosters(true);
    try {
      if (onUpdateRulesPosters) {
        await onUpdateRulesPosters(event.id, clean);
      } else if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'openplay_events', event.id), { rulesPosterUrls: clean }, { merge: true });
      }
      setDispatchStatusToast({
        type: 'success',
        message: clean.length > 0
          ? `Saved ${clean.length} Rules & Guidelines poster${clean.length === 1 ? '' : 's'} for players.`
          : 'Removed Rules & Guidelines posters.',
      });
      setTimeout(() => setDispatchStatusToast(null), 3000);
    } catch (err) {
      console.error('Failed to save rules posters:', err);
      setDispatchStatusToast({
        type: 'error',
        message: 'Failed to save Rules & Guidelines posters. Please try again.',
      });
    } finally {
      setIsSavingRulesPosters(false);
    }
  };

  // Flexible Game Start Reminder Modal & Dispatch State
  const [isReminderModalOpen, setIsReminderModalOpen] = useState<boolean>(false);
  const [reminderMinutes, setReminderMinutes] = useState<number>(15);
  const [isDispatchingReminders, setIsDispatchingReminders] = useState<boolean>(false);
  const [activeScheduledJob, setActiveScheduledJob] = useState<ScheduledReminderJob | undefined>(() =>
    getScheduledReminderForEvent(event.id)
  );

  // Cancellation Modal & Email Dispatch State
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelPresetReason, setCancelPresetReason] = useState<string>('Inclement Weather / Rainout');
  const [cancelCustomNote, setCancelCustomNote] = useState<string>('');
  const [sendEmailNotification, setSendEmailNotification] = useState<boolean>(true);
  const [customRefundNotice, setCustomRefundNotice] = useState<string>('');
  const [isDispatchingEmails, setIsDispatchingEmails] = useState<boolean>(false);
  const [dispatchStatusToast, setDispatchStatusToast] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);
  const [modalAlert, setModalAlert] = useState<AdminModalAlertData>({
    open: false,
    title: '',
    message: '',
    type: 'info',
  });

  // Mobile More Actions Collapsible State
  const [isMoreActionsOpen, setIsMoreActionsOpen] = useState(false);

  // Persistent Attendance Map from localStorage (supports boolean or 'present' | 'absent' | 'unmarked')
  const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean | 'present' | 'absent' | 'unmarked'>>(() => {
    try {
      const saved = localStorage.getItem('picklepoint_openplay_attendance');
      return saved ? JSON.parse(saved) : {};
    } catch (err) {
      console.warn('Failed to load openplay attendance from localStorage:', err);
      return {};
    }
  });

  // Companion map of attendeeId -> ISO timestamp when marked Present
  const [attendanceTimeMap, setAttendanceTimeMap] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('picklepoint_openplay_attendance_times');
      return saved ? JSON.parse(saved) : {};
    } catch (err) {
      console.warn('Failed to load openplay attendance timestamps from localStorage:', err);
      return {};
    }
  });

  const formatCheckInTime = (isoStr?: string): string | null => {
    if (!isoStr) return null;
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };

  const syncCachedRosterAttendance = (
    updates: Record<string, { status: 'present' | 'absent' | 'unmarked'; checkedInAt?: string }>
  ) => {
    try {
      const rosterKey = `picklepoint_openplay_roster_${event.id}`;
      const savedRosterStr = localStorage.getItem(rosterKey);
      if (!savedRosterStr) return;
      const parsed = JSON.parse(savedRosterStr);
      if (!Array.isArray(parsed)) return;

      let changed = false;
      const updatedRoster = parsed.map((item: any) => {
        const directMatch = updates[item.id];
        const strippedId = typeof item.id === 'string' ? item.id.replace(/-primary$/, '') : item.id;
        const altMatch = updates[strippedId] || updates[`${strippedId}-primary`];
        const update = directMatch || altMatch;
        if (!update) return item;
        changed = true;
        const resolvedStatus =
          update.status === 'absent' ? 'absent' : item.status === 'absent' ? 'active' : item.status || 'active';
        return {
          ...item,
          attendanceStatus: update.status,
          isPresent: update.status === 'present',
          checkedInAt: update.status === 'present' ? update.checkedInAt || item.checkedInAt : undefined,
          status: resolvedStatus,
        };
      });

      if (changed) {
        localStorage.setItem(rosterKey, JSON.stringify(updatedRoster));
        if (isFirebaseConfigured && db && event.id && (event.isMatchMatrix || (event.rosterPool && event.rosterPool.length > 0))) {
          const cleaned = JSON.parse(JSON.stringify(updatedRoster, (_, v) => (v === undefined ? null : v)));
          setDoc(doc(db, 'openplay_events', event.id), { rosterPool: cleaned }, { merge: true }).catch((err) =>
            console.warn('Failed to sync attendance timestamps to Firestore rosterPool:', err)
          );
        }
      }
    } catch (err) {
      console.warn('Failed to sync attendance timestamps to cached rosterPool:', err);
    }
  };

  const getAttendanceStatus = (attendeeId: string): 'present' | 'absent' | 'unmarked' => {
    const val = attendanceMap[attendeeId];
    if (val === true || val === 'present') return 'present';
    if (val === 'absent') return 'absent';
    return 'unmarked';
  };

  const setAttendeeAttendanceStatus = (attendeeId: string, status: 'present' | 'absent' | 'unmarked') => {
    let stampedIso: string | undefined;
    setAttendanceTimeMap((prevTimes) => {
      const nextTimes = { ...prevTimes };
      if (status === 'present') {
        stampedIso = prevTimes[attendeeId] || new Date().toISOString();
        nextTimes[attendeeId] = stampedIso;
      } else {
        delete nextTimes[attendeeId];
      }
      try {
        localStorage.setItem('picklepoint_openplay_attendance_times', JSON.stringify(nextTimes));
      } catch (err) {
        console.warn('Failed to save attendance timestamps to localStorage:', err);
      }
      syncCachedRosterAttendance({ [attendeeId]: { status, checkedInAt: stampedIso } });
      return nextTimes;
    });

    setAttendanceMap((prev) => {
      const updated = { ...prev, [attendeeId]: status };
      try {
        localStorage.setItem('picklepoint_openplay_attendance', JSON.stringify(updated));
      } catch (err) {
        console.warn('Failed to save openplay attendance to localStorage:', err);
      }
      return updated;
    });
  };

  const toggleAttendance = (attendeeId: string) => {
    const current = getAttendanceStatus(attendeeId);
    let next: 'present' | 'absent' | 'unmarked' = 'present';
    if (current === 'unmarked') next = 'present';
    else if (current === 'present') next = 'absent';
    else next = 'unmarked';
    setAttendeeAttendanceStatus(attendeeId, next);
  };

  const markAllAttendeesPresent = (attendeeIds: string[]) => {
    const nowIso = new Date().toISOString();
    setAttendanceTimeMap((prevTimes) => {
      const nextTimes = { ...prevTimes };
      const rosterUpdates: Record<string, { status: 'present'; checkedInAt: string }> = {};
      attendeeIds.forEach((id) => {
        const ts = prevTimes[id] || nowIso;
        nextTimes[id] = ts;
        rosterUpdates[id] = { status: 'present', checkedInAt: ts };
      });
      try {
        localStorage.setItem('picklepoint_openplay_attendance_times', JSON.stringify(nextTimes));
      } catch (err) {
        console.warn('Failed to save attendance timestamps to localStorage:', err);
      }
      syncCachedRosterAttendance(rosterUpdates);
      return nextTimes;
    });

    setAttendanceMap((prev) => {
      const updated = { ...prev };
      attendeeIds.forEach((id) => {
        updated[id] = 'present';
      });
      try {
        localStorage.setItem('picklepoint_openplay_attendance', JSON.stringify(updated));
      } catch (err) {
        console.warn('Failed to save mark all attendance to localStorage:', err);
      }
      return updated;
    });
  };

  const clearAttendeesAttendance = (attendeeIds: string[]) => {
    setAttendanceTimeMap((prevTimes) => {
      const nextTimes = { ...prevTimes };
      const rosterUpdates: Record<string, { status: 'unmarked'; checkedInAt?: string }> = {};
      attendeeIds.forEach((id) => {
        delete nextTimes[id];
        rosterUpdates[id] = { status: 'unmarked', checkedInAt: undefined };
      });
      try {
        localStorage.setItem('picklepoint_openplay_attendance_times', JSON.stringify(nextTimes));
      } catch (err) {
        console.warn('Failed to clear attendance timestamps in localStorage:', err);
      }
      syncCachedRosterAttendance(rosterUpdates);
      return nextTimes;
    });

    setAttendanceMap((prev) => {
      const updated = { ...prev };
      attendeeIds.forEach((id) => {
        updated[id] = 'unmarked';
      });
      try {
        localStorage.setItem('picklepoint_openplay_attendance', JSON.stringify(updated));
      } catch (err) {
        console.warn('Failed to clear attendance in localStorage:', err);
      }
      return updated;
    });
  };

  const handleCopyLink = () => {
    onCopyShareLink(event.id);
    setCopiedShareLink(true);
    setTimeout(() => setCopiedShareLink(false), 3000);
  };

  const handleOpenPublicPage = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    window.open(`${origin}/?openplay=${event.id}`, '_blank', 'noopener,noreferrer');
  };

  const isEventExpired = (() => {
    try {
      if (!event.eventDate) return false;
      const todayStr = new Date().toISOString().split('T')[0];
      if (event.eventDate < todayStr) return true;
      if (event.eventDate > todayStr) return false;

      if (event.endTime) {
        const now = new Date();
        const timeParts = event.endTime.trim().split(':');
        const hours = parseInt(timeParts[0], 10);
        const minutes = parseInt(timeParts[1], 10);
        if (!isNaN(hours) && !isNaN(minutes)) {
          const eventEndTime = new Date();
          eventEndTime.setHours(hours, minutes, 0, 0);
          return now > eventEndTime;
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  })();

  // Local Reg Overrides State (for instant DUPR ID reactivity)
  const [localRegOverrides, setLocalRegOverrides] = useState<Record<string, any>>({});
  const [editingDuprIdFor, setEditingDuprIdFor] = useState<string | null>(null);
  const [tempDuprInput, setTempDuprInput] = useState<string>('');
  const [isSavingDupr, setIsSavingDupr] = useState<boolean>(false);

  // Guest Deletion Modal State
  const [guestToDelete, setGuestToDelete] = useState<RosterAttendee | null>(null);
  const [isDeletingGuest, setIsDeletingGuest] = useState<boolean>(false);

  const handleSaveAdminDuprId = async (
    registrationId: string,
    newTempDuprId: string,
    attType: 'primary' | 'guest' = 'primary',
    guestIndex?: number
  ) => {
    const trimmed = newTempDuprId.trim();
    setIsSavingDupr(true);
    try {
      const rawReg = registrations.find((r) => r.id === registrationId);
      if (!rawReg) return;
      const targetReg = localRegOverrides[registrationId]
        ? { ...rawReg, ...localRegOverrides[registrationId] }
        : rawReg;

      if (attType === 'guest' && guestIndex !== undefined && guestIndex > 0) {
        const gIdx = guestIndex - 1;
        let existingGuests = Array.isArray(targetReg.guests) ? [...targetReg.guests] : [];
        if (existingGuests.length === 0 && Array.isArray(targetReg.guestNames)) {
          existingGuests = targetReg.guestNames.map((name: string, i: number) => ({
            name,
            email: targetReg.guestEmails?.[i] || '',
          }));
        }

        while (existingGuests.length <= gIdx) {
          const defaultName = targetReg.guestNames?.[existingGuests.length] || `Guest #${existingGuests.length + 1}`;
          const defaultEmail = targetReg.guestEmails?.[existingGuests.length] || '';
          existingGuests.push({ name: defaultName, email: defaultEmail });
        }

        existingGuests[gIdx] = {
          ...existingGuests[gIdx],
          name: existingGuests[gIdx]?.name || targetReg.guestNames?.[gIdx] || `Guest #${gIdx + 1}`,
          email: existingGuests[gIdx]?.email || targetReg.guestEmails?.[gIdx] || '',
          adminDuprId: trimmed,
        };

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', registrationId), { guests: existingGuests }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc openplay_registrations guests adminDuprId error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', registrationId), { guests: existingGuests }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc bookings guests adminDuprId error:', e);
          }
        }

        const updateLocalGuests = (str: string | null) => {
          if (!str) return;
          try {
            const updated = JSON.parse(str).map((r: any) =>
              r.id === registrationId ? { ...r, guests: existingGuests } : r
            );
            return JSON.stringify(updated);
          } catch {
            return null;
          }
        };
        const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
        const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
        const updatedLs = updateLocalGuests(lsStr);
        const updatedSs = updateLocalGuests(ssStr);
        if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
        if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);

        setLocalRegOverrides((prev) => ({
          ...prev,
          [registrationId]: {
            ...(prev[registrationId] || {}),
            guests: existingGuests,
          },
        }));
      } else {
        const targetUid = targetReg.playerUid || (targetReg as any)?.userId || (targetReg as any)?.user?.uid;

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', registrationId), { adminDuprId: trimmed }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc openplay_registrations adminDuprId error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', registrationId), { adminDuprId: trimmed }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc bookings adminDuprId error:', e);
          }
          if (targetUid) {
            try {
              await setDoc(doc(db, 'users', targetUid), { adminDuprId: trimmed, duprId: trimmed }, { merge: true });
            } catch (e) {
              console.warn('Firestore setDoc users adminDuprId error:', e);
            }
          }
        }
        const updateLocal = (str: string | null) => {
          if (!str) return;
          try {
            const updated = JSON.parse(str).map((r: any) =>
              r.id === registrationId ? { ...r, adminDuprId: trimmed } : r
            );
            return JSON.stringify(updated);
          } catch {
            return null;
          }
        };
        const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
        const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
        const updatedLs = updateLocal(lsStr);
        const updatedSs = updateLocal(ssStr);
        if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
        if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);

        setLocalRegOverrides((prev) => ({
          ...prev,
          [registrationId]: { ...(prev[registrationId] || {}), adminDuprId: trimmed },
        }));
      }

      setEditingDuprIdFor(null);
      setTempDuprInput('');
    } catch (err) {
      console.error('Failed to save admin temp DUPR ID:', err);
      alert('Failed to save DUPR ID.');
    } finally {
      setIsSavingDupr(false);
    }
  };

  // Filter registrations specifically for this event (deduplicated by id, with local overrides)
  const eventRegs = Array.from(
    registrations
      .filter((r) => r.eventId === event.id)
      .reduce((map, r) => {
        const merged = localRegOverrides[r.id] ? { ...r, ...localRegOverrides[r.id] } : r;
        map.set(r.id, merged);
        return map;
      }, new Map<string, OpenPlayRegistrationItem>())
      .values()
  );

  const activeEventRegs = eventRegs.filter((r) => r.status !== 'cancelled' && r.status !== 'waitlisted' && r.paymentStatus !== 'waitlisted');
  const waitlistEventRegs = eventRegs
    .filter((r) => r.status !== 'cancelled' && (r.status === 'waitlisted' || r.paymentStatus === 'waitlisted'))
    .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());

  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const handlePromoteWaitlistedPlayer = async (regId: string) => {
    setActionLoadingId(regId);
    try {
      if (isFirebaseConfigured && db) {
        try {
          await setDoc(doc(db, 'openplay_registrations', regId), {
            status: 'approved',
            paymentStatus: 'paid',
          }, { merge: true });
        } catch (e) {
          console.warn('Firestore promote error openplay_registrations:', e);
        }
        try {
          await setDoc(doc(db, 'bookings', regId), {
            status: 'approved',
            paymentStatus: 'paid',
          }, { merge: true });
        } catch (e) {
          console.warn('Firestore promote error bookings:', e);
        }
      }
      updateLocalBookingRecord(regId, { status: 'approved', paymentStatus: 'paid' });
      setLocalRegOverrides((prev) => ({
        ...prev,
        [regId]: { ...(prev[regId] || {}), status: 'approved', paymentStatus: 'paid' },
      }));

      alert('🎉 Player successfully promoted from waitlist to active roster!');
    } catch (err) {
      console.error('Failed to promote waitlisted player:', err);
      alert('Failed to promote player.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRemoveWaitlistedPlayer = async (regId: string) => {
    if (!window.confirm('Remove this player from the waiting list?')) return;
    setActionLoadingId(regId);
    try {
      if (isFirebaseConfigured && db) {
        try {
          await setDoc(doc(db, 'openplay_registrations', regId), { status: 'cancelled' }, { merge: true });
        } catch (e) {
          console.warn('Firestore remove waitlist error openplay_registrations:', e);
        }
        try {
          await setDoc(doc(db, 'bookings', regId), { status: 'cancelled' }, { merge: true });
        } catch (e) {
          console.warn('Firestore remove waitlist error bookings:', e);
        }
      }
      updateLocalBookingRecord(regId, { status: 'cancelled' });
      setLocalRegOverrides((prev) => ({
        ...prev,
        [regId]: { ...(prev[regId] || {}), status: 'cancelled' },
      }));

      alert('Player removed from waitlist.');
    } catch (err) {
      console.error('Failed to remove player from waitlist:', err);
      alert('Failed to remove player.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // DUPR Rating State & Handler
  const [editingDuprRatingFor, setEditingDuprRatingFor] = useState<string | null>(null);
  const [tempDuprRatingInput, setTempDuprRatingInput] = useState<string>('');
  const [isSavingDuprRating, setIsSavingDuprRating] = useState<boolean>(false);

  const handleSaveAdminDuprRating = async (
    registrationId: string,
    newTempRating: string,
    attType: 'primary' | 'guest' = 'primary',
    guestIndex?: number
  ) => {
    const trimmed = newTempRating.trim();
    setIsSavingDuprRating(true);
    try {
      const rawReg = registrations.find((r) => r.id === registrationId);
      if (!rawReg) return;
      const targetReg = localRegOverrides[registrationId]
        ? { ...rawReg, ...localRegOverrides[registrationId] }
        : rawReg;

      if (attType === 'guest' && guestIndex !== undefined && guestIndex > 0) {
        const gIdx = guestIndex - 1;
        let existingGuests = Array.isArray(targetReg.guests) ? [...targetReg.guests] : [];
        if (existingGuests.length === 0 && Array.isArray(targetReg.guestNames)) {
          existingGuests = targetReg.guestNames.map((name: string, i: number) => ({
            name,
            email: targetReg.guestEmails?.[i] || '',
          }));
        }

        while (existingGuests.length <= gIdx) {
          const defaultName = targetReg.guestNames?.[existingGuests.length] || `Guest #${existingGuests.length + 1}`;
          const defaultEmail = targetReg.guestEmails?.[existingGuests.length] || '';
          existingGuests.push({ name: defaultName, email: defaultEmail });
        }

        existingGuests[gIdx] = {
          ...existingGuests[gIdx],
          name: existingGuests[gIdx]?.name || targetReg.guestNames?.[gIdx] || `Guest #${gIdx + 1}`,
          email: existingGuests[gIdx]?.email || targetReg.guestEmails?.[gIdx] || '',
          adminDuprRating: trimmed,
        };

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', registrationId), { guests: existingGuests }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc openplay_registrations guests adminDuprRating error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', registrationId), { guests: existingGuests }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc bookings guests adminDuprRating error:', e);
          }
        }

        const updateLocalGuests = (str: string | null) => {
          if (!str) return;
          try {
            const updated = JSON.parse(str).map((r: any) =>
              r.id === registrationId ? { ...r, guests: existingGuests } : r
            );
            return JSON.stringify(updated);
          } catch {
            return null;
          }
        };
        const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
        const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
        const updatedLs = updateLocalGuests(lsStr);
        const updatedSs = updateLocalGuests(ssStr);
        if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
        if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);

        setLocalRegOverrides((prev) => ({
          ...prev,
          [registrationId]: {
            ...(prev[registrationId] || {}),
            guests: existingGuests,
          },
        }));
      } else {
        const targetUid = targetReg.playerUid || (targetReg as any)?.userId || (targetReg as any)?.user?.uid;

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', registrationId), { adminDuprRating: trimmed }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc openplay_registrations adminDuprRating error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', registrationId), { adminDuprRating: trimmed }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc bookings adminDuprRating error:', e);
          }
          if (targetUid) {
            try {
              await setDoc(doc(db, 'users', targetUid), { adminDuprRating: trimmed, duprRating: trimmed }, { merge: true });
            } catch (e) {
              console.warn('Firestore setDoc users adminDuprRating error:', e);
            }
          }
        }
        const updateLocal = (str: string | null) => {
          if (!str) return;
          try {
            const updated = JSON.parse(str).map((r: any) =>
              r.id === registrationId ? { ...r, adminDuprRating: trimmed } : r
            );
            return JSON.stringify(updated);
          } catch {
            return null;
          }
        };
        const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
        const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
        const updatedLs = updateLocal(lsStr);
        const updatedSs = updateLocal(ssStr);
        if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
        if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);

        setLocalRegOverrides((prev) => ({
          ...prev,
          [registrationId]: { ...(prev[registrationId] || {}), adminDuprRating: trimmed },
        }));
      }

      setEditingDuprRatingFor(null);
      setTempDuprRatingInput('');
    } catch (err) {
      console.error('Failed to save admin temp DUPR Rating:', err);
      alert('Failed to save DUPR Rating.');
    } finally {
      setIsSavingDuprRating(false);
    }
  };

  // Handler to Delete Guest (Keeping Total Max Players Capacity Fixed)
  const handleConfirmDeleteGuest = async () => {
    if (!guestToDelete) return;
    setIsDeletingGuest(true);
    try {
      const regId = guestToDelete.registrationId;
      const gIndex = (guestToDelete.guestIndex || 1) - 1; // 0-based index
      const rawReg = registrations.find((r) => r.id === regId);
      if (!rawReg) return;
      const targetReg = localRegOverrides[regId]
        ? { ...rawReg, ...localRegOverrides[regId] }
        : rawReg;

      let existingGuests = Array.isArray(targetReg.guests) ? [...targetReg.guests] : [];
      if (existingGuests.length === 0 && Array.isArray(targetReg.guestNames)) {
        existingGuests = targetReg.guestNames.map((name: string, i: number) => ({
          name,
          email: targetReg.guestEmails?.[i] || '',
        }));
      }

      // Remove guest at gIndex
      if (gIndex >= 0 && gIndex < existingGuests.length) {
        existingGuests.splice(gIndex, 1);
      }

      const newPlayerCount = Math.max(1, (targetReg.playerCount || 1) - 1);
      const newGuestCount = Math.max(0, (targetReg.guestCount || (existingGuests.length + 1)) - 1);

      // 1. Update Firestore registration & booking
      if (isFirebaseConfigured && db) {
        const updatePayload = {
          guests: existingGuests,
          guestNames: existingGuests.map((g) => g.name).filter(Boolean),
          guestEmails: existingGuests.map((g) => g.email).filter(Boolean),
          playerCount: newPlayerCount,
          guestCount: newGuestCount,
        };

        try {
          await setDoc(doc(db, 'openplay_registrations', regId), updatePayload, { merge: true });
        } catch (e) {
          console.warn('Firestore setDoc openplay_registrations delete guest error:', e);
        }
        try {
          await setDoc(doc(db, 'bookings', regId), updatePayload, { merge: true });
        } catch (e) {
          console.warn('Firestore setDoc bookings delete guest error:', e);
        }
      }

      // Update local storage & overrides
      setLocalRegOverrides((prev) => ({
        ...prev,
        [regId]: {
          ...(prev[regId] || {}),
          guests: existingGuests,
          playerCount: newPlayerCount,
          guestCount: newGuestCount,
        },
      }));

      const updateLocalDel = (str: string | null) => {
        if (!str) return;
        try {
          const updated = JSON.parse(str).map((r: any) =>
            r.id === regId ? { ...r, guests: existingGuests, playerCount: newPlayerCount, guestCount: newGuestCount } : r
          );
          return JSON.stringify(updated);
        } catch {
          return null;
        }
      };
      const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
      const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
      const updatedLs = updateLocalDel(lsStr);
      const updatedSs = updateLocalDel(ssStr);
      if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
      if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);

      setGuestToDelete(null);
    } catch (err) {
      console.error('Failed to delete guest:', err);
      alert('Failed to delete guest.');
    } finally {
      setIsDeletingGuest(false);
    }
  };

  const updateLocalBookingRecord = (regId: string, updates: Record<string, any>) => {
    ['picklepoint_bookings', 'picklepoint_openplay_registrations'].forEach((key) => {
      ['localStorage', 'sessionStorage'].forEach((storageType) => {
        try {
          const storage = storageType === 'localStorage' ? localStorage : sessionStorage;
          const str = storage.getItem(key);
          if (!str) return;
          const parsed = JSON.parse(str);
          if (!Array.isArray(parsed)) return;
          const updated = parsed.map((item: any) => {
            if (item.id === regId || item.bookingReference === regId || item.bookingId === regId) {
              return { ...item, ...updates };
            }
            return item;
          });
          storage.setItem(key, JSON.stringify(updated));
        } catch (e) {}
      });
    });
  };

  const [isMovingToWaitlist, setIsMovingToWaitlist] = useState<string | null>(null);
  const [isRemovingFromRoster, setIsRemovingFromRoster] = useState<string | null>(null);
  const [movingAttendee, setMovingAttendee] = useState<RosterAttendee | null>(null);

  const handleConfirmMovePlayer = async ({
    attendee: att,
    sourceEvent: srcEv,
    targetEvent: tgtEv,
    adminNotes: note,
  }: {
    attendee: RosterAttendee;
    sourceEvent: OpenPlayEvent;
    targetEvent: OpenPlayEvent;
    adminNotes: string;
  }) => {
    try {
      const rawReg = registrations.find((r) => r.id === att.registrationId);
      const targetReg = localRegOverrides[att.registrationId]
        ? { ...rawReg, ...localRegOverrides[att.registrationId] }
        : rawReg;

      let existingGuests = Array.isArray(targetReg?.guests) ? [...targetReg.guests] : [];
      if (existingGuests.length === 0 && Array.isArray(targetReg?.guestNames)) {
        existingGuests = targetReg.guestNames.map((name: string, i: number) => ({
          name,
          email: targetReg.guestEmails?.[i] || '',
        }));
      }

      if (att.type === 'primary') {
        const hasGuests = existingGuests.length > 0 || ((targetReg?.playerCount || 1) > 1);

        if (hasGuests) {
          // MULTI-PERSON BOOKING: Move ONLY the primary player (1 spot).
          // Promote the first remaining guest to become primary registrant in source session.
          const promotedGuest = existingGuests[0] || { name: 'Guest', email: '' };
          const remainingGuestsAfterPromotion = existingGuests.slice(1);
          const newSourcePlayerCount = Math.max(1, (targetReg?.playerCount || 2) - 1);
          const newSourceGuestCount = Math.max(0, (targetReg?.guestCount || existingGuests.length) - 1);

          const updateSourcePayload: Record<string, any> = {
            playerName: promotedGuest.name || 'Guest',
            playerEmail: promotedGuest.email || targetReg?.playerEmail || '',
            playerPhone: promotedGuest.phone || targetReg?.playerPhone || '',
            duprId: promotedGuest.duprId || '',
            adminDuprId: promotedGuest.adminDuprId || '',
            duprRating: promotedGuest.duprRating || '',
            adminDuprRating: promotedGuest.adminDuprRating || '',
            guests: remainingGuestsAfterPromotion,
            guestNames: remainingGuestsAfterPromotion.map((g: any) => g.name).filter(Boolean),
            guestEmails: remainingGuestsAfterPromotion.map((g: any) => g.email).filter(Boolean),
            playerCount: newSourcePlayerCount,
            guestCount: newSourceGuestCount,
          };

          const newTargetRegId = `reg_transferred_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const newTargetReg: any = {
            id: newTargetRegId,
            eventId: tgtEv.id,
            openPlayEventId: tgtEv.id,
            eventTitle: tgtEv.title,
            openPlayTitle: tgtEv.title,
            openPlayCategory: tgtEv.category || 'Open Play',
            playerName: att.name,
            playerEmail: att.email || '',
            playerPhone: att.phone || '',
            playerUid: att.playerUid || targetReg?.playerUid || '',
            duprId: att.duprId || '',
            adminDuprId: att.adminDuprId || '',
            duprRating: att.duprRating || '',
            adminDuprRating: att.adminDuprRating || '',
            playerCount: 1,
            guestCount: 0,
            guests: [],
            guestNames: [],
            guestEmails: [],
            status: 'approved',
            paymentStatus: (att.paymentStatus as any) || targetReg?.paymentStatus || 'paid',
            gcashReferenceNumber: att.gcashReferenceNumber || targetReg?.gcashReferenceNumber || '',
            receiptImageUrl: att.receiptImageUrl || targetReg?.receiptImageUrl || '',
            adminNotes: note,
            transferredAt: new Date().toISOString(),
            transferredFromEventId: srcEv.id,
            courtIds: tgtEv.courtIds || [],
            courtNames: tgtEv.courtNames || [],
            createdAt: targetReg?.createdAt || new Date().toISOString(),
          };
          if (tgtEv.eventDate) {
            newTargetReg.date = tgtEv.eventDate;
          }

          if (isFirebaseConfigured && db) {
            try {
              await setDoc(doc(db, 'openplay_registrations', att.registrationId), updateSourcePayload, { merge: true });
            } catch (e) {
              console.warn('Firestore update source openplay_registrations error:', e);
            }
            try {
              await setDoc(doc(db, 'bookings', att.registrationId), updateSourcePayload, { merge: true });
            } catch (e) {
              console.warn('Firestore update source bookings error:', e);
            }
            try {
              await setDoc(doc(db, 'openplay_registrations', newTargetRegId), newTargetReg);
            } catch (e) {
              console.warn('Firestore create target openplay_registrations error:', e);
            }
            try {
              await setDoc(doc(db, 'bookings', newTargetRegId), newTargetReg);
            } catch (e) {
              console.warn('Firestore create target bookings error:', e);
            }
          }

          updateLocalBookingRecord(att.registrationId, updateSourcePayload);
          ['picklepoint_openplay_registrations', 'picklepoint_bookings'].forEach((key) => {
            ['localStorage', 'sessionStorage'].forEach((st) => {
              try {
                const storage = st === 'localStorage' ? localStorage : sessionStorage;
                const str = storage.getItem(key);
                const list = str ? JSON.parse(str) : [];
                const existingIdx = list.findIndex((item: any) => item.id === att.registrationId || item.bookingReference === att.registrationId);
                if (existingIdx >= 0) {
                  list[existingIdx] = { ...list[existingIdx], ...updateSourcePayload };
                }
                list.push(newTargetReg);
                storage.setItem(key, JSON.stringify(list));
              } catch (e) {}
            });
          });

          setLocalRegOverrides((prev) => ({
            ...prev,
            [att.registrationId]: {
              ...(prev[att.registrationId] || {}),
              ...updateSourcePayload,
            },
            [newTargetRegId]: newTargetReg,
          }));
        } else {
          // SINGLE-PERSON BOOKING: Move the registration record directly as 1 spot
          const updatePayload: Record<string, any> = {
            eventId: tgtEv.id,
            openPlayEventId: tgtEv.id,
            eventTitle: tgtEv.title,
            openPlayTitle: tgtEv.title,
            openPlayCategory: tgtEv.category || 'Open Play',
            adminNotes: note,
            transferredAt: new Date().toISOString(),
            transferredFromEventId: srcEv.id,
            courtIds: tgtEv.courtIds || [],
            courtNames: tgtEv.courtNames || [],
            playerCount: 1,
            guestCount: 0,
            guests: [],
            guestNames: [],
            guestEmails: [],
          };
          if (tgtEv.eventDate) {
            updatePayload.date = tgtEv.eventDate;
          }

          if (isFirebaseConfigured && db) {
            try {
              await setDoc(doc(db, 'openplay_registrations', att.registrationId), updatePayload, { merge: true });
            } catch (e) {
              console.warn('Firestore move player openplay_registrations error:', e);
            }
            try {
              await setDoc(doc(db, 'bookings', att.registrationId), updatePayload, { merge: true });
            } catch (e) {
              console.warn('Firestore move player bookings error:', e);
            }
          }

          updateLocalBookingRecord(att.registrationId, updatePayload);
          setLocalRegOverrides((prev) => ({
            ...prev,
            [att.registrationId]: {
              ...(prev[att.registrationId] || {}),
              ...updatePayload,
            },
          }));
        }
      } else {
        // Guest move: detach from source host registration, create new standalone registration in target event
        const gIndex = (att.guestIndex || 1) - 1;
        if (gIndex >= 0 && gIndex < existingGuests.length) {
          existingGuests.splice(gIndex, 1);
        } else {
          existingGuests = existingGuests.filter((g) => (g?.name || '').trim().toLowerCase() !== att.name.trim().toLowerCase());
        }

        const newPlayerCount = Math.max(1, (targetReg?.playerCount || 1) - 1);
        const newGuestCount = Math.max(0, (targetReg?.guestCount || (existingGuests.length + 1)) - 1);

        const updateHostPayload = {
          guests: existingGuests,
          guestNames: existingGuests.map((g: any) => g.name).filter(Boolean),
          guestEmails: existingGuests.map((g: any) => g.email).filter(Boolean),
          playerCount: newPlayerCount,
          guestCount: newGuestCount,
        };

        const newTargetRegId = `reg_transferred_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const newTargetReg: any = {
          id: newTargetRegId,
          eventId: tgtEv.id,
          openPlayEventId: tgtEv.id,
          eventTitle: tgtEv.title,
          openPlayTitle: tgtEv.title,
          openPlayCategory: tgtEv.category || 'Open Play',
          playerName: att.name,
          playerEmail: att.email || '',
          playerPhone: att.phone || '',
          playerCount: 1,
          guestCount: 0,
          guests: [],
          guestNames: [],
          guestEmails: [],
          status: 'approved',
          paymentStatus: (att.paymentStatus as any) || targetReg?.paymentStatus || 'paid',
          gcashReferenceNumber: att.gcashReferenceNumber || targetReg?.gcashReferenceNumber || '',
          receiptImageUrl: att.receiptImageUrl || targetReg?.receiptImageUrl || '',
          createdAt: new Date().toISOString(),
          duprId: att.duprId || '',
          adminDuprId: att.adminDuprId || '',
          duprRating: att.duprRating || '',
          adminDuprRating: att.adminDuprRating || '',
          adminNotes: note,
          transferredAt: new Date().toISOString(),
          transferredFromEventId: srcEv.id,
          courtIds: tgtEv.courtIds || [],
          courtNames: tgtEv.courtNames || [],
        };
        if (tgtEv.eventDate) {
          newTargetReg.date = tgtEv.eventDate;
        }

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', att.registrationId), updateHostPayload, { merge: true });
          } catch (e) {}
          try {
            await setDoc(doc(db, 'bookings', att.registrationId), updateHostPayload, { merge: true });
          } catch (e) {}
          try {
            await setDoc(doc(db, 'openplay_registrations', newTargetRegId), newTargetReg);
          } catch (e) {}
          try {
            await setDoc(doc(db, 'bookings', newTargetRegId), newTargetReg);
          } catch (e) {}
        }

        updateLocalBookingRecord(att.registrationId, updateHostPayload);
        ['picklepoint_openplay_registrations', 'picklepoint_bookings'].forEach((key) => {
          ['localStorage', 'sessionStorage'].forEach((st) => {
            try {
              const storage = st === 'localStorage' ? localStorage : sessionStorage;
              const str = storage.getItem(key);
              const list = str ? JSON.parse(str) : [];
              const existingIdx = list.findIndex((item: any) => item.id === att.registrationId || item.bookingReference === att.registrationId);
              if (existingIdx >= 0) {
                list[existingIdx] = { ...list[existingIdx], ...updateHostPayload };
              }
              list.push(newTargetReg);
              storage.setItem(key, JSON.stringify(list));
            } catch (e) {}
          });
        });

        setLocalRegOverrides((prev) => ({
          ...prev,
          [att.registrationId]: {
            ...(prev[att.registrationId] || {}),
            ...updateHostPayload,
          },
          [newTargetRegId]: newTargetReg,
        }));
      }

      setAttendeeAttendanceStatus(att.id, 'unmarked');
      onRefreshEvents?.();
      setModalAlert({
        open: true,
        title: 'Player Moved Successfully',
        message: `Successfully moved ${att.name} (1 player) from "${srcEv.title}" to "${tgtEv.title}". Any remaining guest(s) will stay registered in "${srcEv.title}".`,
        type: 'success',
        confirmText: 'Great, thanks!',
      });
      setDispatchStatusToast({
        type: 'success',
        message: `Successfully moved ${att.name} (1 player) to "${tgtEv.title}"!`,
      });
      setTimeout(() => setDispatchStatusToast(null), 5000);
    } catch (err: any) {
      console.error('Failed to move player between events:', err);
      throw err;
    }
  };

  const handleMoveToWaitlist = async (att: RosterAttendee) => {
    if (!window.confirm(`Move ${att.name} to the waiting list? This will free up 1 roster spot.`)) return;
    setIsMovingToWaitlist(att.id);
    try {
      if (att.type === 'primary') {
        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', att.registrationId), {
              status: 'waitlisted',
              paymentStatus: 'waitlisted',
            }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc openplay_registrations move waitlist error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', att.registrationId), {
              status: 'waitlisted',
              paymentStatus: 'waitlisted',
            }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc bookings move waitlist error:', e);
          }
        }

        setLocalRegOverrides((prev) => ({
          ...prev,
          [att.registrationId]: {
            ...(prev[att.registrationId] || {}),
            status: 'waitlisted',
            paymentStatus: 'waitlisted',
          },
        }));

        updateLocalBookingRecord(att.registrationId, { status: 'waitlisted', paymentStatus: 'waitlisted' });
      } else {
        const rawReg = registrations.find((r) => r.id === att.registrationId);
        const targetReg = localRegOverrides[att.registrationId]
          ? { ...rawReg, ...localRegOverrides[att.registrationId] }
          : rawReg;

        const gIndex = (att.guestIndex || 1) - 1;
        let existingGuests = Array.isArray(targetReg?.guests) ? [...targetReg.guests] : [];
        if (existingGuests.length === 0 && Array.isArray(targetReg?.guestNames)) {
          existingGuests = targetReg.guestNames.map((name: string, i: number) => ({
            name,
            email: targetReg.guestEmails?.[i] || '',
          }));
        }
        if (gIndex >= 0 && gIndex < existingGuests.length) {
          existingGuests.splice(gIndex, 1);
        } else {
          existingGuests = existingGuests.filter((g) => (g?.name || '').trim().toLowerCase() !== att.name.trim().toLowerCase());
        }

        const newPlayerCount = Math.max(1, (targetReg?.playerCount || 1) - 1);
        const newGuestCount = Math.max(0, (targetReg?.guestCount || (existingGuests.length + 1)) - 1);

        const newWaitlistRegId = `waitlist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const newWaitlistReg = {
          id: newWaitlistRegId,
          eventId: event.id,
          eventTitle: event.title,
          playerName: att.name,
          playerEmail: att.email || '',
          playerPhone: att.phone || '',
          playerCount: 1,
          guestCount: 0,
          status: 'waitlisted',
          paymentStatus: 'waitlisted',
          createdAt: new Date().toISOString(),
          duprId: att.duprId || '',
          adminDuprId: att.adminDuprId || '',
          duprRating: att.duprRating || '',
          adminDuprRating: att.adminDuprRating || '',
        };

        const updateGuestPayload = {
          guests: existingGuests,
          guestNames: existingGuests.map((g: any) => g.name).filter(Boolean),
          guestEmails: existingGuests.map((g: any) => g.email).filter(Boolean),
          playerCount: newPlayerCount,
          guestCount: newGuestCount,
        };

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', att.registrationId), updateGuestPayload, { merge: true });
          } catch (e) {
            console.warn('Firestore move guest to waitlist error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', att.registrationId), updateGuestPayload, { merge: true });
          } catch (e) {
            console.warn('Firestore move guest bookings error:', e);
          }
          try {
            await setDoc(doc(db, 'openplay_registrations', newWaitlistRegId), newWaitlistReg);
          } catch (e) {
            console.warn('Firestore create waitlist reg error:', e);
          }
        }

        setLocalRegOverrides((prev) => ({
          ...prev,
          [att.registrationId]: {
            ...(prev[att.registrationId] || {}),
            ...updateGuestPayload,
          },
          [newWaitlistRegId]: newWaitlistReg,
        }));

        updateLocalBookingRecord(att.registrationId, updateGuestPayload);

        // Add newWaitlistReg to local storage registrations
        ['picklepoint_openplay_registrations'].forEach((key) => {
          ['localStorage', 'sessionStorage'].forEach((st) => {
            try {
              const storage = st === 'localStorage' ? localStorage : sessionStorage;
              const str = storage.getItem(key);
              const list = str ? JSON.parse(str) : [];
              list.push(newWaitlistReg);
              storage.setItem(key, JSON.stringify(list));
            } catch (e) {}
          });
        });
      }

      setAttendeeAttendanceStatus(att.id, 'unmarked');
      alert(`✅ ${att.name} has been moved to the waitlist.`);
    } catch (err) {
      console.error('Failed to move player to waitlist:', err);
      alert('Failed to move player to waitlist.');
    } finally {
      setIsMovingToWaitlist(null);
    }
  };

  const handleRemoveFromRoster = async (att: RosterAttendee) => {
    if (!window.confirm(`Are you sure you want to remove ${att.name} from this open play session? This will free up their spot.`)) return;
    setIsRemovingFromRoster(att.id);
    try {
      if (att.type === 'primary') {
        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', att.registrationId), { status: 'cancelled' }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc openplay_registrations cancel error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', att.registrationId), { status: 'cancelled' }, { merge: true });
          } catch (e) {
            console.warn('Firestore setDoc bookings cancel error:', e);
          }
        }

        setLocalRegOverrides((prev) => ({
          ...prev,
          [att.registrationId]: {
            ...(prev[att.registrationId] || {}),
            status: 'cancelled',
          },
        }));

        updateLocalBookingRecord(att.registrationId, { status: 'cancelled' });
      } else {
        const rawReg = registrations.find((r) => r.id === att.registrationId);
        const targetReg = localRegOverrides[att.registrationId]
          ? { ...rawReg, ...localRegOverrides[att.registrationId] }
          : rawReg;

        const gIndex = (att.guestIndex || 1) - 1;
        let existingGuests = Array.isArray(targetReg?.guests) ? [...targetReg.guests] : [];
        if (existingGuests.length === 0 && Array.isArray(targetReg?.guestNames)) {
          existingGuests = targetReg.guestNames.map((name: string, i: number) => ({
            name,
            email: targetReg.guestEmails?.[i] || '',
          }));
        }
        if (gIndex >= 0 && gIndex < existingGuests.length) {
          existingGuests.splice(gIndex, 1);
        } else {
          existingGuests = existingGuests.filter((g) => (g?.name || '').trim().toLowerCase() !== att.name.trim().toLowerCase());
        }

        const newPlayerCount = Math.max(1, (targetReg?.playerCount || 1) - 1);
        const newGuestCount = Math.max(0, (targetReg?.guestCount || (existingGuests.length + 1)) - 1);

        const updateGuestPayload = {
          guests: existingGuests,
          guestNames: existingGuests.map((g: any) => g.name).filter(Boolean),
          guestEmails: existingGuests.map((g: any) => g.email).filter(Boolean),
          playerCount: newPlayerCount,
          guestCount: newGuestCount,
        };

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'openplay_registrations', att.registrationId), updateGuestPayload, { merge: true });
          } catch (e) {
            console.warn('Firestore remove guest error:', e);
          }
          try {
            await setDoc(doc(db, 'bookings', att.registrationId), updateGuestPayload, { merge: true });
          } catch (e) {
            console.warn('Firestore remove guest bookings error:', e);
          }
        }

        setLocalRegOverrides((prev) => ({
          ...prev,
          [att.registrationId]: {
            ...(prev[att.registrationId] || {}),
            ...updateGuestPayload,
          },
        }));

        updateLocalBookingRecord(att.registrationId, updateGuestPayload);
      }

      setAttendeeAttendanceStatus(att.id, 'unmarked');
      alert(`✅ ${att.name} has been removed from the roster.`);
    } catch (err) {
      console.error('Failed to remove player from roster:', err);
      alert('Failed to remove player.');
    } finally {
      setIsRemovingFromRoster(null);
    }
  };

  // Build complete attendees list expanding primary players and guests
  const allAttendees: RosterAttendee[] = [];
  activeEventRegs.forEach((reg) => {
    const primaryName = reg.playerName || reg.userName || 'Player';
    const primaryEmail = reg.playerEmail || reg.userEmail || '';
    const primaryPhone = reg.playerPhone || reg.userPhone || '';
    const primaryPhoto = (reg as any).photoUrl || (reg as any).userPhoto;
    const duprId = reg.duprId || (reg as any).user?.duprId || '';
    const adminDuprId = reg.adminDuprId || '';
    const duprRating = reg.duprRating || (reg as any).user?.duprRating || '';
    const adminDuprRating = reg.adminDuprRating || '';
    const playerUid = (reg as any).playerUid || (reg as any).userId || (reg as any).user?.uid || '';
    const gcashRef = reg.gcashReferenceNumber || '';
    const paymentStatus = reg.paymentStatus || 'pending';
    const status = reg.status || 'pending';
    const isAddGuestOnly = reg.isAddGuestOnly === true || (reg as any).isAddGuestOnly === true;

    if (!isAddGuestOnly) {
      allAttendees.push({
        id: `${reg.id}-primary`,
        registrationId: reg.id,
        type: 'primary',
        name: primaryName,
        email: primaryEmail,
        phone: primaryPhone,
        duprId,
        adminDuprId,
        duprRating,
        adminDuprRating,
        playerUid,
        photoUrl: primaryPhoto,
        paymentStatus,
        status,
        gcashReferenceNumber: gcashRef,
        receiptImageUrl: reg.receiptImageUrl,
        createdAt: reg.createdAt,
      });
    }

    const spots = reg.playerCount || 1;
    const numGuests = isAddGuestOnly
      ? Math.max(reg.guests?.length || 0, reg.guestNames?.length || 0, spots || 1)
      : Math.max(reg.guests?.length || 0, reg.guestNames?.length || 0, spots > 1 ? spots - 1 : 0);
    const hostName = reg.primaryPlayerName || primaryName;

    for (let gIdx = 0; gIdx < numGuests; gIdx++) {
      const gName = reg.guests?.[gIdx]?.name || reg.guestNames?.[gIdx] || `Guest #${gIdx + 1} (${hostName})`;
      const gEmail = reg.guests?.[gIdx]?.email || reg.guestEmails?.[gIdx] || `Shared (${reg.primaryPlayerEmail || primaryEmail})`;
      const gPhoto = (reg.guests?.[gIdx] as any)?.photoUrl || primaryPhoto;
      allAttendees.push({
        id: `${reg.id}-guest-${gIdx}`,
        registrationId: reg.id,
        type: 'guest',
        name: gName,
        email: gEmail,
        phone: primaryPhone,
        duprId: (reg.guests?.[gIdx] as any)?.duprId || '',
        adminDuprId: (reg.guests?.[gIdx] as any)?.adminDuprId || '',
        duprRating: (reg.guests?.[gIdx] as any)?.duprRating || '',
        adminDuprRating: (reg.guests?.[gIdx] as any)?.adminDuprRating || '',
        photoUrl: gPhoto,
        hostName: hostName,
        guestIndex: gIdx + 1,
        paymentStatus,
        status,
        gcashReferenceNumber: gcashRef,
        receiptImageUrl: reg.receiptImageUrl,
        createdAt: reg.createdAt,
      });
    }
  });

  const waitlistAttendees: RosterAttendee[] = [];
  waitlistEventRegs.forEach((reg) => {
    waitlistAttendees.push({
      id: `${reg.id}-waitlist`,
      registrationId: reg.id,
      type: 'primary',
      name: reg.playerName || reg.userName || 'Waitlisted Player',
      email: reg.playerEmail || reg.userEmail || '',
      phone: reg.playerPhone || reg.userPhone || '',
      duprId: reg.duprId || (reg as any).user?.duprId || '',
      adminDuprId: reg.adminDuprId || '',
      duprRating: reg.duprRating || (reg as any).user?.duprRating || '',
      adminDuprRating: reg.adminDuprRating || '',
      playerUid: (reg as any).playerUid || (reg as any).userId || (reg as any).user?.uid || '',
      photoUrl: (reg as any).photoUrl || (reg as any).playerPhotoUrl || (reg as any).userPhoto,
      paymentStatus: 'waitlisted',
      status: 'waitlisted',
      gcashReferenceNumber: reg.gcashReferenceNumber,
      receiptImageUrl: reg.receiptImageUrl,
      createdAt: reg.createdAt,
    });
  });

  const displayAttendees = rosterFilterRole === 'waitlist' ? waitlistAttendees : allAttendees;

  const filteredAttendees = displayAttendees.filter((att) => {
    if (rosterFilterRole === 'primary' && att.type !== 'primary') return false;
    if (rosterFilterRole === 'guest' && att.type !== 'guest') return false;
    if (!rosterSearchQuery.trim()) return true;
    const q = rosterSearchQuery.toLowerCase();
    return (
      att.name.toLowerCase().includes(q) ||
      att.email.toLowerCase().includes(q) ||
      att.phone.toLowerCase().includes(q) ||
      (att.hostName && att.hostName.toLowerCase().includes(q)) ||
      (att.gcashReferenceNumber && att.gcashReferenceNumber.toLowerCase().includes(q)) ||
      (att.adminDuprId && att.adminDuprId.toLowerCase().includes(q)) ||
      (att.duprId && att.duprId.toLowerCase().includes(q)) ||
      (att.adminDuprRating && att.adminDuprRating.toLowerCase().includes(q)) ||
      (att.duprRating && att.duprRating.toLowerCase().includes(q))
    );
  });

  // KPI Calculations
  const maxCapacity = event.maxParticipants || 16;
  const totalHeadcount = allAttendees.length;
  const absentAttendeesCount = allAttendees.filter((a) => getAttendanceStatus(a.id) === 'absent').length;
  const activeHeadcount = totalHeadcount - absentAttendeesCount;
  const hasAbsentPlayer = absentAttendeesCount > 0;
  const isFull = totalHeadcount >= maxCapacity && activeHeadcount >= maxCapacity && !hasAbsentPlayer;
  const isAddPlayerDisabled = isEventExpired || event.status === 'expired' || event.status === 'completed' || isFull;
  const primaryCount = allAttendees.filter((a) => a.type === 'primary').length;
  const guestCount = allAttendees.filter((a) => a.type === 'guest').length;
  const pendingHeadcount = allAttendees.filter((a) => a.paymentStatus === 'pending_verification' || a.status === 'pending').length;
  const approvedHeadcount = allAttendees.filter((a) => a.paymentStatus !== 'pending_verification' && a.status !== 'pending' && (a.status === 'approved' || a.paymentStatus === 'paid')).length;
  const attendedCount = allAttendees.filter((a) => getAttendanceStatus(a.id) === 'present').length;
  const attendancePercent = totalHeadcount > 0 ? Math.round((attendedCount / totalHeadcount) * 100) : 0;
  const feePerPlayer = event.registrationFee || 0;
  const totalGrossRevenue = approvedHeadcount * feePerPlayer;

  const handleConfirmCancellation = async () => {
    const finalReason = cancelCustomNote.trim()
      ? `${cancelPresetReason} - ${cancelCustomNote.trim()}`
      : cancelPresetReason;

    setIsDispatchingEmails(true);
    let sentCount = 0;
    let failCount = 0;

    if (sendEmailNotification && allAttendees.length > 0) {
      const recipients = allAttendees.filter(
        (att) => att.email && att.email.includes('@') && !att.email.toLowerCase().startsWith('shared (')
      );

      setDispatchStatusToast({
        type: 'info',
        message: `Dispatching cancellation emails to ${recipients.length} registered participant(s)...`,
      });

      for (const recipient of recipients) {
        try {
          const res = await sendOpenPlayEventCancellationEmail({
            toEmail: recipient.email,
            toName: recipient.name,
            eventTitle: event.title,
            eventDate: formatEventDateLong(event.eventDate),
            eventTime: `${formatTime12h(event.startTime)} - ${formatTime12h(event.endTime)}`,
            location: event.location,
            cancellationReason: finalReason,
            refundNotice: customRefundNotice.trim() || undefined,
            companyName: event.category || 'Book Picklecourt Host',
            hostPhone: event.hostPhone,
          });

          if (res.success) {
            sentCount++;
          } else {
            failCount++;
          }
        } catch (err) {
          failCount++;
        }
      }
    }

    setIsDispatchingEmails(false);
    setIsCancelModalOpen(false);

    if (onCancelEvent) {
      onCancelEvent(event.id, finalReason, sendEmailNotification);
    } else if (onToggleStatus) {
      onToggleStatus({ ...event, status: 'cancelled' });
    }

    setDispatchStatusToast({
      type: 'success',
      message: sendEmailNotification
        ? `Event cancelled! ${sentCount} notification email(s) successfully dispatched.`
        : `Event marked as cancelled.`,
    });

    setTimeout(() => setDispatchStatusToast(null), 6000);
  };

  const handleConfirmSendReminders = async (mode: 'now' | 'schedule' = 'now') => {
    const recipients = allAttendees.filter(
      (att) => att.email && att.email.includes('@') && !att.email.toLowerCase().startsWith('shared (')
    );

    if (recipients.length === 0) {
      setIsReminderModalOpen(false);
      setDispatchStatusToast({
        type: 'error',
        message: 'No registered participants with valid email addresses found in the roster.',
      });
      setTimeout(() => setDispatchStatusToast(null), 5000);
      return;
    }

    if (mode === 'schedule') {
      const scheduledJob = scheduleReminderForEvent(event, reminderMinutes, recipients.length);
      setActiveScheduledJob(scheduledJob);
      setIsReminderModalOpen(false);

      setDispatchStatusToast({
        type: 'success',
        message: `⏰ Automated Reminder Scheduled! Alert will send automatically at ${scheduledJob.targetSendTimeFormatted} (${reminderMinutes} mins before game).`,
      });
      setTimeout(() => setDispatchStatusToast(null), 7000);
      return;
    }

    // Immediate dispatch mode ("Send Immediately Now")
    setIsDispatchingReminders(true);
    let sentCount = 0;
    let failCount = 0;

    setDispatchStatusToast({
      type: 'info',
      message: `Dispatching immediate game start reminders to ${recipients.length} participant(s)...`,
    });

    for (const recipient of recipients) {
      try {
        const res = await sendOpenPlayGameReminderEmail({
          toEmail: recipient.email,
          toName: recipient.name,
          eventTitle: event.title,
          eventDate: formatEventDateLong(event.eventDate),
          eventTime: `${formatTime12h(event.startTime)} - ${formatTime12h(event.endTime)}`,
          location: event.location || 'Venue Location On File',
          eventDateIso: event.eventDate,
          startTime24h: event.startTime,
          leadTimeMinutes: reminderMinutes,
          assignedCourts: event.courtNames?.join(', ') || undefined,
          companyName: event.category || 'Book Picklecourt Host',
          hostPhone: event.hostPhone,
        });

        if (res.success) {
          sentCount++;
        } else {
          failCount++;
        }
      } catch (err) {
        failCount++;
      }
    }

    setIsDispatchingReminders(false);
    setIsReminderModalOpen(false);

    setDispatchStatusToast({
      type: 'success',
      message: `🚀 Immediate Game Start Reminder successfully dispatched to ${sentCount} participant(s)!`,
    });

    setTimeout(() => setDispatchStatusToast(null), 6000);
  };

  const handleCancelScheduledReminder = () => {
    cancelScheduledReminderForEvent(event.id);
    setActiveScheduledJob(undefined);
    setDispatchStatusToast({
      type: 'info',
      message: 'Scheduled reminder for this event has been cancelled.',
    });
    setTimeout(() => setDispatchStatusToast(null), 5000);
  };

  const handleExportRosterJson = () => {
    const rosterData = {
      eventId: event.id,
      eventTitle: event.title,
      eventDate: event.eventDate,
      startTime: event.startTime,
      endTime: event.endTime,
      location: event.location || '',
      category: event.category || 'Open Play',
      exportedAt: new Date().toISOString(),
      totalAttendees: displayAttendees.length,
      roster: displayAttendees.map((att) => ({
        name: att.name,
        dupr: att.adminDuprId || att.duprId || '',
        rate: att.adminDuprRating || att.duprRating || '',
      })),
    };

    const jsonString = JSON.stringify(rosterData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeTitle = (event.title || 'openplay').toLowerCase().replace(/[^a-z0-9]/g, '_');
    link.setAttribute('href', url);
    link.setAttribute('download', `roster_${safeTitle}_${event.eventDate || 'data'}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setDispatchStatusToast({
      type: 'success',
      message: `📄 Roster JSON file exported successfully (${displayAttendees.length} players & guests)!`,
    });
    setTimeout(() => setDispatchStatusToast(null), 5000);
  };

  return (
    <div className="animate-fade-in space-y-6 text-left">
      {/* Toast Alert for Copied Share Link / Email Dispatch */}
      {copiedShareLink && (
        <div className="p-4 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime text-xs font-bold flex items-center justify-between animate-fade-in shadow-md">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-brand-lime" />
            <span>Shareable event link copied to clipboard! ({window.location.origin}/?openplay={event.id})</span>
          </div>
        </div>
      )}

      {dispatchStatusToast && (
        <div className="fixed top-5 right-5 z-[9999] max-w-md w-[calc(100vw-2.5rem)] animate-fade-in shadow-2xl">
          <div className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between border backdrop-blur-xl shadow-2xl ${
            dispatchStatusToast.type === 'error'
              ? 'bg-slate-900/95 border-red-500/50 text-red-300'
              : dispatchStatusToast.type === 'info'
              ? 'bg-slate-900/95 border-blue-500/50 text-blue-300'
              : 'bg-slate-900/95 border-brand-lime/60 text-brand-lime'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              {dispatchStatusToast.type === 'info' ? (
                <Loader2 className="w-5 h-5 animate-spin text-blue-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-brand-lime shrink-0" />
              )}
              <span className="leading-snug text-white font-medium">{dispatchStatusToast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setDispatchStatusToast(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ml-2 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active Scheduled Reminder Indicator Banner */}
      {activeScheduledJob && activeScheduledJob.status === 'pending' && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center justify-between animate-fade-in shadow-md">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4.5 h-4.5 text-amber-400 animate-pulse" />
            <div>
              <span className="font-extrabold text-amber-300 uppercase tracking-wider block text-[11px]">Automated Game Reminder Active</span>
              <span className="text-slate-200 font-medium">
                Email notification set for <strong className="text-amber-400 font-bold">{activeScheduledJob.targetSendTimeFormatted}</strong> ({activeScheduledJob.leadTimeMinutes} mins before session start) for {activeScheduledJob.recipientsCount} participant(s).
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleConfirmSendReminders('now')}
              className="px-3 py-1.5 rounded-xl bg-amber-500 text-dark-bg hover:bg-amber-400 font-extrabold text-[11px] transition-all cursor-pointer shadow-sm"
            >
              Send Now
            </button>
            <button
              type="button"
              onClick={handleCancelScheduledReminder}
              className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 hover:text-white font-extrabold text-[11px] transition-all cursor-pointer"
            >
              Cancel Schedule
            </button>
          </div>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-dark-border">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-slate-300 hover:text-white transition-all text-xs font-black uppercase tracking-wider cursor-pointer bg-slate-900 border border-slate-700 hover:border-brand-lime px-4 py-2.5 rounded-2xl shadow-md hover:scale-[1.01]"
        >
          <ArrowLeft className="w-4 h-4 text-brand-lime" /> Back to Sessions
        </button>

        <div className="flex items-center gap-2 ml-auto">
          {event.isDupr && (
            <span className="px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
              ⚡ DUPR RATED
            </span>
          )}
          {event.status === 'draft' ? (
            <button
              type="button"
              onClick={() => onToggleStatus && onToggleStatus(event)}
              className="px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Click to Publish Event Live"
            >
              <EyeOff className="w-4 h-4 text-amber-400" />
              <h2 className="text-xs md:text-sm font-black uppercase tracking-wider text-amber-300 inline">DRAFT</h2>
            </button>
          ) : event.status === 'completed' ? (
            <span className="px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
              🏁 CONCLUDED
            </span>
          ) : isEventExpired || event.status === 'expired' ? (
            <span className="px-4 py-1.5 rounded-full bg-slate-800/80 border border-slate-700 text-slate-400 text-xs font-black uppercase tracking-wider">
              ⏰ EXPIRED
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onToggleStatus && onToggleStatus(event)}
              className="px-4 py-1.5 rounded-full bg-brand-lime/20 border border-brand-lime/40 text-brand-lime hover:bg-brand-lime/30 transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Click to Switch to Draft Mode"
            >
              <Globe className="w-4 h-4 text-brand-lime" />
              <h2 className="text-xs md:text-sm font-black uppercase tracking-wider text-brand-lime inline">LIVE</h2>
            </button>
          )}
        </div>
      </div>

      {/* KPI Stat Cards Grid: 2x2 on mobile, 4 columns on large screens */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Stat 1: Gross Revenue */}
        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Gross Revenue</span>
            <DollarSign className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-lime shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-mono font-black text-brand-lime truncate">
            ₱{totalGrossRevenue.toLocaleString()}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
            From {approvedHeadcount} confirmed {approvedHeadcount === 1 ? 'player' : 'players'}
          </div>
        </div>

        {/* Stat 2: Total Headcount */}
        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Headcount</span>
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400 shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-black text-white truncate">
            {totalHeadcount} <span className="text-[10px] sm:text-xs text-slate-500 font-bold">/ {maxCapacity} Max</span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
            👤 {primaryCount} Pri • 👥 {guestCount} Guests
          </div>
        </div>

        {/* Stat 3: Attendance Tracking */}
        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Attendance</span>
            <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-lime shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-black text-brand-lime truncate">
            {attendedCount} <span className="text-[10px] sm:text-xs text-slate-400 font-bold">({attendancePercent}%)</span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
            {totalHeadcount - attendedCount} remaining to check in
          </div>
        </div>

        {/* Stat 4: Payment Verification */}
        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Payment Status</span>
            <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-emerald shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-black text-brand-emerald truncate">
            {approvedHeadcount} <span className="text-[10px] sm:text-xs text-slate-400 font-bold">Approved</span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
            {pendingHeadcount > 0 ? (
              <span className="text-yellow-400 font-bold">⏳ {pendingHeadcount} Pending</span>
            ) : (
              <span>All payments verified</span>
            )}
          </div>
        </div>
      </div>

      {/* Hero Session Summary & Poster Section (Mobile: Overview on top, Poster below; Desktop: side-by-side) */}
      <div className="glass-panel border border-slate-800 rounded-3xl p-5 md:p-6 shadow-2xl relative overflow-hidden flex flex-col md:flex-row gap-6 items-start">
        {/* Poster Image Preview: order-2 on mobile (below overview), order-1 on desktop */}
        <div
          onClick={() => {
            if (event.posterImageUrl) setIsPosterModalOpen(true);
          }}
          className={`order-2 md:order-1 w-full md:w-72 lg:w-80 flex-shrink-0 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden relative group shadow-lg ${
            event.posterImageUrl ? 'cursor-pointer' : ''
          }`}
          title={event.posterImageUrl ? 'Click to view full poster image' : ''}
        >
          <div className="w-full aspect-[16/10] sm:aspect-[4/3] md:aspect-[3/4] max-h-[380px] bg-slate-950 flex items-center justify-center relative">
            {event.posterImageUrl ? (
              <>
                <img
                  src={event.posterImageUrl}
                  alt={event.title}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = 'https://images.unsplash.com/photo-1599474924187-334a4ae5bd3c?auto=format&fit=crop&w=800&q=80'; }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700 backdrop-blur-md flex items-center gap-2 text-white font-extrabold text-xs shadow-xl">
                    <Maximize2 className="w-4 h-4 text-brand-lime" />
                    <span>View Full Poster</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-900 to-slate-950">
                <Trophy className="w-12 h-12 text-brand-lime/40 mb-2" />
                <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Open Play Event Poster</span>
              </div>
            )}

            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 flex-wrap pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-slate-700 text-brand-lime text-xs font-black uppercase tracking-wider shadow-sm">
                {event.category || 'Open Play'}
              </span>
              {event.skillLevel && (
                <span className="px-3 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-slate-700 text-slate-300 text-xs font-extrabold shadow-sm">
                  {event.skillLevel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Detailed Overview Metadata: order-1 on mobile, order-2 on desktop */}
        <div className="order-1 md:order-2 flex-1 min-w-0 w-full space-y-4 flex flex-col justify-between self-stretch">
          <div className="space-y-4 min-w-0">
            {/* Header: Title & Entry Fee Box */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 pb-3 border-b border-slate-800/80 min-w-0">
              <div className="min-w-0 flex-1">
                {/* Facility / Venue Branding Badge */}
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 mb-2.5 shadow-sm">
                  {companyLogo ? (
                    <img src={companyLogo} alt={companyName} className="w-5 h-5 rounded-md object-cover border border-brand-lime/30 flex-shrink-0" />
                  ) : (
                    <div className="w-5 h-5 rounded-md bg-brand-lime/10 border border-brand-lime/30 flex items-center justify-center text-brand-lime flex-shrink-0">
                      <Building2 className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <span className="text-xs font-bold text-white truncate max-w-[200px] sm:max-w-xs">{companyName}</span>
                </div>

                <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white leading-tight break-words">
                  {event.title}
                </h2>
                <div className="flex items-center gap-2 mt-2 flex-wrap text-xs sm:text-sm">
                  <span className="font-semibold text-slate-300">
                    Category: <strong className="text-brand-lime font-mono font-bold">{event.category || 'Open Play'}</strong>
                  </span>
                  {event.isRecurring && event.recurrencePattern && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-300 bg-purple-950/50 border border-purple-800/60 px-2.5 py-0.5 rounded-xl">
                      <Repeat className="w-3.5 h-3.5 text-purple-400" />
                      <span>{event.recurrencePattern}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="self-start sm:self-auto shrink-0 bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-2 sm:px-5 sm:py-2.5 text-left sm:text-right shadow-md">
                <span className="text-[10px] sm:text-xs text-slate-400 font-semibold uppercase tracking-wider block">Entry Fee</span>
                <span className="text-lg sm:text-xl md:text-2xl font-mono font-bold text-brand-lime">
                  {feePerPlayer > 0 ? `₱${feePerPlayer}` : 'FREE'}
                </span>
              </div>
            </div>

            {/* Open Minimalist Metadata Section */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3.5 sm:gap-y-4 gap-x-6 text-sm text-slate-200 min-w-0 py-1">
              {/* Date & Time */}
              <div className="flex items-start gap-3 border-l-2 border-brand-lime/60 pl-3.5 py-0.5 min-w-0">
                <Calendar className="w-5 h-5 text-brand-lime flex-shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Date & Schedule</div>
                  <div className="font-normal text-white text-base md:text-[17px] break-words mt-0.5 space-y-0.5">
                    <div>{formatEventDateLong(event.eventDate)}</div>
                    <div className="text-brand-lime font-mono text-sm md:text-base font-normal">
                      {formatTime12h(event.startTime)} - {formatTime12h(event.endTime)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Venue Location */}
              {event.location && (
                <div className="flex items-start gap-3 border-l-2 border-brand-emerald/60 pl-3.5 py-0.5 min-w-0">
                  <MapPin className="w-5 h-5 text-brand-emerald flex-shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Venue Location</div>
                    <div className="font-normal text-white text-base md:text-[17px] break-words leading-snug mt-0.5">
                      {event.location}
                    </div>
                  </div>
                </div>
              )}

              {/* Assigned Courts */}
              {event.courtNames && event.courtNames.length > 0 && (
                <div className="flex items-start gap-3 border-l-2 border-brand-lime/60 pl-3.5 py-0.5 min-w-0">
                  <Building2 className="w-5 h-5 text-brand-lime flex-shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Assigned Courts</div>
                    <div className="font-normal text-white text-base md:text-[17px] break-words mt-0.5">
                      {event.courtNames.length} {event.courtNames.length === 1 ? 'Court' : 'Courts'}: {event.courtNames.join(', ')}
                    </div>
                  </div>
                </div>
              )}

              {/* Capacity & Skill Level */}
              <div className="flex items-start gap-3 border-l-2 border-blue-500/60 pl-3.5 py-0.5 min-w-0">
                <Users className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Capacity & Skill Level</div>
                  <div className="font-normal text-white text-base md:text-[17px] break-words mt-0.5">
                    {maxCapacity} Max Players • {event.skillLevel || 'All Skill Levels'}
                  </div>
                </div>
              </div>

              {/* Host Contact */}
              {event.hostPhone && (
                <div className="flex items-start gap-3 border-l-2 border-cyan-500/60 pl-3.5 py-0.5 min-w-0">
                  <Phone className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Host Contact</div>
                    <div className="font-normal text-white text-base md:text-[17px] break-words mt-0.5">
                      {event.hostPhone}
                    </div>
                  </div>
                </div>
              )}

              {/* GCash Payment Info */}
              {(event.gcashName || event.gcashNumber) && (
                <div className="flex items-start gap-3 border-l-2 border-brand-emerald/60 pl-3.5 py-0.5 min-w-0">
                  <CreditCard className="w-5 h-5 text-brand-emerald flex-shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">GCash Account</div>
                    <div className="font-normal text-white text-base md:text-[17px] break-words mt-0.5">
                      {event.gcashName ? `${event.gcashName} (` : ''}{event.gcashNumber}{event.gcashName ? ')' : ''}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Alert Trigger Card for Session Rules, Format & Description */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-slate-950 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md mt-2">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime flex items-center justify-center shrink-0">
                  <BookOpen className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-white uppercase tracking-wider">Session Guide & Venue Rules</h4>
                  <p className="text-[11px] text-slate-400">Description, play format, court rotation & house rules</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsRulesModalOpen(true)}
                className="w-full sm:w-auto px-3.5 py-2 min-h-[40px] rounded-xl bg-brand-lime/15 hover:bg-brand-lime/25 border border-brand-lime/40 text-brand-lime text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm hover:scale-[1.01] active:scale-[0.98] shrink-0 touch-manipulation"
              >
                <Eye className="w-4 h-4 text-brand-lime" />
                <span>View Rules & Play Format</span>
              </button>
            </div>
          </div>

          {/* Action Toolbar: 2-Tier Layout (Primary Ops on Top, Collapsible More Actions) */}
          <div className="space-y-3 pt-3 border-t border-slate-800 w-full mt-auto">
            {/* Tier 1: Primary Operational Actions Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 w-full">
              {onOpenMatchManagement && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenMatchManagement(event, 'matrix')}
                    className="w-full py-2.5 px-4 min-h-[44px] rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-purple-500/25 transition-all hover:scale-[1.01] active:scale-[0.98] touch-manipulation"
                    title="Create, auto-generate, assign courts, edit and score open play matches"
                  >
                    <Trophy className="w-4 h-4 text-brand-lime shrink-0" />
                    <span className="truncate">Matches / Court Matrix</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMatchManagement(event, 'leaderboard')}
                    className="w-full py-2.5 px-4 min-h-[44px] rounded-2xl bg-amber-400 hover:bg-amber-300 text-dark-bg font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-400/20 transition-all hover:scale-[1.01] active:scale-[0.98] touch-manipulation"
                    title="View participant leaderboard, win rates, and standings"
                  >
                    <Trophy className="w-4 h-4 text-dark-bg shrink-0" />
                    <span className="truncate">Standings & Leaderboard</span>
                  </button>
                </>
              )}

              {!isSuperAdmin && onOpenManualBookingModal && (
                <button
                  type="button"
                  disabled={isAddPlayerDisabled}
                  onClick={() => onOpenManualBookingModal(event)}
                  className={`w-full py-2.5 px-4 min-h-[44px] rounded-2xl transition-all text-xs font-black flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] touch-manipulation ${
                    isAddPlayerDisabled
                      ? 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed shadow-none'
                      : 'bg-brand-lime hover:bg-[#a6e224] text-dark-bg cursor-pointer shadow-brand-lime/20'
                  }`}
                  title={
                    isEventExpired || event.status === 'expired' || event.status === 'completed'
                      ? "Cannot add player to an expired or concluded event session"
                      : isFull
                        ? "This Open Play session is fully booked"
                        : "Manually add walk-in or cash player registration"
                  }
                >
                  <UserPlus className={`w-4 h-4 shrink-0 ${isAddPlayerDisabled ? 'text-slate-500' : 'text-dark-bg'}`} />
                  <span className="truncate">+ Add Player (Manual)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsReminderModalOpen(true)}
                className="w-full py-2.5 px-4 min-h-[44px] rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500 hover:text-dark-bg transition-all text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.98] touch-manipulation"
                title="Send flexible game start email reminder to all rostered participants"
              >
                <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">Game Reminder</span>
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 font-mono text-[10px] shrink-0">
                  {allAttendees.filter((a) => a.email && a.email.includes('@') && !a.email.toLowerCase().startsWith('shared (')).length}
                </span>
              </button>
            </div>

            {/* Tier 2: Secondary Utility Actions (Collapsible on Mobile, Clean row on Desktop) */}
            <div className="pt-1">
              {/* Mobile Toggle Button */}
              <button
                type="button"
                onClick={() => setIsMoreActionsOpen(!isMoreActionsOpen)}
                className="w-full py-2 px-3.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all sm:hidden min-h-[40px] touch-manipulation"
              >
                <div className="flex items-center gap-2">
                  <MoreHorizontal className="w-4 h-4 text-brand-lime" />
                  <span>More Event Actions (9)</span>
                </div>
                {isMoreActionsOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {/* Utility Buttons Container (hidden on mobile unless toggled open; always visible on >=sm) */}
              <div className={`${isMoreActionsOpen ? 'flex' : 'hidden'} sm:flex items-center gap-2 flex-wrap pt-2 sm:pt-0 text-xs`}>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-800 hover:border-brand-lime text-slate-300 hover:text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                >
                  <Share2 className="w-4 h-4 text-brand-lime" />
                  <span>Copy Link</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenPublicPage}
                  className="py-2 px-3.5 min-h-[40px] rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime hover:bg-brand-lime hover:text-dark-bg transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                  title="Open public registration page in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Public Page</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenQrModal(event)}
                  className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-800 hover:border-brand-lime text-slate-300 hover:text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                >
                  <QrCode className="w-4 h-4 text-brand-lime" />
                  <span>QR Code</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenJsonModal(event)}
                  className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-800 hover:border-brand-lime text-slate-300 hover:text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                >
                  <FileCode className="w-4 h-4 text-brand-lime" />
                  <span>JSON</span>
                </button>

                {onExportRoster && (
                  <button
                    type="button"
                    onClick={() => onExportRoster(event)}
                    className="py-2 px-3.5 min-h-[40px] rounded-xl bg-brand-emerald/10 border border-brand-emerald/30 text-brand-emerald hover:bg-brand-emerald hover:text-dark-bg transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export CSV</span>
                  </button>
                )}

                {isSuperAdmin && (
                  <div className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-700/80 text-slate-400 text-xs font-bold flex items-center gap-1.5 shadow-sm">
                    <Eye className="w-4 h-4 text-brand-lime" />
                    <span>Super Admin Monitoring (Read-Only)</span>
                  </div>
                )}

                {!isSuperAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenEditModal(event)}
                      className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                    >
                      <Edit2 className="w-4 h-4" />
                      <span>Edit</span>
                    </button>

                    {onDuplicateEvent && (
                      <button
                        type="button"
                        onClick={() => onDuplicateEvent(event)}
                        className="py-2 px-3.5 min-h-[40px] rounded-xl bg-purple-950/40 border border-purple-800/50 text-purple-300 hover:bg-purple-900 transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                        title="Duplicate Session"
                      >
                        <Copy className="w-4 h-4" />
                        <span>Duplicate</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsCancelModalOpen(true)}
                      className="py-2 px-3.5 min-h-[40px] rounded-xl bg-red-950/40 border border-red-800/60 text-red-300 hover:bg-red-900/60 transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                      title="Cancel Session & Notify Registered Roster"
                    >
                      <Ban className="w-4 h-4 text-red-400" />
                      <span>Cancel Event</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteEvent(event.id)}
                      className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-950 border border-slate-800 text-slate-500 hover:text-red-400 hover:border-red-900 transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm touch-manipulation"
                      title="Delete Session"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Rules & Guidelines Posters Management Card (Up to 3 Posters) */}
      <div className="glass-panel border border-slate-800 rounded-3xl p-5 md:p-6 shadow-xl bg-slate-950/60">
        <OpenPlayRulesPostersManager
          posters={rulesPosters}
          onChange={handleRulesPostersChange}
          maxPosters={3}
          isSaving={isSavingRulesPosters}
          onPreviewPoster={(url) => setActiveLightboxPosterUrl(url)}
          compact
        />
      </div>

      {/* Event Cancellation Modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-xl w-full shadow-2xl text-left space-y-5 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-red-500/20 border border-red-500/30 text-red-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white leading-tight">Cancel Open Play Session</h3>
                  <p className="text-xs text-slate-400">Notify registered participants & process refund guidance</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDispatchingEmails && setIsCancelModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
                disabled={isDispatchingEmails}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Session Info Badge */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-1 text-xs">
              <div className="font-extrabold text-white text-sm">{event.title}</div>
              <div className="text-slate-400">
                📅 {formatEventDateLong(event.eventDate)} ({formatTime12h(event.startTime)} - {formatTime12h(event.endTime)})
              </div>
              <div className="text-brand-lime font-mono font-bold pt-1 flex items-center gap-2">
                <Mail className="w-4 h-4 text-brand-lime" />
                <span>
                  {allAttendees.filter((a) => a.email && a.email.includes('@') && !a.email.toLowerCase().startsWith('shared (')).length} Recipient(s) ({allAttendees.length} Total Headcount)
                </span>
              </div>
            </div>

            {/* Cancellation Reason Dropdown & Custom Input */}
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 font-extrabold uppercase tracking-wider mb-1.5">
                  Select Reason for Cancellation
                </label>
                <select
                  value={cancelPresetReason}
                  onChange={(e) => setCancelPresetReason(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-brand-lime font-semibold"
                  disabled={isDispatchingEmails}
                >
                  <option value="Inclement Weather / Rainout">🌧️ Inclement Weather / Rainout</option>
                  <option value="Court Facility Maintenance">🛠️ Court Facility Maintenance</option>
                  <option value="Host / Organizer Unavailability">👤 Host / Organizer Unavailability</option>
                  <option value="Minimum Registration Headcount Not Met">👥 Minimum Headcount Not Met</option>
                  <option value="Emergency Facility Closure">🚨 Emergency Facility Closure</option>
                  <option value="Custom Note / Other">✏️ Custom Reason / Other</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-extrabold uppercase tracking-wider mb-1.5">
                  Additional Message to Players (Optional)
                </label>
                <textarea
                  rows={3}
                  value={cancelCustomNote}
                  onChange={(e) => setCancelCustomNote(e.target.value)}
                  placeholder="e.g. Heavy thunderstorms predicted. We apologize for the inconvenience and will reschedule next week."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-lime font-semibold text-xs leading-relaxed"
                  disabled={isDispatchingEmails}
                />
              </div>

              <div>
                <label className="block text-slate-300 font-extrabold uppercase tracking-wider mb-1.5">
                  Refund & Payment Notice (Optional)
                </label>
                <input
                  type="text"
                  value={customRefundNotice}
                  onChange={(e) => setCustomRefundNotice(e.target.value)}
                  placeholder="e.g. Full GCash refunds are being processed to your original GCash number within 24 hours."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-lime font-semibold text-xs"
                  disabled={isDispatchingEmails}
                />
              </div>

              {/* Send Email Checkbox */}
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition-all">
                <input
                  type="checkbox"
                  checked={sendEmailNotification}
                  onChange={(e) => setSendEmailNotification(e.target.checked)}
                  className="w-4 h-4 rounded accent-brand-lime cursor-pointer mt-0.5"
                  disabled={isDispatchingEmails}
                />
                <div className="text-xs">
                  <span className="font-extrabold text-white block">Dispatch Cancellation Email to Roster</span>
                  <span className="text-slate-400">Automatically send an HTML cancellation email to all primary registered players & invited guests.</span>
                </div>
              </label>
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-black transition-all cursor-pointer"
                disabled={isDispatchingEmails}
              >
                Keep Session Active
              </button>

              <button
                type="button"
                onClick={handleConfirmCancellation}
                disabled={isDispatchingEmails}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-red-900/40 transition-all cursor-pointer disabled:opacity-50"
              >
                {isDispatchingEmails ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Sending Emails...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-white" />
                    <span>Confirm & Send Notifications</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Roster Controls & View Switcher Bar */}
      <div className="glass-panel border border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xl space-y-4">
        {/* Roster Section Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-lime" /> Registered Player & Guest Roster
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Review primary players and guests, mark present check-ins, and inspect GCash references.
            </p>
          </div>
          <div className="text-xs text-slate-400 font-semibold self-start sm:self-auto shrink-0 bg-slate-900/80 px-3 py-1.5 rounded-xl border border-slate-800">
            <span>{attendedCount} / {totalHeadcount} Present</span>
          </div>
        </div>

        {/* 1. Full-Width Search Input on Top */}
        <div className="relative w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={rosterSearchQuery}
            onChange={(e) => setRosterSearchQuery(e.target.value)}
            placeholder="Search attendee by name, email, phone, or GCash ref..."
            className="w-full min-h-[44px] pl-10 pr-10 py-2.5 bg-slate-900/90 border border-slate-800 focus:border-brand-lime/50 rounded-2xl text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
          />
          {rosterSearchQuery && (
            <button
              type="button"
              onClick={() => setRosterSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 2. Horizontally Scrollable Role Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth pb-1 flex-nowrap w-full">
          <button
            type="button"
            onClick={() => setRosterFilterRole('all')}
            className={`px-3.5 py-2 min-h-[38px] rounded-xl font-extrabold text-xs transition-all cursor-pointer shrink-0 touch-manipulation active:scale-[0.98] ${
              rosterFilterRole === 'all'
                ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900/80 border border-slate-800'
            }`}
          >
            All ({allAttendees.length})
          </button>
          <button
            type="button"
            onClick={() => setRosterFilterRole('primary')}
            className={`px-3.5 py-2 min-h-[38px] rounded-xl font-extrabold text-xs transition-all cursor-pointer shrink-0 touch-manipulation active:scale-[0.98] ${
              rosterFilterRole === 'primary'
                ? 'bg-brand-lime/20 text-brand-lime border border-brand-lime/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900/80 border border-slate-800'
            }`}
          >
            Primary ({primaryCount})
          </button>
          <button
            type="button"
            onClick={() => setRosterFilterRole('guest')}
            className={`px-3.5 py-2 min-h-[38px] rounded-xl font-extrabold text-xs transition-all cursor-pointer shrink-0 touch-manipulation active:scale-[0.98] ${
              rosterFilterRole === 'guest'
                ? 'bg-purple-950/40 text-purple-300 border border-purple-800/50 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 bg-slate-900/80 border border-slate-800'
            }`}
          >
            Guests ({guestCount})
          </button>
          <button
            type="button"
            onClick={() => setRosterFilterRole('waitlist')}
            className={`px-3.5 py-2 min-h-[38px] rounded-xl font-extrabold text-xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0 touch-manipulation active:scale-[0.98] ${
              rosterFilterRole === 'waitlist'
                ? 'bg-amber-400 text-dark-bg border border-amber-400/50 shadow-sm font-black'
                : 'text-amber-400 hover:text-amber-300 bg-slate-900/80 border border-slate-800'
            }`}
          >
            <Hourglass className="w-3.5 h-3.5" />
            <span>Waitlist ({waitlistAttendees.length})</span>
          </button>
        </div>

        {/* 3. View Switcher & Bulk Attendance Controls Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-800/60">
          {/* View Switcher Pills */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900 border border-slate-800 shrink-0 self-start sm:self-auto overflow-x-auto no-scrollbar max-w-full">
            <button
              onClick={() => setRosterViewMode('cards')}
              className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer touch-manipulation shrink-0 ${
                rosterViewMode === 'cards'
                  ? 'bg-brand-lime text-dark-bg font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards View</span>
            </button>
            <button
              onClick={() => setRosterViewMode('list')}
              className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer touch-manipulation shrink-0 ${
                rosterViewMode === 'list'
                  ? 'bg-brand-lime text-dark-bg font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Attendance List</span>
            </button>
            <button
              onClick={() => setRosterViewMode('table')}
              className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer touch-manipulation shrink-0 ${
                rosterViewMode === 'table'
                  ? 'bg-brand-lime text-dark-bg font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Bookings Table</span>
            </button>
          </div>

          {/* Bulk Attendance Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => markAllAttendeesPresent(filteredAttendees.map((a) => a.id))}
              className="px-3 py-1.5 min-h-[36px] rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime hover:bg-brand-lime hover:text-dark-bg transition-all font-extrabold text-xs cursor-pointer shadow-sm flex items-center gap-1.5 touch-manipulation"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Mark All Present ({filteredAttendees.length})</span>
            </button>
            <button
              type="button"
              onClick={() => clearAttendeesAttendance(filteredAttendees.map((a) => a.id))}
              className="px-3 py-1.5 min-h-[36px] rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-all font-bold text-xs cursor-pointer shadow-sm touch-manipulation"
            >
              <span>Clear Marks</span>
            </button>
            <button
              type="button"
              onClick={handleExportRosterJson}
              className="px-3 py-1.5 min-h-[36px] rounded-xl bg-purple-950/40 border border-purple-800/50 text-purple-300 hover:bg-purple-900 hover:text-white transition-all font-extrabold text-xs cursor-pointer shadow-sm flex items-center gap-1.5 touch-manipulation"
              title="Export roster player name, DUPR ID, and rating in JSON format"
            >
              <FileCode className="w-3.5 h-3.5 text-purple-400" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Attendee Views Display */}
        {rosterViewMode === 'cards' && (
          filteredAttendees.length === 0 ? (
            <div className="glass-panel p-12 text-center border border-slate-800 rounded-3xl text-slate-500">
              <AlertCircle className="w-8 h-8 mx-auto text-slate-600 mb-2" />
              <p className="font-bold text-white text-sm">No players registered yet matching filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {filteredAttendees.map((att, idx) => {
                const isWaitlisted = att.status === 'waitlisted' || att.paymentStatus === 'waitlisted';
                const isPending = att.paymentStatus === 'pending_verification' || att.status === 'pending';
                const isApproved = !isPending && (att.status === 'approved' || att.paymentStatus === 'paid');

                return (
                  <div
                    key={att.id}
                    className={`glass-panel border rounded-2xl p-4 space-y-3 relative transition-all shadow-md flex flex-col justify-between ${
                      isWaitlisted
                        ? 'border-amber-500/40 bg-slate-900/90 ring-1 ring-amber-500/20'
                        : attendanceMap[att.id]
                        ? 'border-brand-lime/50 bg-slate-900/90 ring-1 ring-brand-lime/30'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black font-mono ${
                          isWaitlisted ? 'bg-amber-400 text-dark-bg' : 'bg-slate-800 text-slate-300'
                        }`}>
                          #{idx + 1}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider ${
                          isWaitlisted
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : att.type === 'primary'
                            ? 'bg-brand-lime/20 text-brand-lime border border-brand-lime/40'
                            : 'bg-purple-950/40 text-purple-300 border border-purple-800/50'
                        }`}>
                          {isWaitlisted ? `Queue Position #${idx + 1}` : att.type === 'primary' ? 'Primary Player' : `Guest #${att.guestIndex}`}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ml-auto ${
                          isWaitlisted
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : isApproved
                            ? 'bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/30'
                            : isPending
                            ? 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/30'
                            : 'bg-red-500/10 text-red-400 border border-red-500/30'
                        }`}>
                          {isWaitlisted ? '⏳ Waitlisted' : isApproved ? '✓ Paid' : isPending ? '⏳ Pending' : '✕ Failed'}
                        </span>
                        {att.type === 'guest' && (
                          <button
                            type="button"
                            onClick={() => setGuestToDelete(att)}
                            className="p-1 rounded-lg bg-red-500/10 hover:bg-red-500/30 text-red-400 border border-red-500/30 transition-all cursor-pointer flex-shrink-0"
                            title="Delete Guest from Roster"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-11 h-11 rounded-full border border-slate-700/80 bg-slate-900 overflow-hidden flex-shrink-0 shadow-md ring-2 ring-slate-800/60">
                          <img
                            src={att.photoUrl || `https://robohash.org/${encodeURIComponent(att.name)}?set=set4`}
                            alt={att.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(att.name)}&background=b5f529&color=0f172a&bold=true`;
                            }}
                          />
                        </div>
                        <div className="min-w-0 flex-1 text-left">
                          <div className="font-normal text-base md:text-lg text-white truncate">{att.name}</div>
                          {att.hostName && (
                            <div className="text-xs text-purple-300 font-normal truncate">
                              Host: <span className="text-white font-normal">{att.hostName}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-sm text-slate-300 truncate mt-1 flex items-center gap-1.5 font-normal">
                        <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" /> {att.email}
                      </div>
                      {att.phone && (
                        <div className="text-sm text-slate-300 truncate mt-0.5 flex items-center gap-1.5 font-normal">
                          <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" /> {att.phone}
                        </div>
                      )}

                      {/* DUPR ID Display & Inline Edit */}
                      <div className="mt-2.5 pt-2 border-t border-slate-800/80 text-xs">
                        {editingDuprIdFor === att.id ? (
                          <div className="flex items-center gap-1.5 w-full">
                            <input
                              type="text"
                              placeholder="e.g. RGDK2E..."
                              value={tempDuprInput}
                              onChange={(e) => setTempDuprInput(e.target.value)}
                              className="w-full bg-slate-950 border border-amber-500/60 rounded-lg px-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 uppercase font-mono"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={isSavingDupr}
                              onClick={() => handleSaveAdminDuprId(att.registrationId, tempDuprInput, att.type, att.guestIndex)}
                              className="p-1.5 rounded-lg bg-amber-500 text-dark-bg font-extrabold hover:bg-amber-400 transition-all cursor-pointer flex-shrink-0"
                              title="Save Temp DUPR ID"
                            >
                              {isSavingDupr ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setEditingDuprIdFor(null); setTempDuprInput(''); }}
                              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer flex-shrink-0"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between w-full gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] font-black uppercase text-amber-400 flex items-center gap-1 flex-shrink-0">
                                ⚡ DUPR:
                              </span>
                              {att.adminDuprId ? (
                                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono font-bold text-[11px] truncate" title={`Admin Temp DUPR ID: ${att.adminDuprId}`}>
                                  {att.adminDuprId} <span className="text-[9px] text-amber-400 font-normal ml-0.5">(Temp)</span>
                                </span>
                              ) : att.duprId ? (
                                <span className="px-2 py-0.5 rounded-md bg-brand-lime/10 border border-brand-lime/30 text-brand-lime font-mono font-bold text-[11px] truncate">
                                  {att.duprId}
                                </span>
                              ) : (
                                <span className="text-slate-500 text-xs italic">Not set</span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingDuprIdFor(att.id);
                                setTempDuprInput(att.adminDuprId || att.duprId || '');
                              }}
                              className="text-[10px] text-brand-lime hover:underline font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer flex-shrink-0 ml-1"
                              title="Set temporary DUPR ID (Admin perspective)"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{att.adminDuprId || att.duprId ? 'Edit' : '+ Add Temp ID'}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* DUPR Rating Display & Inline Edit */}
                      <div className="mt-1.5 pt-1.5 border-t border-slate-800/60 text-xs">
                        {editingDuprRatingFor === att.id ? (
                          <div className="flex items-center gap-1.5 w-full">
                            <input
                              type="text"
                              placeholder="Rate e.g. 3.5..."
                              value={tempDuprRatingInput}
                              onChange={(e) => setTempDuprRatingInput(e.target.value)}
                              className="w-full bg-slate-950 border border-amber-500/60 rounded-lg px-2 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={isSavingDuprRating}
                              onClick={() => handleSaveAdminDuprRating(att.registrationId, tempDuprRatingInput, att.type, att.guestIndex)}
                              className="p-1.5 rounded-lg bg-amber-500 text-dark-bg font-extrabold hover:bg-amber-400 transition-all cursor-pointer flex-shrink-0"
                              title="Save Temp DUPR Rate"
                            >
                              {isSavingDuprRating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setEditingDuprRatingFor(null); setTempDuprRatingInput(''); }}
                              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer flex-shrink-0"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between w-full gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] font-black uppercase text-amber-400 flex items-center gap-1 flex-shrink-0">
                                ⭐ RATE:
                              </span>
                              {att.adminDuprRating ? (
                                <span className="inline-flex items-center gap-1">
                                  <DuprRatingBadge rating={att.adminDuprRating} />
                                  <span className="text-[9px] text-amber-400 font-normal">(Temp)</span>
                                </span>
                              ) : att.duprRating ? (
                                <DuprRatingBadge rating={att.duprRating} />
                              ) : (
                                <span className="text-slate-500 text-xs italic">Not set</span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingDuprRatingFor(att.id);
                                setTempDuprRatingInput(att.adminDuprRating || att.duprRating || '');
                              }}
                              className="text-[10px] text-brand-lime hover:underline font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer flex-shrink-0 ml-1"
                              title="Set temporary DUPR Rate (Admin perspective)"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{att.adminDuprRating || att.duprRating ? 'Edit' : '+ Add Temp Rate'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 text-[11px] space-y-2">
                      {isWaitlisted ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handlePromoteWaitlistedPlayer(att.registrationId)}
                            disabled={actionLoadingId === att.registrationId}
                            className="flex-1 py-2 px-3 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                          >
                            {actionLoadingId === att.registrationId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                            <span>Promote to Roster</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveWaitlistedPlayer(att.registrationId)}
                            disabled={actionLoadingId === att.registrationId}
                            className="py-2 px-3 rounded-xl bg-slate-900 border border-red-500/40 text-red-400 hover:bg-red-500/20 font-extrabold text-xs uppercase transition-all flex items-center justify-center gap-1 cursor-pointer"
                            title="Remove from waitlist"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 w-full">
                          <button
                            type="button"
                            onClick={() => toggleAttendance(att.id)}
                            className={`flex-1 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md ${
                              getAttendanceStatus(att.id) === 'present'
                                ? 'bg-brand-lime text-dark-bg hover:bg-[#a6e224] ring-2 ring-brand-lime/40'
                                : getAttendanceStatus(att.id) === 'absent'
                                ? 'bg-red-500/20 border border-red-500/50 text-red-300 hover:bg-red-500 hover:text-white'
                                : 'bg-slate-900 border border-slate-700 text-slate-300 hover:border-brand-lime hover:text-white'
                            }`}
                            title="Click to cycle status: MARK PRESENT -> 🟢 PRESENT -> 🔴 ABSENT"
                          >
                            {getAttendanceStatus(att.id) === 'present' ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-dark-bg" />
                                <span>🟢 PRESENT</span>
                                {formatCheckInTime(attendanceTimeMap[att.id]) && (
                                  <span className="ml-1 px-1.5 py-0.5 rounded-md bg-dark-bg/20 text-dark-bg font-mono text-[10px] font-black">
                                    {formatCheckInTime(attendanceTimeMap[att.id])}
                                  </span>
                                )}
                              </>
                            ) : getAttendanceStatus(att.id) === 'absent' ? (
                              <>
                                <X className="w-4 h-4 text-red-400" />
                                <span>🔴 ABSENT</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-4 h-4 text-slate-400" />
                                <span>MARK PRESENT</span>
                              </>
                            )}
                          </button>
                          {getAttendanceStatus(att.id) !== 'absent' ? (
                            <button
                              type="button"
                              onClick={() => setAttendeeAttendanceStatus(att.id, 'absent')}
                              className="px-2.5 py-2 rounded-xl bg-red-950/40 border border-red-800/60 hover:bg-red-900 text-red-300 text-[10px] font-extrabold uppercase transition-all cursor-pointer shrink-0"
                              title="Mark player as Absent / Canceled to enable replacement player adder"
                            >
                              🔴 Mark Absent
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setAttendeeAttendanceStatus(att.id, 'present')}
                              className="px-2.5 py-2 rounded-xl bg-brand-lime/20 border border-brand-lime/40 hover:bg-brand-lime hover:text-dark-bg text-brand-lime text-[10px] font-extrabold uppercase transition-all cursor-pointer shrink-0"
                              title="Mark player as Present"
                            >
                              🟢 Mark Present
                            </button>
                          )}
                        </div>
                      )}

                      {!isWaitlisted && (
                        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-800/60">
                          <button
                            type="button"
                            onClick={() => handleOpenMessengerForAttendee(att)}
                            className="w-full py-2 px-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 hover:bg-blue-500/20 text-blue-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
                            title="Send Facebook Messenger Confirmation"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                            <span>Messenger</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setMovingAttendee(att)}
                            className="w-full py-2 px-2.5 rounded-xl bg-purple-500/10 border border-purple-500/30 hover:bg-purple-500/20 text-purple-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
                            title="Move player to another published Open Play session"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                            <span>Move</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveToWaitlist(att)}
                            disabled={isMovingToWaitlist === att.id}
                            className="w-full py-2 px-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
                            title="Move player to waitlist (frees up 1 roster slot)"
                          >
                            {isMovingToWaitlist === att.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
                            ) : (
                              <Hourglass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>Waitlist</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromRoster(att)}
                            disabled={isRemovingFromRoster === att.id}
                            className="w-full py-2 px-2.5 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-red-400 font-extrabold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-[0.98]"
                            title="Remove player from roster"
                          >
                            {isRemovingFromRoster === att.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-red-400 shrink-0" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                            )}
                            <span>Remove</span>
                          </button>
                        </div>
                      )}

                      {att.gcashReferenceNumber && (
                        <div className="flex items-center justify-between text-slate-300 pt-1">
                          <span className="text-slate-500 font-bold uppercase text-[9px]">GCash Ref:</span>
                          <span className="font-mono font-bold text-brand-lime">{att.gcashReferenceNumber}</span>
                        </div>
                      )}

                      {att.receiptImageUrl && onViewReceipt && (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(att.receiptImageUrl!)}
                          className="w-full py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-brand-lime text-slate-300 hover:text-white text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-brand-lime" /> View GCash Receipt
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {rosterViewMode === 'list' && (
          <div className="space-y-3 pt-2">
            {filteredAttendees.length === 0 ? (
              <div className="py-8 text-center text-slate-500 italic">No attendees match filter.</div>
            ) : (
              filteredAttendees.map((att, idx) => {
                const isWaitlisted = att.status === 'waitlisted' || att.paymentStatus === 'waitlisted';

                return (
                <div
                  key={att.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl border transition-all text-xs gap-3 ${
                    attendanceMap[att.id] ? 'bg-slate-900/90 border-brand-lime/40' : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-slate-500 font-bold text-[11px]">#{idx + 1}</span>
                    <div className="w-10 h-10 rounded-full border border-slate-700/80 bg-slate-900 overflow-hidden flex-shrink-0 shadow-md ring-2 ring-slate-800/60">
                      <img
                        src={att.photoUrl || `https://robohash.org/${encodeURIComponent(att.name)}?set=set4`}
                        alt={att.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(att.name)}&background=b5f529&color=0f172a&bold=true`;
                        }}
                      />
                    </div>
                    <div>
                      <div className="font-normal text-white text-base md:text-lg flex items-center gap-2">
                        <span>{att.name}</span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                          att.type === 'primary' ? 'bg-brand-lime/20 text-brand-lime border border-brand-lime/30' : 'bg-purple-950/40 text-purple-300 border border-purple-800/50'
                        }`}>
                          {att.type === 'primary' ? 'Primary' : `Guest (${att.hostName})`}
                        </span>
                      </div>
                      <div className="text-slate-300 text-xs md:text-sm mt-0.5 flex flex-wrap items-center gap-2">
                        <span>{att.email} • {att.phone || 'No phone'}</span>
                        <span className="text-slate-700">|</span>
                        <span className="text-[10px] font-black uppercase text-amber-400">⚡ DUPR ID:</span>
                        {att.adminDuprId ? (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono font-bold text-[10px]">
                            {att.adminDuprId} <span className="text-[8px] text-amber-400 font-normal">(Temp)</span>
                          </span>
                        ) : att.duprId ? (
                          <span className="px-1.5 py-0.5 rounded bg-brand-lime/10 border border-brand-lime/30 text-brand-lime font-mono font-bold text-[10px]">
                            {att.duprId}
                          </span>
                        ) : (
                          <span className="text-slate-500 text-[10px] italic">Not set</span>
                        )}

                        <span className="text-slate-700">|</span>
                        <span className="text-[10px] font-black uppercase text-amber-400">⭐ RATE:</span>
                        {att.adminDuprRating ? (
                          <span className="inline-flex items-center gap-1">
                            <DuprRatingBadge rating={att.adminDuprRating} />
                            <span className="text-[8px] text-amber-400 font-normal">(Temp)</span>
                          </span>
                        ) : att.duprRating ? (
                          <DuprRatingBadge rating={att.duprRating} />
                        ) : (
                          <span className="text-slate-500 text-[10px] italic">Not set</span>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingDuprIdFor(att.id);
                            setTempDuprInput(att.adminDuprId || att.duprId || '');
                            setRosterViewMode('cards');
                          }}
                          className="text-[10px] text-brand-lime hover:underline font-bold uppercase cursor-pointer flex items-center gap-0.5 ml-1"
                          title="Edit temp DUPR info"
                        >
                          <Edit2 className="w-2.5 h-2.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => toggleAttendance(att.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                        getAttendanceStatus(att.id) === 'present'
                          ? 'bg-brand-lime text-dark-bg hover:bg-[#a6e224] ring-2 ring-brand-lime/40'
                          : getAttendanceStatus(att.id) === 'absent'
                          ? 'bg-red-500/20 border border-red-500/50 text-red-300 hover:bg-red-500 hover:text-white'
                          : 'bg-slate-900 border border-slate-700 text-slate-300 hover:border-brand-lime hover:text-white'
                      }`}
                    >
                      {getAttendanceStatus(att.id) === 'present' ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-dark-bg" />
                          <span>🟢 PRESENT</span>
                          {formatCheckInTime(attendanceTimeMap[att.id]) && (
                            <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-dark-bg/20 text-dark-bg font-mono text-[10px] font-black">
                              {formatCheckInTime(attendanceTimeMap[att.id])}
                            </span>
                          )}
                        </>
                      ) : getAttendanceStatus(att.id) === 'absent' ? (
                        <>
                          <X className="w-4 h-4 text-red-400" />
                          <span>🔴 ABSENT</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-4 h-4 text-slate-400" />
                          <span>MARK PRESENT</span>
                        </>
                      )}
                    </button>
                    {getAttendanceStatus(att.id) !== 'absent' ? (
                      <button
                        type="button"
                        onClick={() => setAttendeeAttendanceStatus(att.id, 'absent')}
                        className="px-2 py-1.5 rounded-xl bg-red-950/40 border border-red-800/60 hover:bg-red-900 text-red-300 text-[10px] font-extrabold uppercase transition-all cursor-pointer shrink-0"
                        title="Mark player as Absent / Canceled"
                      >
                        🔴 Absent
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAttendeeAttendanceStatus(att.id, 'present')}
                        className="px-2 py-1.5 rounded-xl bg-brand-lime/20 border border-brand-lime/40 hover:bg-brand-lime hover:text-dark-bg text-brand-lime text-[10px] font-extrabold uppercase transition-all cursor-pointer shrink-0"
                        title="Mark player as Present"
                      >
                        🟢 Present
                      </button>
                    )}

                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                      att.paymentStatus === 'pending_verification' || att.status === 'pending'
                        ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
                        : att.status === 'approved' || att.paymentStatus === 'paid'
                        ? 'bg-brand-emerald/10 border-brand-emerald/30 text-brand-emerald'
                        : 'bg-red-500/10 border-red-500/30 text-red-400'
                    }`}>
                      {att.paymentStatus === 'pending_verification' || att.status === 'pending' ? '⏳ Pending' : att.status === 'approved' || att.paymentStatus === 'paid' ? '✓ Confirmed' : '✕ Rejected'}
                    </span>

                    {!isWaitlisted && (
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap sm:flex-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenMessengerForAttendee(att)}
                          className="px-2.5 py-1.5 rounded-xl bg-blue-500/10 border border-blue-500/30 hover:bg-blue-500/20 text-blue-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                          title="Send Facebook Messenger Confirmation"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          <span className="hidden sm:inline">Messenger</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMovingAttendee(att)}
                          className="px-2.5 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 hover:bg-purple-500/20 text-purple-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                          title="Move player to another published Open Play session"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                          <span className="hidden sm:inline">Move</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveToWaitlist(att)}
                          disabled={isMovingToWaitlist === att.id}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                          title="Move player to waitlist (frees up 1 roster slot)"
                        >
                          {isMovingToWaitlist === att.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
                          ) : (
                            <Hourglass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span className="hidden sm:inline">Waitlist</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromRoster(att)}
                          disabled={isRemovingFromRoster === att.id}
                          className="px-2.5 py-1.5 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-red-400 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                          title="Remove player from roster"
                        >
                          {isRemovingFromRoster === att.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-red-400 shrink-0" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          )}
                          <span className="hidden sm:inline">Remove</span>
                        </button>
                      </div>
                    )}

                    {att.type === 'guest' && (
                      <button
                        type="button"
                        onClick={() => setGuestToDelete(att)}
                        className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/30 text-red-400 border border-red-500/30 transition-all cursor-pointer"
                        title="Delete Guest from Roster"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
              })
            )}
          </div>
        )}

        {rosterViewMode === 'table' && (
          <div className="glass-panel border border-slate-800 rounded-3xl overflow-hidden shadow-xl animate-fade-in pt-2">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/80 text-slate-400 text-xs font-extrabold uppercase tracking-wider">
                    <th className="py-4 px-4">#</th>
                    <th className="py-4 px-4">Attendee Name & Role</th>
                    <th className="py-4 px-4">DUPR ID & Rate</th>
                    <th className="py-4 px-4">Contact Info</th>
                    <th className="py-4 px-4">Payment & Ref</th>
                    <th className="py-4 px-4 text-center">Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-xs md:text-sm">
                  {filteredAttendees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 italic">
                        No attendees match filter.
                      </td>
                    </tr>
                  ) : (
                    filteredAttendees.map((att, idx) => {
                      const isWaitlisted = att.status === 'waitlisted' || att.paymentStatus === 'waitlisted';
                      const isPending = att.paymentStatus === 'pending_verification' || att.status === 'pending';
                      const isApproved = !isPending && (att.status === 'approved' || att.paymentStatus === 'paid');

                      return (
                        <tr key={att.id} className={`hover:bg-slate-900/40 transition-colors ${attendanceMap[att.id] ? 'bg-slate-900/60' : ''}`}>
                          <td className="py-3.5 px-4 font-mono text-slate-500 font-bold">#{idx + 1}</td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full border border-slate-700 bg-slate-900 overflow-hidden flex-shrink-0">
                                <img
                                  src={att.photoUrl || `https://robohash.org/${encodeURIComponent(att.name)}?set=set4`}
                                  alt={att.name}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(att.name)}&background=b5f529&color=0f172a&bold=true`;
                                  }}
                                />
                              </div>
                              <div>
                                <div className="font-normal text-white text-base md:text-lg flex items-center gap-2">
                                  <span>{att.name}</span>
                                  <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                                    att.type === 'primary' ? 'bg-brand-lime/20 text-brand-lime border border-brand-lime/30' : 'bg-purple-950/40 text-purple-300 border border-purple-800/50'
                                  }`}>
                                    {att.type === 'primary' ? 'Primary' : `Guest (${att.hostName})`}
                                  </span>
                                </div>
                                {att.hostName && <div className="text-xs text-purple-300 font-normal">Host: <span className="text-white font-normal">{att.hostName}</span></div>}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[9px] text-amber-400 font-bold">ID:</span>
                                {att.adminDuprId ? (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[11px]">
                                    {att.adminDuprId} <span className="text-[8px] text-amber-400 font-normal">(Temp)</span>
                                  </span>
                                ) : att.duprId ? (
                                  <span className="px-1.5 py-0.5 rounded bg-brand-lime/10 border border-brand-lime/30 text-brand-lime font-bold text-[11px]">
                                    {att.duprId}
                                  </span>
                                ) : (
                                  <span className="text-slate-500 italic text-[11px]">Not set</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingDuprIdFor(att.id);
                                    setTempDuprInput(att.adminDuprId || att.duprId || '');
                                    setRosterViewMode('cards');
                                  }}
                                  className="text-brand-lime hover:underline text-[9px] font-bold uppercase ml-0.5 cursor-pointer"
                                  title="Edit temp DUPR ID"
                                >
                                  <Edit2 className="w-2.5 h-2.5 inline" />
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <span className="text-[9px] text-amber-400 font-bold">RATE:</span>
                                {att.adminDuprRating ? (
                                  <span className="inline-flex items-center gap-1">
                                    <DuprRatingBadge rating={att.adminDuprRating} />
                                    <span className="text-[8px] text-amber-400 font-normal">(Temp)</span>
                                  </span>
                                ) : att.duprRating ? (
                                  <DuprRatingBadge rating={att.duprRating} />
                                ) : (
                                  <span className="text-slate-500 italic text-[11px]">Not set</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingDuprRatingFor(att.id);
                                    setTempDuprRatingInput(att.adminDuprRating || att.duprRating || '');
                                    setRosterViewMode('cards');
                                  }}
                                  className="text-brand-lime hover:underline text-[9px] font-bold uppercase ml-0.5 cursor-pointer"
                                  title="Edit temp DUPR Rating"
                                >
                                  <Edit2 className="w-2.5 h-2.5 inline" />
                                </button>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-300 text-xs md:text-sm">
                            <div>{att.email}</div>
                            <div className="text-slate-500 text-xs">{att.phone || 'No phone'}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                                isApproved ? 'bg-brand-emerald/10 border-brand-emerald/30 text-brand-emerald' : isPending ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400' : 'bg-red-500/10 border-red-500/30 text-red-400'
                              }`}>
                                {isApproved ? '✓ Paid' : isPending ? '⏳ Pending' : '✕ Failed'}
                              </span>
                              {att.gcashReferenceNumber && (
                                <span className="font-mono text-brand-lime text-[11px] font-bold">Ref: {att.gcashReferenceNumber}</span>
                              )}
                            </div>
                            {att.receiptImageUrl && onViewReceipt && (
                              <button
                                type="button"
                                onClick={() => onViewReceipt(att.receiptImageUrl!)}
                                className="mt-1 text-[10px] font-bold text-brand-lime hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> View GCash Proof
                              </button>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleAttendance(att.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                                  getAttendanceStatus(att.id) === 'present'
                                    ? 'bg-brand-lime text-dark-bg hover:bg-[#a6e224] ring-2 ring-brand-lime/40'
                                    : getAttendanceStatus(att.id) === 'absent'
                                    ? 'bg-red-500/20 border border-red-500/50 text-red-300 hover:bg-red-500 hover:text-white'
                                    : 'bg-slate-900 border border-slate-700 text-slate-300 hover:border-brand-lime hover:text-white'
                                }`}
                              >
                                {getAttendanceStatus(att.id) === 'present' ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4 text-dark-bg" />
                                    <span>🟢 PRESENT</span>
                                    {formatCheckInTime(attendanceTimeMap[att.id]) && (
                                      <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-dark-bg/20 text-dark-bg font-mono text-[10px] font-black">
                                        {formatCheckInTime(attendanceTimeMap[att.id])}
                                      </span>
                                    )}
                                  </>
                                ) : getAttendanceStatus(att.id) === 'absent' ? (
                                  <>
                                    <X className="w-4 h-4 text-red-400" />
                                    <span>🔴 ABSENT</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-4 h-4 text-slate-400" />
                                    <span>MARK PRESENT</span>
                                  </>
                                )}
                              </button>
                              {getAttendanceStatus(att.id) !== 'absent' ? (
                                <button
                                  type="button"
                                  onClick={() => setAttendeeAttendanceStatus(att.id, 'absent')}
                                  className="px-2 py-1 rounded-xl bg-red-950/40 border border-red-800/60 hover:bg-red-900 text-red-300 text-[10px] font-extrabold uppercase transition-all cursor-pointer shrink-0"
                                  title="Mark player as Absent / Canceled"
                                >
                                  🔴 Absent
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setAttendeeAttendanceStatus(att.id, 'present')}
                                  className="px-2 py-1 rounded-xl bg-brand-lime/20 border border-brand-lime/40 hover:bg-brand-lime hover:text-dark-bg text-brand-lime text-[10px] font-extrabold uppercase transition-all cursor-pointer shrink-0"
                                  title="Mark player as Present"
                                >
                                  🟢 Present
                                </button>
                              )}
                              {!isWaitlisted && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenMessengerForAttendee(att)}
                                    className="px-2 py-1 rounded-xl bg-blue-500/10 border border-blue-500/30 hover:bg-blue-500/20 text-blue-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                                    title="Send Facebook Messenger Confirmation"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                                    <span className="hidden xl:inline">Messenger</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setMovingAttendee(att)}
                                    className="px-2 py-1 rounded-xl bg-purple-500/10 border border-purple-500/30 hover:bg-purple-500/20 text-purple-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                                    title="Move player to another published Open Play session"
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                                    <span className="hidden xl:inline">Move</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMoveToWaitlist(att)}
                                    disabled={isMovingToWaitlist === att.id}
                                    className="px-2 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 text-amber-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                                    title="Move player to waitlist (frees up 1 roster slot)"
                                  >
                                    {isMovingToWaitlist === att.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
                                    ) : (
                                      <Hourglass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                    )}
                                    <span className="hidden xl:inline">Waitlist</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveFromRoster(att)}
                                    disabled={isRemovingFromRoster === att.id}
                                    className="px-2 py-1 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-red-400 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer shrink-0"
                                    title="Remove player from roster"
                                  >
                                    {isRemovingFromRoster === att.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-red-400 shrink-0" />
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                    )}
                                    <span className="hidden xl:inline">Remove</span>
                                  </button>
                                </div>
                              )}
                              {att.type === 'guest' && (
                                <button
                                  type="button"
                                  onClick={() => setGuestToDelete(att)}
                                  className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/30 text-red-400 border border-red-500/30 transition-all cursor-pointer"
                                  title="Delete Guest from Roster"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Poster Lightbox Modal */}
      {isPosterModalOpen && event.posterImageUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 max-w-4xl w-full shadow-2xl space-y-4 my-6 relative max-h-[92vh] flex flex-col text-left">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime">
                  <Maximize2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white leading-tight">{event.title}</h3>
                  <p className="text-xs text-slate-400">Full Poster View • {event.category || 'Open Play Event'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPosterModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable & Zoom-Friendly Poster Image Container */}
            <div className="flex-1 overflow-y-auto flex items-center justify-center p-3 rounded-2xl bg-slate-950 border border-slate-800 max-h-[75vh]">
              <img
                src={event.posterImageUrl}
                alt={event.title}
                className="max-w-full h-auto object-contain rounded-xl shadow-2xl border border-slate-800"
              />
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-800 flex-shrink-0">
              <a
                href={event.posterImageUrl}
                download={`${event.title.replace(/\s+/g, '_')}_Poster.jpg`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-extrabold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4 text-brand-lime" />
                <span>Download Poster Image</span>
              </a>

              <button
                type="button"
                onClick={() => setIsPosterModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-brand-lime hover:bg-[#a6e224] text-dark-bg font-extrabold text-xs transition-all cursor-pointer shadow-md"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rules Poster Fullscreen Lightbox Modal */}
      {activeLightboxPosterUrl && (
        <div
          onClick={() => setActiveLightboxPosterUrl(null)}
          className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-5 max-w-4xl w-full shadow-2xl space-y-3 cursor-default flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2 text-xs font-black text-amber-400 uppercase tracking-wider">
                <ShieldAlert className="w-4 h-4" />
                <span>Rules &amp; Guidelines Poster Preview</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveLightboxPosterUrl(null)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto flex items-center justify-center p-2 rounded-2xl bg-slate-950 border border-slate-800 max-h-[75vh]">
              <img
                src={activeLightboxPosterUrl}
                alt="Rules & Guidelines Poster"
                className="max-w-full h-auto object-contain rounded-xl shadow-2xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Flexible Game Start Reminder Modal */}
      {isReminderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-5 text-left relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                  <Bell className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white leading-tight">Send Game Start Email Reminder</h3>
                  <p className="text-xs text-slate-400">Dispatch session start alert email to registered roster</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsReminderModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Select Reminder Lead Time */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                Select Reminder Lead Time:
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {[10, 15, 20, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setReminderMinutes(mins)}
                    className={`py-2 px-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer border text-center ${
                      reminderMinutes === mins
                        ? 'bg-amber-500 text-dark-bg border-amber-400 shadow-md scale-105'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-amber-500/50 hover:text-white'
                    }`}
                  >
                    {mins >= 60 ? '60 Mins (1 hr)' : `${mins} Mins`}
                  </button>
                ))}
              </div>
            </div>

            {/* Target Schedule Calculation */}
            {(() => {
              const { formattedTime, isPast } = calculateTargetSendTime(
                event.eventDate,
                event.startTime,
                reminderMinutes
              );
              const recipientCount = allAttendees.filter((a) => a.email && a.email.includes('@') && !a.email.toLowerCase().startsWith('shared (')).length;

              return (
                <>
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                    <div className="text-xs font-bold text-amber-300 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-400" />
                        <span>Game Start: {formatTime12h(event.startTime)} ({formatEventDateLong(event.eventDate)})</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-brand-lime font-mono text-[10px]">
                        Target Send: {formattedTime}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      With <strong className="text-amber-400 font-extrabold">{reminderMinutes} mins</strong> lead time selected, emails will notify <strong className="text-brand-lime font-black">{recipientCount} participant(s)</strong> that the session begins at {formatTime12h(event.startTime)}.
                    </p>

                    {!isPast && (
                      <div className="text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded-xl border border-slate-800 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-amber-400" />
                        <span>Scheduled mode will automatically trigger emails at <strong>{formattedTime}</strong>.</span>
                      </div>
                    )}
                  </div>

                  {/* Event Details Summary */}
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-1.5">
                    <div><strong className="text-slate-400">Event Title:</strong> <span className="text-white font-bold">{event.title}</span></div>
                    <div><strong className="text-slate-400">Date:</strong> <span className="text-brand-lime font-mono font-bold">{formatEventDateLong(event.eventDate)}</span></div>
                    <div><strong className="text-slate-400">Venue Location:</strong> <span className="text-slate-300">{event.location}</span></div>
                    {event.courtNames && event.courtNames.length > 0 && (
                      <div><strong className="text-slate-400">Courts:</strong> <span className="text-cyan-400 font-bold">{event.courtNames.join(', ')}</span></div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setIsReminderModalOpen(false)}
                      disabled={isDispatchingReminders}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-xs transition-all cursor-pointer text-center"
                    >
                      Cancel
                    </button>

                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-end">
                      <button
                        type="button"
                        onClick={() => handleConfirmSendReminders('now')}
                        disabled={isDispatchingReminders}
                        className="px-4 py-2.5 rounded-xl bg-slate-900 border border-amber-500/50 hover:bg-slate-800 text-amber-300 font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                        title="Send reminder emails immediately right now"
                      >
                        {isDispatchingReminders ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                        ) : (
                          <Send className="w-4 h-4 text-amber-400" />
                        )}
                        <span>🚀 Send Immediately Now</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleConfirmSendReminders('schedule')}
                        disabled={isDispatchingReminders}
                        className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-dark-bg font-extrabold text-xs transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                        title={`Schedule system to send email automatically at ${formattedTime}`}
                      >
                        <Clock className="w-4 h-4 text-dark-bg" />
                        <span>⏰ Schedule ({formattedTime})</span>
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
      {/* Event Rules & Guidelines Modal Alert */}
      {isRulesModalOpen && (
        <div
          onClick={() => setIsRulesModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full max-h-[85vh] rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl p-6 sm:p-8 flex flex-col overflow-hidden text-left"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wider">Session Guide & Rules</h3>
                  <p className="text-xs text-slate-400">Open Play overview, format & court guidelines</p>
                </div>
              </div>

              <button
                onClick={() => setIsRulesModalOpen(false)}
                className="p-2 rounded-full bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Scrollable Area */}
            <div className="overflow-y-auto custom-scrollbar space-y-5 pr-1 text-xs text-slate-300">
              {/* Rules & Guidelines Posters Gallery (if uploaded) */}
              {rulesPosters.length > 0 && (
                <div className="space-y-2.5 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                  <h4 className="font-black text-xs uppercase tracking-wider flex items-center gap-2 text-amber-400">
                    <ShieldAlert className="w-4 h-4" /> Rules &amp; Guidelines Posters ({rulesPosters.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {rulesPosters.map((posterUrl, idx) => (
                      <button
                        key={`admin-modal-rule-${idx}`}
                        type="button"
                        onClick={() => setActiveLightboxPosterUrl(posterUrl)}
                        className="group relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 aspect-[3/4] flex items-center justify-center cursor-zoom-in hover:border-amber-400 transition-all"
                      >
                        <img
                          src={posterUrl}
                          alt={`Rule Poster ${idx + 1}`}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-amber-300 text-[10px] font-black">
                          Poster {idx + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Description Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                <h4 className="font-black text-white text-xs uppercase tracking-wider flex items-center gap-2 text-brand-lime">
                  <FileText className="w-4 h-4" /> Description & Overview
                </h4>
                <p className="whitespace-pre-line text-slate-300 leading-relaxed">
                  {event.description || 'Welcome to this Open Play session! Grab your paddle, join the queue, meet fellow players, and enjoy quality games on court.'}
                </p>
              </div>

              {/* Play Format Section */}
              <div className="space-y-2.5 p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20">
                <h4 className="font-black text-white text-xs uppercase tracking-wider flex items-center gap-2 text-purple-300">
                  <Repeat className="w-4 h-4" /> Play Format & Court Rotation
                </h4>
                <div className="p-2.5 rounded-xl bg-purple-950/60 border border-purple-500/30 text-purple-200">
                  <span className="font-extrabold block mb-0.5 text-purple-300">Active Rotation Rule:</span>
                  {(!event.rotationRule || event.rotationRule === 'winners_stay') && (
                    <span>👑 <strong>Winners Stay:</strong> Winning pair stays on court for max 2 consecutive matches. Losers rotate off to paddle rack.</span>
                  )}
                  {event.rotationRule === 'all_4_rotate' && (
                    <span>🔄 <strong>All 4 Rotate:</strong> All four players step off after game completion.</span>
                  )}
                  {event.rotationRule === 'split_winners' && (
                    <span>🔀 <strong>Split Winners:</strong> Winning pair splits partners for match #2.</span>
                  )}
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-300 text-[11px] pl-1">
                  <li><strong>Scoring:</strong> Rally scoring to 11 points (win by 2) or 15 points.</li>
                  <li><strong>Paddle Rack:</strong> Stack your paddle in order at court entrance table.</li>
                  <li><strong>Warm-Up:</strong> Max 3-minute warm-up limit before match serve.</li>
                </ul>
              </div>

              {/* Venue House Rules Section */}
              <div className="space-y-2 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                <h4 className="font-black text-white text-xs uppercase tracking-wider flex items-center gap-2 text-amber-400">
                  <ShieldAlert className="w-4 h-4" /> Venue House Rules
                </h4>
                <ul className="space-y-2 text-[11px] text-slate-300">
                  <li className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><strong>Non-Marking Shoes:</strong> Non-marking court shoes or athletic sneakers strictly required.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><strong>Check-in Punctuality:</strong> Arrive 10 minutes prior to session start.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><strong>Sportsmanship:</strong> Maintain clear line calls and respectful court conduct.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><strong>Safety:</strong> Store gear outside court lines in designated seating areas.</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-4 mt-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setIsRulesModalOpen(false)}
                className="px-6 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-md"
              >
                Got It, Close Guide
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Guest Confirmation Modal */}
      {guestToDelete && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-5 relative animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5 text-red-400 font-black text-base uppercase tracking-wider">
                <AlertTriangle className="w-5 h-5 text-red-500" />
                <span>Remove Guest from Roster</span>
              </div>
              <button
                type="button"
                onClick={() => setGuestToDelete(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <p className="text-sm">
                Are you sure you want to remove <strong className="text-white">{guestToDelete.name}</strong> from this event roster?
              </p>

              <div className="p-3.5 rounded-2xl bg-red-950/20 border border-red-500/30 text-red-200 space-y-1.5">
                <div className="font-bold flex items-center gap-1 text-red-400 text-xs">
                  <AlertCircle className="w-4 h-4" /> Roster & Capacity Impact:
                </div>
                <ul className="list-disc list-inside text-[11.5px] space-y-1 text-slate-300">
                  <li>Guest <strong>{guestToDelete.name}</strong> will be removed from the primary booking ({guestToDelete.hostName || 'Host'}).</li>
                  <li>
                    Total max capacity remains at <strong className="text-amber-400">{maxCapacity}</strong> players (<strong className="text-brand-lime">1 spot will open up</strong> for new registrations).
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingGuest}
                onClick={() => setGuestToDelete(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingGuest}
                onClick={handleConfirmDeleteGuest}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 shadow-lg shadow-red-600/20"
              >
                {isDeletingGuest ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Removing Guest...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Confirm Delete Guest</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {movingAttendee && (
        <AdminMoveOpenPlayPlayerModal
          isOpen={movingAttendee !== null}
          onClose={() => setMovingAttendee(null)}
          attendee={movingAttendee}
          sourceEvent={event}
          allEvents={allEvents}
          allRegistrations={registrations as any}
          onConfirmMove={handleConfirmMovePlayer}
          formatEventDateLong={formatEventDateLong}
          formatTime12h={formatTime12h}
        />
      )}

      {/* Facebook Messenger Preview Modal */}
      <AdminMessengerPreviewModal
        isOpen={isMessengerModalOpen}
        onClose={() => setIsMessengerModalOpen(false)}
        bookingData={messengerBookingData}
        customTemplate={localStorage.getItem('picklepoint_messenger_template') || undefined}
      />

      {/* Admin Action Modal Alert Dialog */}
      <AdminModalAlert
        alert={modalAlert}
        onClose={() => setModalAlert((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};

