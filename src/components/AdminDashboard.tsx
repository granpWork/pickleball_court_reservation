import { useState, useEffect, useMemo, useRef } from 'react';
import { AdminSidebar } from './admin/AdminSidebar';
import { AdminHeader } from './admin/AdminHeader';
import { AdminDashboardTab } from './admin/tabs/AdminDashboardTab';
import { AdminBookingsTab } from './admin/tabs/AdminBookingsTab';
import { AdminCourtsTab } from './admin/tabs/AdminCourtsTab';
import { AdminCompaniesTab } from './admin/tabs/AdminCompaniesTab';
import { AdminCheckoutsTab } from './admin/tabs/AdminCheckoutsTab';
import { AdminOpenPlayTab } from './admin/tabs/AdminOpenPlayTab';
import { AdminTournamentsTab } from './admin/tabs/AdminTournamentsTab';
import { AdminTournamentFormPage } from './admin/tabs/AdminTournamentFormPage';
import { AdminMatchMatrixTab } from './admin/tabs/AdminMatchMatrixTab';
import { AdminVouchersTab } from './admin/tabs/AdminVouchersTab';
import { AdminPoliciesTab } from './admin/tabs/AdminPoliciesTab';
import { AdminUsersTab } from './admin/tabs/AdminUsersTab';
import { AdminSettingsTab } from './admin/tabs/AdminSettingsTab';
import { AdminServiceFeeTab } from './admin/tabs/AdminServiceFeeTab';
import { AdminShortenerTab } from './admin/tabs/AdminShortenerTab';
import { AdminSupportTicketsTab } from './admin/tabs/AdminSupportTicketsTab';
import { AdminImageConverterTab } from './admin/tabs/AdminImageConverterTab';
import { AdminIntegrationsTab } from './admin/tabs/AdminIntegrationsTab';
import { type AdminTab, type AdminSettingsSubTab, type AdminCourtsSubTab, type AdminBookingsSubTab, type AdminCompaniesSubTab, type AdminIntegrationsSubTab, type ShortLink, type UserPermissions, type BookingUpdatePayload, type Company, type VoucherRedemptionRecord, type TournamentEvent, type TournamentRegistration, getUserEffectivePermissions, isSubscriptionExpired, isCourtAssociatedWithCompany } from './admin/adminTypes';
import {
  isEventInTargetCompany as checkEventInTargetCompany,
  isBookingInTargetCompany as checkBookingInTargetCompany,
  deduplicateById,
  buildCompanyScopedUsers,
} from '../utils/tenantScopingUtils';
import { AdminModalAlert, type AdminModalAlertData } from './admin/modals/AdminModalAlert';
import { AdminContactSupportModal } from './admin/modals/AdminContactSupportModal';
import { AdminClientTicketsModal } from './admin/modals/AdminClientTicketsModal';
import { AdminManualOpenPlayBookingModal } from './admin/modals/AdminManualOpenPlayBookingModal';
import { parseGoogleMapsUrl } from '../utils/mapUtils';
import { InteractiveMapPicker } from './InteractiveMapPicker';
import {
  UserPlus,
  Calendar,
  Clock,
  User,
  Users,
  Search,
  Edit2,
  Trash2,
  Check,
  X,
  ArrowLeft,
  Loader2,
  Filter,
  AlertCircle,
  AlertTriangle,
  XCircle,
  MapPin,
  Plus,
  Shield,
  Star,
  ArrowRight,
  CreditCard,
  ExternalLink,
  List,
  LayoutGrid,
  Building2,
  Mail,
  ChevronDown,
  Trophy,
  Upload,
  FileText,
  Sparkles,
  CloudRain,
  CheckCircle,
  CheckCircle2,
  Tag,
  RotateCcw,
  Bell,
  Repeat,
  CalendarCheck,
  MailPlus,
  Copy,
  Download,
  CheckCheck,
} from 'lucide-react';
import { db, isFirebaseConfigured } from '../firebase';
import { collection, getDocs, doc, updateDoc, deleteDoc, setDoc, query, where, getDoc, onSnapshot } from 'firebase/firestore';
import { sendCustomUserEmail, sendBookingConfirmationEmail, sendBookingStatusUpdateEmail, sendPaymentApprovalReceiptEmail, sendCompanyApprovalEmail, sendVoucherIssuedEmail, sendRefundConfirmationEmail, sendNonRefundableCancellationEmail, sendPendingPaymentsReminderEmail, sendUserInvitationEmail, resolveVenueNotificationRecipients, sendBookingActionAdminAuditEmail } from '../services/emailService';
import { isEventExpired, formatTime12h, formatEventDateLong, normalizeOpenPlayEvent, type OpenPlayEvent, type OpenPlayRegistration } from './OpenPlayDetails';
import { OpenPlayRulesPostersManager } from './admin/tabs/openplay/OpenPlayRulesPostersManager';
import { safeFetchPsgcJson } from '../services/psgcService';

const SLOTS = [
  { time: '05:00 AM - 06:00 AM', startHour: 5 },
  { time: '06:00 AM - 07:00 AM', startHour: 6 },
  { time: '07:00 AM - 08:00 AM', startHour: 7 },
  { time: '08:00 AM - 09:00 AM', startHour: 8 },
  { time: '09:00 AM - 10:00 AM', startHour: 9 },
  { time: '10:00 AM - 11:00 AM', startHour: 10 },
  { time: '11:00 AM - 12:00 PM', startHour: 11 },
  { time: '12:00 PM - 01:00 PM', startHour: 12 },
  { time: '01:00 PM - 02:00 PM', startHour: 13 },
  { time: '02:00 PM - 03:00 PM', startHour: 14 },
  { time: '03:00 PM - 04:00 PM', startHour: 15 },
  { time: '04:00 PM - 05:00 PM', startHour: 16 },
  { time: '05:00 PM - 06:00 PM', startHour: 17 },
  { time: '06:00 PM - 07:00 PM', startHour: 18 },
  { time: '07:00 PM - 08:00 PM', startHour: 19 },
  { time: '08:00 PM - 09:00 PM', startHour: 20 },
  { time: '09:00 PM - 10:00 PM', startHour: 21 },
  { time: '10:00 PM - 11:00 PM', startHour: 22 },
  { time: '11:00 PM - 12:00 AM', startHour: 23 },
];

const getSlotPrice = (startHour: number, dayPrice: number = 100, nightPrice: number = 150) => {
  return startHour >= 18 ? nightPrice : dayPrice;
};

interface Booking {
  id: string;
  bookingId?: string; // for local fallback
  type?: 'court' | 'open_play' | 'openplay' | 'tournament' | 'bootcamp' | 'coaching';
  bookingCategory?: 'regular' | 'company_block' | 'maintenance' | 'tournament' | 'vip';
  isManual?: boolean;
  bookingSource?: string;
  openPlayEventId?: string;
  openPlayTitle?: string;
  openPlayCategory?: string;
  playerCount?: number;
  guestCount?: number;
  guests?: { name: string; email: string }[];
  guestNames?: string[];
  guestEmails?: string[];
  companyId?: string;
  courtId: string;
  courtName: string;
  courtType?: string;
  date: string;
  slots: string[];
  totalCost: number;
  status: 'pending' | 'approved' | 'cancelled';
  user: {
    name: string;
    email: string;
    uid?: string;
    phone?: string;
  };
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  createdAt: string;
  paymentMethod?: string;
  paymentStatus?: string;
  bookingReference?: string;
  createdByAdminName?: string;
  createdByAdminEmail?: string;
  lastModifiedByAdminEmail?: string;
  lastModifiedByAdminName?: string;
  lastModifiedAt?: string;
  gcashReferenceNumber?: string;
  receiptImageUrl?: string;
  voucherCode?: string;
  discountAmount?: number;
  refundReceiptUrl?: string;
  isAddGuestOnly?: boolean;
  primaryPlayerName?: string;
  primaryPlayerEmail?: string;
  refundAmount?: number;
  refundReason?: string;
  refundedAt?: string;
  refundedBy?: string;
  refundRequested?: boolean;
  refundRequestReason?: string;
  refundRequestedAt?: string;
  refundRequestStatus?: 'pending' | 'approved' | 'rejected';
  issuedVoucherCode?: string;
  courtOwnerId?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  ownerCompanyName?: string;
  companyAddress?: string;
  rentals?: { id?: string; name: string; price: number; pricingType?: string; quantity: number }[];
}

export interface Voucher {
  id: string;
  code: string;
  type: 'cancellation_credit' | 'rainout_voucher' | 'promo';
  discountType: 'percentage' | 'fixed_amount';
  discountValue: number;
  companyId?: string;
  companyName?: string;
  courtId?: string;
  ownerId?: string;
  issuedToEmail?: string;
  issuedToName?: string;
  sourceBookingId?: string;
  maxUses: number;
  usedCount: number;
  expiryDate?: string;
  status: 'active' | 'exhausted' | 'expired';
  createdAt: string;
  minSpend?: number;
  minSlots?: number;
  batchId?: string;
  batchPrefix?: string;
  redemptions?: VoucherRedemptionRecord[];
}

interface UserAccount {
  uid?: string;
  name: string;
  email: string;
  role?: string;
  status?: 'active' | 'inactive' | 'pending' | 'deleted';
  companyId?: string;
  companyName?: string;
  permissions?: UserPermissions;
  isInvitedPending?: boolean;
  isInvitation?: boolean;
  inviteToken?: string;
  expiresAt?: string;
  invitedBy?: string;
  customMessage?: string;
  createdAt?: string;
  photoUrl?: string;
  avatarUrl?: string;
}

export interface DayOperatingHours {
  isOpen: boolean;
  isDayOff?: boolean;
  openTime: string;
  closeTime: string;
}

export interface DailyOperatingHoursMap {
  monday: DayOperatingHours;
  tuesday: DayOperatingHours;
  wednesday: DayOperatingHours;
  thursday: DayOperatingHours;
  friday: DayOperatingHours;
  saturday: DayOperatingHours;
  sunday: DayOperatingHours;
}

const DEFAULT_OPERATING_HOURS: DailyOperatingHoursMap = {
  monday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  tuesday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  wednesday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  thursday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  friday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  saturday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  sunday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
};

const parseTimeStringToHour = (timeStr: string): number => {
  if (!timeStr) return 5;
  const clean = timeStr.trim().toUpperCase();
  if (clean === '12:00 AM') return 24;
  const match = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (!match) return 5;
  let hour = parseInt(match[1], 10);
  const period = match[3];
  if (period === 'PM' && hour < 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  return hour;
};

const BOOKING_COLOR_THEMES = [
  { border: 'border-emerald-500/50', bg: 'bg-emerald-950/25', text: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-500' },
  { border: 'border-cyan-500/50', bg: 'bg-cyan-950/25', text: 'text-cyan-400', badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', dot: 'bg-cyan-500' },
  { border: 'border-purple-500/50', bg: 'bg-purple-950/25', text: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40', dot: 'bg-purple-500' },
  { border: 'border-amber-500/50', bg: 'bg-amber-950/25', text: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', dot: 'bg-amber-500' },
  { border: 'border-indigo-500/50', bg: 'bg-indigo-950/25', text: 'text-indigo-400', badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', dot: 'bg-indigo-500' },
  { border: 'border-rose-500/50', bg: 'bg-rose-950/25', text: 'text-rose-400', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40', dot: 'bg-rose-500' },
];

const getBookingColorTheme = (bookingKey: string) => {
  let hash = 0;
  for (let i = 0; i < bookingKey.length; i++) {
    hash = bookingKey.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % BOOKING_COLOR_THEMES.length;
  return BOOKING_COLOR_THEMES[index];
};

const isPastBookingDate = (dateStr: string): boolean => {
  if (!dateStr) return false;
  const parts = dateStr.split('-');
  if (parts.length !== 3) return false;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (!year || !month || !day) return false;

  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();

  const bookingEnd = new Date(year, month - 1, day, 23, 59, 59);
  const todayStart = new Date(currentYear, currentMonth - 1, currentDay, 0, 0, 0);

  return bookingEnd < todayStart;
};


interface RentalItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  pricingType: 'per_booking' | 'per_hour' | 'per_session';
  quantity: number;
  enabled: boolean;
  images?: string[];
}

export interface CourtPolicies {
  cancellationPolicy?: string;
  rulesPolicy?: string;
  weatherPolicy?: string;
  equipmentPolicy?: string;
}

interface Court {
  id: string;
  name: string;
  type: string;
  dayPrice: number;
  nightPrice: number;
  companyId?: string;
  companyName?: string;
  ownerId?: string;
  createdByEmail?: string;
  ownerCompanyName?: string;
  companyAddress?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  logoUrl?: string;
  ownerCompanyLogo?: string;
  createdAt?: string;
  location?: string;
  mapUrl?: string;
  images?: string[];
  addressLine1?: string;
  addressLine2?: string;
  barangay?: string;
  municipality?: string;
  province?: string;
  region?: string;
  country?: string;
  postalCode?: string;
  description?: string;
  rentals?: RentalItem[];
  gcashAccountId?: string;
  published?: boolean;
  policies?: CourtPolicies;
  latitude?: number;
  longitude?: number;
}

const REGIONS_FALLBACK = [
  { code: "1300000000", name: "National Capital Region (NCR)" },
  { code: "0100000000", name: "Region I (Ilocos Region)" },
  { code: "0200000000", name: "Region II (Cagayan Valley)" },
  { code: "0300000000", name: "Region III (Central Luzon)" },
  { code: "0400000000", name: "Region IV-A (CALABARZON)" },
  { code: "1700000000", name: "MIMAROPA Region" },
  { code: "0500000000", name: "Region V (Bicol Region)" },
  { code: "0600000000", name: "Region VI (Western Visayas)" },
  { code: "0700000000", name: "Region VII (Central Visayas)" },
  { code: "0800000000", name: "Region VIII (Eastern Visayas)" },
  { code: "0900000000", name: "Region IX (Zamboanga Peninsula)" },
  { code: "1000000000", name: "Region X (Northern Mindanao)" },
  { code: "1100000000", name: "Region XI (Davao Region)" },
  { code: "1200000000", name: "Region XII (SOCCSKSARGEN)" },
  { code: "1400000000", name: "Cordillera Administrative Region (CAR)" },
  { code: "1600000000", name: "Region XIII (Caraga)" },
  { code: "1900000000", name: "Bangsamoro Autonomous Region In Muslim Mindanao (BARMM)" }
];

interface AdminDashboardProps {
  setView: (view: 'landing' | 'login' | 'register' | 'admin' | 'details' | 'checkout' | 'lookup' | 'profile' | any) => void;
  user: { uid?: string; name: string; email: string; role?: string; isAdmin?: boolean; companyId?: string; needsOnboarding?: boolean } | null;
  onLogout: () => void;
}

export default function AdminDashboard({ setView, user, onLogout }: AdminDashboardProps) {
  const currentUserUid = user?.uid || 'unknown';
  const currentUserEmail = user?.email?.toLowerCase() || '';
  const isSuperAdmin = currentUserEmail === 'admin@picklepoint.com' || user?.role === 'super_admin';
  const isAuthorizedAdmin = Boolean(
    user &&
      (user.isAdmin ||
        user.role === 'client_admin' ||
        user.role === 'super_admin' ||
        user.role === 'manager' ||
        user.role === 'editor' ||
        currentUserEmail === 'admin@picklepoint.com') &&
      user.role !== 'player' &&
      user.role !== 'client'
  );

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-dark-bg text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 mb-4 shadow-xl">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black uppercase tracking-wider text-white mb-2">Access Restricted</h2>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          The Admin Dashboard is strictly reserved for venue hosts and facility administrators. Regular player accounts are not permitted to access this portal.
        </p>
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') window.history.pushState({}, '', '/');
            setView('landing');
          }}
          className="px-6 py-3 rounded-2xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/20"
        >
          Return to Player Home
        </button>
      </div>
    );
  }

  // Security guard for un-onboarded Client Admins trying to load Admin Dashboard directly
  useEffect(() => {
    if (user?.role === 'client_admin' && (!user.companyId || (user as any).needsOnboarding)) {
      if (typeof window !== 'undefined' && window.location.pathname === '/pickle-admin') {
        window.history.pushState({}, '', '/');
      }
    }
  }, [user, setView]);

  // Support Modal State
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [isClientTicketsModalOpen, setIsClientTicketsModalOpen] = useState(false);

  // Custom Modal Alert State
  const [modalAlert, setModalAlert] = useState<AdminModalAlertData>({
    open: false,
    title: '',
    message: '',
    type: 'info',
  });

  const showModalAlert = (
    title: string,
    message: string,
    type: 'success' | 'error' | 'warning' | 'info' = 'info',
    confirmText?: string,
    onConfirm?: () => void
  ) => {
    setModalAlert({ open: true, title, message, type, confirmText, onConfirm });
  };

  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    try {
      const validTabs: AdminTab[] = [
        'dashboard',
        'bookings',
        'courts',
        'users',
        'companies',
        'checkouts',
        'settings',
        'openplay',
        'match_matrix',
        'policies',
        'vouchers',
        'service_fee',
        'shortener',
        'support',
        'image_converter',
        'integrations',
      ];

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const urlTab = params.get('tab');
        if (urlTab && validTabs.includes(urlTab as AdminTab)) {
          if (urlTab === 'integrations' && !isSuperAdmin) {
            return 'dashboard';
          }
          return urlTab as AdminTab;
        }
      }

      const saved = sessionStorage.getItem('picklepoint_admin_active_tab');
      if (saved && validTabs.includes(saved as AdminTab)) {
        if (saved === 'integrations' && !isSuperAdmin) {
          return 'dashboard';
        }
        return saved as AdminTab;
      }
    } catch (e) {}
    return 'dashboard';
  });

  const [integrationsSubTab, setIntegrationsSubTab] = useState<AdminIntegrationsSubTab>('google_ai');

  useEffect(() => {
    if (activeTab === 'integrations' && !isSuperAdmin) {
      setActiveTab('dashboard');
    }
  }, [activeTab, isSuperAdmin]);

  const [courtsResetKey, setCourtsResetKey] = useState<number>(0);
  const [companiesResetKey, setCompaniesResetKey] = useState<number>(0);
  const [openPlayResetKey, setOpenPlayResetKey] = useState<number>(0);
  const [matchMatrixResetKey, setMatchMatrixResetKey] = useState<number>(0);
  const [bookingsResetKey, setBookingsResetKey] = useState<number>(0);
  const [checkoutsResetKey, setCheckoutsResetKey] = useState<number>(0);
  const [vouchersResetKey, setVouchersResetKey] = useState<number>(0);
  const [shortenerResetKey, setShortenerResetKey] = useState<number>(0);
  const [usersResetKey, setUsersResetKey] = useState<number>(0);

  useEffect(() => {
    try {
      sessionStorage.setItem('picklepoint_admin_active_tab', activeTab);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        let changed = false;
        if (url.searchParams.get('tab') !== activeTab) {
          url.searchParams.set('tab', activeTab);
          changed = true;
        }

        // Clean up parameters belonging to other tabs
        if (activeTab !== 'settings') {
          if (url.searchParams.has('subtab') || url.searchParams.has('settingsSubTab')) {
            url.searchParams.delete('subtab');
            url.searchParams.delete('settingsSubTab');
            changed = true;
          }
        }
        if (activeTab !== 'openplay') {
          const opKeys = ['openplay_event', 'eventId', 'event', 'matrixEventId'];
          opKeys.forEach((k) => {
            if (url.searchParams.has(k)) {
              url.searchParams.delete(k);
              changed = true;
            }
          });
          try {
            sessionStorage.removeItem('picklepoint_selected_openplay_event_id');
            sessionStorage.removeItem('picklepoint_matrix_event_id');
          } catch (e) {}
        }
        if (activeTab !== 'match_matrix') {
          if (url.searchParams.has('matrixId')) {
            url.searchParams.delete('matrixId');
            changed = true;
          }
        }
        if (activeTab !== 'courts') {
          ['court_id', 'courtId'].forEach((k) => {
            if (url.searchParams.has(k)) {
              url.searchParams.delete(k);
              changed = true;
            }
          });
        }
        if (activeTab !== 'companies') {
          ['company_id', 'companyId'].forEach((k) => {
            if (url.searchParams.has(k)) {
              url.searchParams.delete(k);
              changed = true;
            }
          });
        }
        if (activeTab !== 'bookings') {
          ['booking_id', 'bookingId'].forEach((k) => {
            if (url.searchParams.has(k)) {
              url.searchParams.delete(k);
              changed = true;
            }
          });
        }

        if (changed) {
          window.history.replaceState(null, '', url.toString());
        }
      }
    } catch (e) {}
  }, [activeTab]);

  const [settingsSubTab, setSettingsSubTab] = useState<AdminSettingsSubTab>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const urlSubTab = params.get('subtab') || params.get('settingsSubTab');
        if (urlSubTab && ['profile', 'organization', 'team', 'policies', 'reminders', 'gcash', 'lead_time', 'service_fee', 'subscription'].includes(urlSubTab)) {
          return urlSubTab as AdminSettingsSubTab;
        }
      }
    } catch (e) {}
    return 'profile';
  });

  const [courtsSubTab, setCourtsSubTab] = useState<AdminCourtsSubTab>('list');
  const [bookingsSubTab, setBookingsSubTab] = useState<AdminBookingsSubTab>('list');
  const [companiesSubTab] = useState<AdminCompaniesSubTab>('all');

  useEffect(() => {
    try {
      sessionStorage.setItem('picklepoint_admin_settings_subtab', settingsSubTab);
      localStorage.setItem('picklepoint_admin_settings_subtab', settingsSubTab);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (activeTab === 'settings') {
          if (url.searchParams.get('subtab') !== settingsSubTab) {
            url.searchParams.set('subtab', settingsSubTab);
            window.history.replaceState({}, '', url.toString());
          }
        } else {
          if (url.searchParams.has('subtab') || url.searchParams.has('settingsSubTab')) {
            url.searchParams.delete('subtab');
            url.searchParams.delete('settingsSubTab');
            window.history.replaceState({}, '', url.toString());
          }
        }
      }
    } catch (e) {}
  }, [settingsSubTab, activeTab]);

  const [settingsSubMenuOpen, setSettingsSubMenuOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bookingLeadTimeMinutes, setBookingLeadTimeMinutes] = useState<number>(30);
  const [_leadTimeSaveSuccess, setLeadTimeSaveSuccess] = useState(false);
  const [_leadTimeSaveLoading, setLeadTimeSaveLoading] = useState(false);
  const [_orgProfileSaveSuccess, setOrgProfileSaveSuccess] = useState(false);
  const [_orgProfileSaveLoading, setOrgProfileSaveLoading] = useState(false);
  const loadedCompanyIdRef = useRef<string | null>(null);
  const [_serviceFeeSaving, setServiceFeeSaving] = useState(false);
  const [_reminderSaveLoading, setReminderSaveLoading] = useState(false);
  const [_reminderSaveSuccess, setReminderSaveSuccess] = useState(false);
  const [_testEmailLoading, setTestEmailLoading] = useState(false);
  const [_testEmailMessage, setTestEmailMessage] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_bookings');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [courts, setCourts] = useState<Court[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_courts');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [users, setUsers] = useState<UserAccount[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_users');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [vouchers, setVouchers] = useState<Voucher[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_vouchers');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [shortLinks, setShortLinks] = useState<ShortLink[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_short_links');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      const hasBookings = Boolean(localStorage.getItem('picklepoint_bookings'));
      const hasCourts = Boolean(localStorage.getItem('picklepoint_courts'));
      return !(hasBookings || hasCourts);
    } catch { return true; }
  });
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [manualBookingInitialParams, setManualBookingInitialParams] = useState<{
    courtId?: string;
    date?: string;
    slots?: string[];
  } | null>(null);
  const [isSubmittingManualBooking, setIsSubmittingManualBooking] = useState(false);

  const handleOpenManualBookingWithParams = (params?: { courtId?: string; date?: string; slot?: string; slots?: string[] }) => {
    if (params) {
      setManualBookingInitialParams({
        courtId: params.courtId,
        date: params.date,
        slots: params.slots || (params.slot ? [params.slot] : undefined),
      });
    } else {
      setManualBookingInitialParams(null);
    }
    setActiveTab('courts');
    setCourtsSubTab('manual_booking');
  };
  
  // Checkout Settings states
  interface GcashAccount {
    id: string;
    paymentName?: string;
    gcashName: string;
    gcashNumber: string;
    gcashQrCode: string;
  }

  const [personalAccounts, setPersonalAccounts] = useState<GcashAccount[]>([]);
  const [globalGcashNameSetting, setGlobalGcashNameSetting] = useState('');
  const [globalGcashNumberSetting, setGlobalGcashNumberSetting] = useState('');
  const [globalGcashQrSetting, setGlobalGcashQrSetting] = useState('');
  const [globalServiceFeeSetting, setGlobalServiceFeeSetting] = useState<number>(30);
  const [globalServiceFeeEnabled, setGlobalServiceFeeEnabled] = useState<boolean>(true);
  const [serviceFeeSuccessModalMessage, setServiceFeeSuccessModalMessage] = useState<string | null>(null);

  // Form states inside settings modal
  const [gcashModalOpen, setGcashModalOpen] = useState(false);
  const [settingsModalType, setSettingsModalType] = useState<'my' | 'global'>('my');
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [paymentNameSetting, setPaymentNameSetting] = useState('');
  const [gcashNameSetting, setGcashNameSetting] = useState('');
  const [gcashNumberSetting, setGcashNumberSetting] = useState('');
  const [gcashQrCodeSetting, setGcashQrCodeSetting] = useState('');
  const [settingsValidationError, setSettingsValidationError] = useState<string | null>(null);

  const [settingsSaveLoading, setSettingsSaveLoading] = useState(false);
  const [receiptLightboxImage, setReceiptLightboxImage] = useState<string | null>(null);
  const [showSettingsSuccessModal, setShowSettingsSuccessModal] = useState(false);

  // Payment Approval Reminder States
  interface PaymentReminderSettings {
    enabled: boolean;
    preset: '5' | '10' | '15' | '30' | 'custom';
    intervalMinutes: number;
    customMinutes: number;
    emailEnabled: boolean;
    emailRecipient: string;
    soundEnabled: boolean;
    browserNotificationEnabled: boolean;
  }

  const [paymentReminderSettings, setPaymentReminderSettings] = useState<PaymentReminderSettings>({
    enabled: false,
    preset: '15',
    intervalMinutes: 15,
    customMinutes: 15,
    emailEnabled: false,
    emailRecipient: user?.email || '',
    soundEnabled: true,
    browserNotificationEnabled: false,
  });

  const [pendingReminderToast, setPendingReminderToast] = useState<{
    open: boolean;
    count: number;
    timestamp: number;
  } | null>(null);

  // Refund Modal States
  const [refundModalBooking, setRefundModalBooking] = useState<Booking | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundReasonInput, setRefundReasonInput] = useState('');
  const [_refundReceiptFile, setRefundReceiptFile] = useState<File | null>(null);
  const [refundReceiptBase64, setRefundReceiptBase64] = useState<string>('');
  const [refundReceiptName, setRefundReceiptName] = useState<string>('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  // Cancellation Resolution Choice State ('refund' | 'voucher' | 'no_refund')
  const [cancellationResolutionMode, setCancellationResolutionMode] = useState<'refund' | 'voucher' | 'no_refund'>('refund');
  const [refundVoucherExpiryDays, setRefundVoucherExpiryDays] = useState<number>(30);
  const nonRefundableReason = 'Late cancellation within 12h policy window';
  
  // Reject Checkout Modal States
  const [rejectCheckoutModalBooking, setRejectCheckoutModalBooking] = useState<Booking | null>(null);
  const [rejectReasonOption, setRejectReasonOption] = useState<string>('invalid_ref');
  const [rejectCustomReason, setRejectCustomReason] = useState<string>('');
  const [rejectSendEmail, setRejectSendEmail] = useState<boolean>(true);
  const [rejectCheckoutSubmitting, setRejectCheckoutSubmitting] = useState<boolean>(false);
  const [rejectSuccessAlert, setRejectSuccessAlert] = useState<string | null>(null);

  // Approve Checkout Modal States
  const [approveCheckoutModalBooking, setApproveCheckoutModalBooking] = useState<Booking | null>(null);
  const [approveGcashRef, setApproveGcashRef] = useState<string>('');
  const [approveReceiptBase64, setApproveReceiptBase64] = useState<string>('');
  const [approvePaymentNotes, setApprovePaymentNotes] = useState<string>('');
  const [approveSubmitting, setApproveSubmitting] = useState<boolean>(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  
  // Search and Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'cancelled'>('all');
  const [checkoutCategoryFilter, setCheckoutCategoryFilter] = useState<'all' | 'court' | 'openplay' | 'tournament'>('all');
  const [checkoutStatusFilter, setCheckoutStatusFilter] = useState<'all' | 'pending' | 'paid' | 'cancelled'>('pending');
  const [userRoleFilter] = useState<'all' | 'player' | 'client_admin' | 'super_admin'>('all');
  const [userStatusFilter] = useState<'all' | 'active' | 'pending' | 'inactive' | 'deleted'>('all');
  
  // Edit Booking Modal States
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editSlots, setEditSlots] = useState<string[]>([]);
  const [editStatus, setEditStatus] = useState<'pending' | 'approved' | 'cancelled'>('pending');

  // User Edit & Delete Modal States
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserRole, setEditUserRole] = useState<'player' | 'client_admin' | 'super_admin'>('player');
  const [editUserStatus, setEditUserStatus] = useState<'active' | 'pending' | 'inactive' | 'deleted'>('active');
  const [editUserPhotoUrl, setEditUserPhotoUrl] = useState('');

  const [deleteUserModalOpen, setDeleteUserModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserAccount | null>(null);

  // Court Delete Modal States
  const [deleteCourtModalOpen, setDeleteCourtModalOpen] = useState(false);
  const [courtToDelete, setCourtToDelete] = useState<Court | null>(null);
  const [courtDeleteLoading, setCourtDeleteLoading] = useState(false);
  const [courtDeleteError, setCourtDeleteError] = useState<string | null>(null);

  // Booking Delete Modal States
  const [deleteBookingModalOpen, setDeleteBookingModalOpen] = useState(false);
  const [bookingToDelete, setBookingToDelete] = useState<Booking | null>(null);
  const [bookingDeleteLoading, setBookingDeleteLoading] = useState(false);
  const [bookingDeleteError, setBookingDeleteError] = useState<string | null>(null);

  // Open Play Delete Modal State
  const [deletingOpenPlayEvent, setDeletingOpenPlayEvent] = useState<OpenPlayEvent | null>(null);

  // Tournament States
  const [tournaments, setTournaments] = useState<TournamentEvent[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_tournaments');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [tournamentRegistrations, setTournamentRegistrations] = useState<TournamentRegistration[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_tournament_registrations');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [tournamentFormOpen, setTournamentFormOpen] = useState(false);
  const [editingTournament, setEditingTournament] = useState<TournamentEvent | null>(null);
  const [duplicateTournamentTemplate, setDuplicateTournamentTemplate] = useState<TournamentEvent | null>(null);
  const [selectedTournamentForDetails, setSelectedTournamentForDetails] = useState<TournamentEvent | null>(null);
  const [isSubmittingTournament, setIsSubmittingTournament] = useState(false);
  const [deletingTournament, setDeletingTournament] = useState<TournamentEvent | null>(null);
  const [preselectedMatchMatrixTournamentId, setPreselectedMatchMatrixTournamentId] = useState<string | null>(null);

  // Email Modal States
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailToAddress, setEmailToAddress] = useState('');
  const [emailToName] = useState('');
  const [emailSubjectInput, setEmailSubjectInput] = useState('');
  const [emailMessageInput, setEmailMessageInput] = useState('');
  const [emailTemplateType, setEmailTemplateType] = useState<'custom' | 'approval' | 'cancellation' | 'reminder'>('custom');
  const [emailSendLoading, setEmailSendLoading] = useState(false);


  // Company States
  const [companies, setCompanies] = useState<Company[]>([]);

  // User Invitation Modal States
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [_selectedInviteLeadId, setSelectedInviteLeadId] = useState<string | null>(null);
  const [inviteRoleInput, setInviteRoleInput] = useState<'client_admin' | 'super_admin' | 'player' | 'manager' | 'editor'>('client_admin');
  const [inviteEmailInput, setInviteEmailInput] = useState('');
  const [inviteNameInput, setInviteNameInput] = useState('');
  const [inviteCompanyNameInput, setInviteCompanyNameInput] = useState('');
  const [inviteDepartmentInput, setInviteDepartmentInput] = useState('');
  const [inviteCustomMessage, setInviteCustomMessage] = useState('');
  const [inviteSubscriptionPlan, setInviteSubscriptionPlan] = useState<'trial' | 'monthly' | 'yearly' | 'lifetime'>('trial');
  const [inviteTrialDays, setInviteTrialDays] = useState<number>(7);
  const [inviteExpiryHours, setInviteExpiryHours] = useState<number>(48);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteSuccessInfo, setInviteSuccessInfo] = useState<{ email: string; token: string; link: string; expiresAt: string; role?: string } | null>(null);
  const [inviteSuccessToastInfo, setInviteSuccessToastInfo] = useState<{ email: string; token: string; link: string; companyName: string } | null>(null);
  const [hasCopiedToastInvite, setHasCopiedToastInvite] = useState(false);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);

  const handleSendInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const isClientAdmin = user?.role === 'client_admin';
    if (!isSuperAdmin && !isClientAdmin) {
      showModalAlert('Access Denied', 'Only Administrators can send invitations.', 'warning');
      return;
    }
    if (!isSuperAdmin && (inviteRoleInput === 'client_admin' || inviteRoleInput === 'super_admin' || inviteRoleInput === 'player')) {
      showModalAlert('Access Denied', 'Client Administrators can only send invitations for Facility Manager or Staff Editor roles.', 'warning');
      return;
    }
    if (!inviteEmailInput) return;
    if (isSuperAdmin && inviteRoleInput === 'client_admin' && !inviteCompanyNameInput.trim()) {
      showModalAlert('Missing Field', 'Assigned Facility / Company Name is required when inviting a Client Admin.', 'warning');
      return;
    }

    // 1 Client Admin Rule: Enforce strictly 1 Client Admin per organization / company / club
    if (inviteRoleInput === 'client_admin') {
      const assignedTargetName = inviteCompanyNameInput.trim().toLowerCase();
      const existingComp = companies.find(
        (c) => c.name?.trim().toLowerCase() === assignedTargetName
      );
      if (
        existingComp &&
        existingComp.clientAdminEmail &&
        existingComp.clientAdminEmail.toLowerCase() !== inviteEmailInput.toLowerCase().trim()
      ) {
        showModalAlert(
          'Client Admin Limit Reached',
          `Facility "${existingComp.name}" already has an assigned Client Admin (${existingComp.clientAdminEmail}). An organization can only have one Client Admin.`,
          'warning'
        );
        return;
      }
    }

    setInviteLoading(true);
    setInviteSuccessInfo(null);
    setCopiedInviteLink(false);

    try {
      const inviteToken = `inv_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const expiresAt = new Date(Date.now() + (inviteExpiryHours || 48) * 60 * 60 * 1000).toISOString();
      const baseUrl = import.meta.env.VITE_APP_BASE_URL || window.location.origin;

      let isTrialClient = false;
      let trialExpiresAt: string | undefined = undefined;
      let subscriptionExpiresAt: string | undefined = undefined;

      if (inviteRoleInput === 'client_admin') {
        if (inviteSubscriptionPlan === 'trial') {
          isTrialClient = true;
          trialExpiresAt = new Date(Date.now() + (inviteTrialDays || 7) * 24 * 60 * 60 * 1000).toISOString();
          subscriptionExpiresAt = trialExpiresAt;
        } else if (inviteSubscriptionPlan === 'monthly') {
          subscriptionExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        } else if (inviteSubscriptionPlan === 'yearly') {
          subscriptionExpiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
        }
      }

      const assignedCompany = isClientAdmin
        ? (effectiveOrgName || myCompany?.name || 'Facility')
        : inviteRoleInput === 'client_admin'
        ? inviteCompanyNameInput.trim()
        : (targetSuperAdminComp?.name || inviteCompanyNameInput.trim() || 'Global Platform');

      let targetCompanyId = isClientAdmin
        ? (myCompany?.id || (user as any)?.companyId || companies.find(c => c.clientAdminEmail?.toLowerCase() === (user?.email || '').toLowerCase())?.id || courts.find(c => c.companyId && (c.ownerEmail?.toLowerCase() === (user?.email || '').toLowerCase() || c.ownerId === currentUserUid))?.companyId || (currentUserUid ? `comp_${currentUserUid}` : ''))
        : (targetSuperAdminComp?.id || myCompany?.id || (user as any)?.companyId || '');

      if (inviteRoleInput === 'client_admin') {
        const assignedCompName = assignedCompany;
        const existingComp = companies.find(
          (c) => c.name?.trim().toLowerCase() === assignedCompName.toLowerCase()
        );

        if (existingComp) {
          targetCompanyId = existingComp.id;
          if (db) {
            await setDoc(doc(db, 'companies', existingComp.id), {
              clientAdminEmail: inviteEmailInput.toLowerCase().trim(),
              subscriptionPlan: inviteSubscriptionPlan,
              subscriptionStatus: 'active',
              subscriptionExpiresAt: subscriptionExpiresAt || null,
              isTrialClient: isTrialClient || false,
              trialExpiresAt: trialExpiresAt || null,
            }, { merge: true });
          }
        } else {
          targetCompanyId = 'comp-' + Date.now();
          const newCompanyPayload: Record<string, any> = {
            id: targetCompanyId,
            name: assignedCompName,
            clientAdminEmail: inviteEmailInput.toLowerCase().trim(),
            status: 'active',
            subscriptionPlan: inviteSubscriptionPlan,
            subscriptionStatus: 'active',
            subscriptionExpiresAt: subscriptionExpiresAt || null,
            isTrialClient: isTrialClient || false,
            trialExpiresAt: trialExpiresAt || null,
            createdAt: new Date().toISOString(),
          };

          if (db) {
            await setDoc(doc(db, 'companies', targetCompanyId), newCompanyPayload, { merge: true });
          }

          const compStr = localStorage.getItem('picklepoint_companies');
          const localComps = compStr ? JSON.parse(compStr) : [];
          localComps.push(newCompanyPayload);
          localStorage.setItem('picklepoint_companies', JSON.stringify(localComps));
          setCompanies((prev) => [...prev, newCompanyPayload as any]);
        }
      }

      const companyParam = encodeURIComponent(assignedCompany);
      const inviteUrl = `${baseUrl}/register?inviteToken=${inviteToken}&email=${encodeURIComponent(inviteEmailInput.trim())}&company=${companyParam}&companyId=${encodeURIComponent(targetCompanyId || '')}&role=${inviteRoleInput}`;

      const rawInviteData = {
        token: inviteToken,
        email: inviteEmailInput.toLowerCase().trim(),
        name: inviteNameInput.trim(),
        company: assignedCompany,
        companyId: targetCompanyId || myCompany?.id || (user as any)?.companyId || '',
        department: inviteRoleInput === 'super_admin' ? inviteDepartmentInput.trim() : '',
        role: inviteRoleInput,
        permissions: getUserEffectivePermissions({ role: inviteRoleInput }),
        status: 'pending',
        createdAt: new Date().toISOString(),
        expiresAt,
        invitedBy: (user as any)?.email || 'admin@picklepoint.com',
        customMessage: inviteCustomMessage.trim(),
        subscriptionPlan: inviteRoleInput === 'client_admin' ? inviteSubscriptionPlan : undefined,
        subscriptionStatus: 'active',
        subscriptionExpiresAt,
        isTrialClient,
        trialExpiresAt,
        trialDurationDays: inviteSubscriptionPlan === 'trial' ? inviteTrialDays : undefined,
      };

      const inviteData = Object.fromEntries(
        Object.entries(rawInviteData).filter(([_, value]) => value !== undefined)
      );

      if (db) {
        await setDoc(doc(db, 'invitations', inviteToken), inviteData);

        // Write placeholder user document with pending status and companyId so it immediately shows in the roster
        const pendingUserPayload: Record<string, any> = {
          uid: `invited-${inviteToken}`,
          email: inviteEmailInput.toLowerCase().trim(),
          name: inviteNameInput.trim() || (inviteRoleInput === 'editor' ? 'Invited Editor' : inviteRoleInput === 'manager' ? 'Invited Manager' : 'Invited Client Admin'),
          role: inviteRoleInput,
          companyId: targetCompanyId || '',
          companyName: assignedCompany || '',
          permissions: getUserEffectivePermissions({ role: inviteRoleInput }),
          status: 'pending',
          isInvitedPending: true,
          inviteToken,
          createdAt: new Date().toISOString(),
          invitedBy: (user as any)?.email || 'admin@picklepoint.com',
        };
        await setDoc(doc(db, 'users', `invited-${inviteToken}`), pendingUserPayload);
      }

      // Optimistically add to users state
      const newPendingUserObj: UserAccount = {
        uid: `invited-${inviteToken}`,
        email: inviteEmailInput.toLowerCase().trim(),
        name: inviteNameInput.trim() || (inviteRoleInput === 'editor' ? 'Invited Editor' : inviteRoleInput === 'manager' ? 'Invited Manager' : 'Invited Client Admin'),
        role: inviteRoleInput,
        companyId: targetCompanyId || '',
        companyName: assignedCompany || '',
        permissions: getUserEffectivePermissions({ role: inviteRoleInput }),
        status: 'pending',
        isInvitedPending: true,
        inviteToken,
        createdAt: new Date().toISOString(),
      };
      setUsers((prev) => [...prev.filter((u) => u.email.toLowerCase() !== newPendingUserObj.email.toLowerCase()), newPendingUserObj]);

      await sendUserInvitationEmail({
        toEmail: inviteEmailInput.toLowerCase().trim(),
        toName: inviteNameInput.trim() || undefined,
        role: inviteRoleInput,
        inviteUrl,
        expiresAt,
        invitedBy: (user as any)?.email || 'admin@picklepoint.com',
        companyName: inviteCompanyNameInput.trim() || undefined,
        customMessage: inviteCustomMessage.trim() || undefined,
        subscriptionPlan: inviteRoleInput === 'client_admin' ? inviteSubscriptionPlan : undefined,
        isTrialClient,
        trialExpiresAt,
        subscriptionExpiresAt,
      });

      setInviteSuccessInfo({
        email: inviteEmailInput.trim(),
        token: inviteToken,
        link: inviteUrl,
        expiresAt,
        role: inviteRoleInput,
      });

      // Refresh users state to immediately render pending invite in Team & Access
      fetchData();

      setInviteEmailInput('');
      setInviteNameInput('');
      setInviteCompanyNameInput('');
      setInviteDepartmentInput('');
      setInviteCustomMessage('');
    } catch (err) {
      console.error('Error sending invitation:', err);
      showModalAlert('Invitation Failed', 'Failed to send invitation. Please check network connection.', 'error');
    } finally {
      setInviteLoading(false);
    }
  };


  const [selectedSuperAdminCompanyId, setSelectedSuperAdminCompanyId] = useState<string | null>(null);

  // Clear stale session/matrix/view states when Super Admin changes company filter
  const isInitialCompanyMount = useRef(true);
  useEffect(() => {
    if (isInitialCompanyMount.current) {
      isInitialCompanyMount.current = false;
      return;
    }
    setSelectedEventForRegs(null);
    setOpenPlayResetKey((prev) => prev + 1);
    setMatchMatrixResetKey((prev) => prev + 1);
    setCourtsResetKey((prev) => prev + 1);
    setBookingsResetKey((prev) => prev + 1);
    setCheckoutsResetKey((prev) => prev + 1);
    setVouchersResetKey((prev) => prev + 1);
    setShortenerResetKey((prev) => prev + 1);
    setUsersResetKey((prev) => prev + 1);

    // Clear active modal and selection states
    setReceiptLightboxImage(null);
    setBookingToCancel(null);
    setBookingToDelete(null);
    setDeleteBookingModalOpen(false);
    setRefundModalBooking(null);
    setManualBookingInitialParams(null);
    setVoucherModalOpen(false);
    setUserModalOpen(false);

    try {
      sessionStorage.removeItem('picklepoint_matrix_event_id');
      sessionStorage.removeItem('picklepoint_selected_openplay_event_id');
      sessionStorage.removeItem('picklepoint_active_matrix_id');
    } catch (e) {}
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('eventId');
      url.searchParams.delete('openplay');
      url.searchParams.delete('openplay_event');
      url.searchParams.delete('matrixId');
      url.searchParams.delete('matrix');
      url.searchParams.delete('view');
      window.history.replaceState(null, '', url.toString());
    } catch (e) {}
  }, [selectedSuperAdminCompanyId]);


  // Organization Profile Settings States
  const [orgProfileName, setOrgProfileName] = useState('');
  const [orgProfilePhone, setOrgProfilePhone] = useState('');
  const [orgAddressLine1, setOrgAddressLine1] = useState('');
  const [orgAddressLine2, setOrgAddressLine2] = useState('');
  const [orgPostalCode, setOrgPostalCode] = useState('');
  const [orgCountry, setOrgCountry] = useState('Philippines');

  const [orgSelectedRegion, setOrgSelectedRegion] = useState('');
  const [orgSelectedProvince, setOrgSelectedProvince] = useState('');
  const [orgSelectedCity, setOrgSelectedCity] = useState('');
  const [orgSelectedBarangay, setOrgSelectedBarangay] = useState('');

  const [orgRegionName, setOrgRegionName] = useState('');
  const [orgProvinceName, setOrgProvinceName] = useState('');
  const [orgCityName, setOrgCityName] = useState('');
  const [orgBarangayName, setOrgBarangayName] = useState('');

  const [orgProvinces, setOrgProvinces] = useState<{ code: string; name: string }[]>([]);
  const [orgCities, setOrgCities] = useState<{ code: string; name: string }[]>([]);
  const [orgBarangays, setOrgBarangays] = useState<{ code: string; name: string }[]>([]);

  const [orgProfileWebsite, setOrgProfileWebsite] = useState('');
  const [orgProfileFacebook, setOrgProfileFacebook] = useState('');
  const [orgProfileInstagram, setOrgProfileInstagram] = useState('');
  const [orgProfileLogoUrl, setOrgProfileLogoUrl] = useState<string | null>(null);
  const [orgSubdomain, setOrgSubdomain] = useState('');
  const [orgOperatingHours, setOrgOperatingHours] = useState<DailyOperatingHoursMap>(DEFAULT_OPERATING_HOURS);

  const handleToggleDayOff = (dayKey: keyof DailyOperatingHoursMap) => {
    setOrgOperatingHours((prev) => {
      const current = prev[dayKey];
      const isCurrentlyDayOff = current.isDayOff ?? !current.isOpen;
      const nextIsDayOff = !isCurrentlyDayOff;
      return {
        ...prev,
        [dayKey]: {
          ...current,
          isDayOff: nextIsDayOff,
          isOpen: !nextIsDayOff,
        },
      };
    });
  };

  const handleDayTimeChange = (dayKey: keyof DailyOperatingHoursMap, field: 'openTime' | 'closeTime', value: string) => {
    setOrgOperatingHours((prev) => ({
      ...prev,
      [dayKey]: {
        ...prev[dayKey],
        [field]: value,
      },
    }));
  };

  const handleApplyMonToAll = () => {
    const mondayConfig = orgOperatingHours.monday;
    setOrgOperatingHours({
      monday: { ...mondayConfig },
      tuesday: { ...mondayConfig },
      wednesday: { ...mondayConfig },
      thursday: { ...mondayConfig },
      friday: { ...mondayConfig },
      saturday: { ...mondayConfig },
      sunday: { ...mondayConfig },
    });
  };

  const processOrgLogoFile = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const img = new Image();
      img.src = base64String;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max_width = 400;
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
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.8);
        setOrgProfileLogoUrl(compressedBase64);
      };
    };
    reader.readAsDataURL(file);
  };

  // Open Play States
  const [openPlayEvents, setOpenPlayEvents] = useState<OpenPlayEvent[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
      return s ? JSON.parse(s).map((e: any) => normalizeOpenPlayEvent(e.id || 'op-' + Date.now(), e)) : [];
    } catch { return []; }
  });
  const [openPlayRegistrations, setOpenPlayRegistrations] = useState<OpenPlayRegistration[]>(() => {
    try {
      const s = localStorage.getItem('picklepoint_openplay_registrations') || sessionStorage.getItem('picklepoint_openplay_registrations');
      return s ? JSON.parse(s) : [];
    } catch { return []; }
  });
  const [openPlayFormOpen, setOpenPlayFormOpen] = useState(false);
  const [openPlayFormReturnToDetails, setOpenPlayFormReturnToDetails] = useState(false);
  const isSavingOpenPlayRef = useRef<boolean>(false);
  const pendingCreateEventIdRef = useRef<string | null>(null);
  const [isSubmittingOpenPlay, setIsSubmittingOpenPlay] = useState<boolean>(false);
  const [editingOpenPlay, setEditingOpenPlay] = useState<OpenPlayEvent | null>(null);
  const [registrationsModalOpen, setRegistrationsModalOpen] = useState(false);
  const [selectedEventForRegs, setSelectedEventForRegs] = useState<OpenPlayEvent | null>(null);

  const handleSetSelectedEventForRegs = (event: OpenPlayEvent | null) => {
    setSelectedEventForRegs(event);
    if (event) {
      if (activeTab === 'openplay') {
        try { sessionStorage.setItem('picklepoint_selected_openplay_event_id', event.id); } catch (e) {}
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('openplay_event', event.id);
          window.history.replaceState(null, '', url.toString());
        } catch (e) {}
      }
    } else {
      try { sessionStorage.removeItem('picklepoint_selected_openplay_event_id'); } catch (e) {}
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('openplay_event');
        window.history.replaceState(null, '', url.toString());
      } catch (e) {}
    }
  };

  // Auto-restore selected Open Play event details view on page refresh (only on openplay tab)
  useEffect(() => {
    if (activeTab !== 'openplay') return;
    if (openPlayEvents.length > 0 && !selectedEventForRegs) {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const paramId = urlParams.get('openplay_event') || urlParams.get('eventId') || urlParams.get('event');
        const savedId = paramId || sessionStorage.getItem('picklepoint_selected_openplay_event_id');

        if (savedId) {
          const matched = openPlayEvents.find(e => e.id === savedId);
          if (matched) {
            setSelectedEventForRegs(matched);
          }
        }
      } catch (e) {}
    }
  }, [openPlayEvents, activeTab, selectedEventForRegs]);

  const [manualOpenPlayModalState, setManualOpenPlayModalState] = useState<{
    isOpen: boolean;
    event: OpenPlayEvent | null;
  }>({
    isOpen: false,
    event: null,
  });

  const handleSaveManualOpenPlayRegistration = async (payload: any) => {
    const targetEvent = openPlayEvents.find(e => e.id === payload.eventId);
    if (targetEvent) {
      const activeRegs = openPlayRegistrations.filter(r => r.eventId === targetEvent.id && r.status !== 'cancelled');
      const totalRegHeadcount = activeRegs.reduce((sum, r) => sum + (r.playerCount || (1 + (r.guestCount || 0))), 0);
      const absentCount = (() => {
        try {
          const saved = localStorage.getItem('picklepoint_openplay_attendance');
          if (!saved) return 0;
          const attMap = JSON.parse(saved);
          return Object.values(attMap).filter((val) => val === 'absent').length;
        } catch {
          return 0;
        }
      })();
      const currentHeadcount = Math.max(0, totalRegHeadcount - absentCount);
      const maxCapacity = targetEvent.maxParticipants || 16;
      const requestedHeadcount = payload.playerCount || 1;
      if (currentHeadcount + requestedHeadcount > maxCapacity) {
        throw new Error(`This Open Play session is fully booked (${currentHeadcount}/${maxCapacity} active spots filled). Cannot add more players.`);
      }
    }

    let regId = `reg_manual_${Date.now()}`;
    if (isFirebaseConfigured && db) {
      const regDocRef = doc(collection(db, 'openplay_registrations'));
      regId = regDocRef.id;
    }
    const resolvedBookingRef =
      payload.bookingReference || `OP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const resolvedCompanyId =
      payload.companyId || targetEvent?.companyId || (user as any)?.companyId || '';
    const resolvedCompanyName =
      payload.companyName || targetEvent?.companyName || (user as any)?.companyName || '';
    const resolvedPlayerEmail = (payload.playerEmail || payload.userEmail || '').trim();
    const matchedPlayerAcc = resolvedPlayerEmail
      ? users.find((u) => (u.email || '').trim().toLowerCase() === resolvedPlayerEmail.toLowerCase())
      : undefined;
    const resolvedPlayerUid = payload.playerUid || payload.userId || matchedPlayerAcc?.uid || undefined;

    const finalPayload = {
      ...payload,
      id: regId,
      bookingReference: resolvedBookingRef,
      companyId: resolvedCompanyId,
      companyName: resolvedCompanyName,
      playerUid: resolvedPlayerUid,
      userId: resolvedPlayerUid,
    };
    const cleanPayload = Object.fromEntries(
      Object.entries(finalPayload).filter(([_, v]) => v !== undefined)
    );

    const correspondingBooking: any = {
      id: regId,
      bookingReference: resolvedBookingRef,
      bookingType: 'open_play',
      openPlayEventId: targetEvent?.id || payload.eventId,
      openPlayTitle: targetEvent?.title || payload.eventTitle,
      courtId: targetEvent?.courtIds?.[0] || targetEvent?.id || payload.eventId,
      courtName: `${targetEvent?.title || payload.eventTitle} (Open Play)`,
      companyId: resolvedCompanyId,
      ownerCompanyName: resolvedCompanyName,
      ownerEmail: targetEvent?.createdByEmail || (targetEvent as any)?.ownerEmail || currentUserEmail || '',
      date: targetEvent?.eventDate || payload.eventDate,
      slots: [
        targetEvent?.startTime && targetEvent?.endTime
          ? `${targetEvent.startTime} - ${targetEvent.endTime}`
          : 'Open Play Session',
      ],
      rentals: [],
      totalCost: Number(payload.totalAmountPaid ?? payload.registrationFee ?? 0) || 0,
      playerCount: payload.playerCount || 1,
      guestCount: payload.guestCount || 0,
      guests: payload.guests || [],
      guestNames: payload.guestNames || [],
      guestEmails: payload.guestEmails || [],
      userId: resolvedPlayerUid || '',
      userName: payload.playerName || payload.userName || 'Walk-in Player',
      userEmail: resolvedPlayerEmail,
      userPhone: payload.playerPhone || payload.userPhone || '',
      user: {
        uid: resolvedPlayerUid || '',
        name: payload.playerName || payload.userName || 'Walk-in Player',
        email: resolvedPlayerEmail,
        phone: payload.playerPhone || payload.userPhone || '',
      },
      paymentMethod: payload.paymentMethod || 'cash',
      paymentStatus: payload.paymentStatus || 'paid',
      status: payload.status || (payload.paymentStatus === 'paid' ? 'approved' : 'pending'),
      gcashReferenceNumber: payload.gcashReferenceNumber || 'CASH-WALKIN',
      isManualBooking: true,
      adminNotes: payload.adminNotes || '',
      createdAt: payload.createdAt || new Date().toISOString(),
    };
    const cleanBookingPayload = Object.fromEntries(
      Object.entries(correspondingBooking).filter(([_, v]) => v !== undefined)
    );

    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'openplay_registrations', regId), cleanPayload);
        await setDoc(doc(db, 'bookings', regId), cleanBookingPayload);
      }
      const localStr = localStorage.getItem('picklepoint_openplay_registrations') || sessionStorage.getItem('picklepoint_openplay_registrations');
      const localRegs = localStr ? JSON.parse(localStr) as OpenPlayRegistration[] : [];
      const dedupedLocalRegs = [...localRegs.filter((r) => r.id !== regId), finalPayload];
      try { localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(dedupedLocalRegs)); } catch (e) {}
      try { sessionStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(dedupedLocalRegs)); } catch (e) {}

      try {
        const localBookingsStr = localStorage.getItem('picklepoint_bookings');
        const localBookings = localBookingsStr ? JSON.parse(localBookingsStr) : [];
        if (Array.isArray(localBookings)) {
          const dedupedLocalBookings = [cleanBookingPayload, ...localBookings.filter((b: any) => b.id !== regId)];
          localStorage.setItem('picklepoint_bookings', JSON.stringify(dedupedLocalBookings));
        }
      } catch (e) {}

      setOpenPlayRegistrations(prev => [...prev.filter(r => r.id !== regId), finalPayload]);
      setBookings(prev => [cleanBookingPayload as any, ...prev.filter(b => b.id !== regId)]);
    } catch (err: any) {
      console.error('Failed to save manual open play registration:', err);
      throw new Error(err?.message || 'Failed to save manual registration.', { cause: err });
    }
  };

  const [rosterModalViewMode, setRosterModalViewMode] = useState<'cards' | 'list' | 'table'>('cards');
  const [rosterSearchQuery, setRosterSearchQuery] = useState('');
  const [rosterFilterRole, setRosterFilterRole] = useState<'all' | 'primary' | 'guest'>('all');

  // Form states for Open Play Event creation/edit
  const [openPlayTitle, setOpenPlayTitle] = useState('');
  const [openPlayLocation, setOpenPlayLocation] = useState('');
  const [openPlayDate, setOpenPlayDate] = useState('');
  const [openPlayStartTime, setOpenPlayStartTime] = useState('18:00');
  const [openPlayEndTime, setOpenPlayEndTime] = useState('21:00');
  const [openPlayCategory, setOpenPlayCategory] = useState<'Beginner' | 'Intermediate' | 'Advanced' | 'Open to All' | 'Doubles' | 'Singles'>('Open to All');
  const [openPlaySkillLevel, setOpenPlaySkillLevel] = useState<string>('All Skill Levels');
  const [openPlayHostPhone, setOpenPlayHostPhone] = useState<string>('');
  const [openPlayDescription, setOpenPlayDescription] = useState('');
  const [openPlayPosterUrl, setOpenPlayPosterUrl] = useState<string | null>(null);
  const [openPlayRulesPosters, setOpenPlayRulesPosters] = useState<string[]>([]);
  const [openPlayMaxParticipants, setOpenPlayMaxParticipants] = useState(16);
  const [openPlayFee, setOpenPlayFee] = useState(250);
  const [openPlayGcashAccountId, setOpenPlayGcashAccountId] = useState('');
  const [openPlayCourtIds, setOpenPlayCourtIds] = useState<string[]>([]);
  const [openPlayRotationRule, setOpenPlayRotationRule] = useState<'winners_stay' | 'all_4_rotate' | 'split_winners'>('winners_stay');
  const [openPlayStatusSetting, setOpenPlayStatusSetting] = useState<'draft' | 'active'>('draft');
  const [isDuprOpenPlay, setIsDuprOpenPlay] = useState<boolean>(false);
  
  // Recurring / Looping Event States
  const [isRecurringEnabled, setIsRecurringEnabled] = useState<boolean>(false);
  const [recurringDays, setRecurringDays] = useState<string[]>(['tuesday']);
  const [recurringWeeksCount, setRecurringWeeksCount] = useState<number>(4);

  const calculateRecurringDates = (startDateStr: string, selectedDays: string[], weeksCount: number): string[] => {
    if (!startDateStr || selectedDays.length === 0 || weeksCount <= 0) return [startDateStr];
    
    const daysMap: { [key: string]: number } = {
      sunday: 0,
      monday: 1,
      tuesday: 2,
      wednesday: 3,
      thursday: 4,
      friday: 5,
      saturday: 6,
    };
    
    const targetDayIndices = selectedDays.map(d => daysMap[d.toLowerCase()]).filter(idx => idx !== undefined);
    if (targetDayIndices.length === 0) return [startDateStr];
    
    const dates: string[] = [];
    let start = new Date(startDateStr + 'T00:00:00');
    if (isNaN(start.getTime())) {
      start = new Date(startDateStr);
    }
    if (isNaN(start.getTime())) {
      start = new Date();
    }
    const totalDaysToScan = Math.max(1, weeksCount) * 7;
    
    for (let offset = 0; offset < totalDaysToScan; offset++) {
      const cur = new Date(start);
      cur.setDate(cur.getDate() + offset);
      const dayOfWeek = cur.getDay();
      if (targetDayIndices.includes(dayOfWeek)) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, '0');
        const d = String(cur.getDate()).padStart(2, '0');
        dates.push(`${y}-${m}-${d}`);
      }
    }
    
    const uniqueDates = Array.from(new Set(dates));
    return uniqueDates.length > 0 ? uniqueDates : [startDateStr];
  };

  const handleToggleRecurringDay = (dayKey: string) => {
    setRecurringDays(prev => 
      prev.includes(dayKey)
        ? (prev.length > 1 ? prev.filter(d => d !== dayKey) : prev)
        : [...prev, dayKey]
    );
  };

  const handleToggleOpenPlayCourt = (courtId: string) => {
    setOpenPlayCourtIds(prev => 
      prev.includes(courtId) ? prev.filter(id => id !== courtId) : [...prev, courtId]
    );
  };

  const userObj = user as { companyId?: string; companyName?: string; invitedBy?: string; role?: string } | null;
  const isGenericStubComp = (c: any) =>
    !c ||
    !c.name ||
    c.name.trim().toLowerCase() === 'picklepoint venue' ||
    c.name.trim().toLowerCase() === 'book picklecourt venue';

  const matchedCompanies = companies.filter((c) => 
    (c.clientAdminEmail && currentUserEmail && c.clientAdminEmail.toLowerCase() === currentUserEmail.toLowerCase()) ||
    (userObj?.companyId && c.id === userObj.companyId) ||
    (c.id && currentUserUid && c.id === currentUserUid) ||
    (userObj?.companyName && c.name && c.name.toLowerCase() === userObj.companyName.toLowerCase()) ||
    (c.clientAdminEmail && userObj?.invitedBy && c.clientAdminEmail.toLowerCase() === userObj.invitedBy.toLowerCase())
  );

  const currentCompany =
    matchedCompanies.find((c) => !isGenericStubComp(c) && c.logoUrl) ||
    matchedCompanies.find((c) => !isGenericStubComp(c)) ||
    matchedCompanies[0];

  const myCompany = currentCompany;
  const effectiveOrgName = (!isGenericStubComp(myCompany) ? myCompany?.name : '') || userObj?.companyName || myCompany?.name || 'PickleZone1';

  useEffect(() => {
    if (!isSuperAdmin && (isSubscriptionExpired(currentCompany) || isSubscriptionExpired(user as any))) {
      const allowedTabs: AdminTab[] = ['users', 'checkouts', 'settings'];
      if (!allowedTabs.includes(activeTab)) {
        setActiveTab('settings');
        setSettingsSubTab('subscription');
      } else if (activeTab === 'settings' && settingsSubTab !== 'subscription') {
        setSettingsSubTab('subscription');
      }
    }
  }, [isSuperAdmin, currentCompany, user, activeTab, settingsSubTab]);

  const availableAdminCourts = (() => {
    const hostEmail = currentUserEmail.trim().toLowerCase();
    const hostCompanyId = currentCompany?.id || userObj?.companyId;
    const hostCompName = (currentCompany?.name || userObj?.companyName || '').trim().toLowerCase();
    const inviterEmail = (currentCompany?.clientAdminEmail || userObj?.invitedBy || '').trim().toLowerCase();
    const isGenericPlaceholder = !hostCompName || hostCompName === 'picklepoint venue' || hostCompName === 'book picklecourt venue';

    const matched = courts.filter((c) => {
      // 1. Direct Owner UID match
      if (c.ownerId && currentUserUid && currentUserUid !== 'unknown' && c.ownerId === currentUserUid) return true;

      // 2. Direct Owner Email or Creator Email match
      if (hostEmail) {
        if (c.ownerEmail && c.ownerEmail.trim().toLowerCase() === hostEmail) return true;
        if (c.createdByEmail && c.createdByEmail.trim().toLowerCase() === hostEmail) return true;
      }

      // 3. Inviter (Client Admin) email match for staff
      if (inviterEmail) {
        if (c.ownerEmail && c.ownerEmail.trim().toLowerCase() === inviterEmail) return true;
        if (c.createdByEmail && c.createdByEmail.trim().toLowerCase() === inviterEmail) return true;
      }

      // 4. Company ID match
      if (hostCompanyId && c.companyId && c.companyId === hostCompanyId) return true;

      // 5. Company Name match
      if (!isGenericPlaceholder) {
        if (c.ownerCompanyName && c.ownerCompanyName.trim().toLowerCase() === hostCompName) return true;
        if (c.companyName && c.companyName.trim().toLowerCase() === hostCompName) return true;
      }

      return false;
    });

    if (matched.length > 0) return matched;
    if (!isSuperAdmin) return [];
    if (isSuperAdmin && !currentCompany) return courts;
    return [];
  })();



  const handleSelectAllOpenPlayCourts = () => {
    const targetCourts = availableAdminCourts;
    setOpenPlayCourtIds(targetCourts.map(c => c.id));
  };

  const handleDeselectAllOpenPlayCourts = () => {
    setOpenPlayCourtIds([]);
  };

  const processOpenPlayPosterFile = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const img = new Image();
      img.src = base64String;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max_width = 800;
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
        setOpenPlayPosterUrl(compressedBase64);
      };
    };
    reader.readAsDataURL(file);
  };

  const handleOpenCreateOpenPlay = () => {
    if (isSuperAdmin) {
      showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Open Play events and cannot create sessions.', 'warning');
      return;
    }

    const targetCourts = availableAdminCourts;
    if (targetCourts.length === 0) {
      showModalAlert('Court Required', "You must create at least 1 court for your venue before creating an Open Play session. Please add a court in the Courts tab first.", 'warning');
      setActiveTab('courts');
      return;
    }

    const today = new Date();
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const currentDayName = dayNames[today.getDay()];
    const ownerHostPhone = myCompany?.phone || (myCompany as any)?.hostPhone || (user as any)?.phone || '';

    // Assign stable event ID for this modal session to guarantee submission idempotency
    pendingCreateEventIdRef.current = `op-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    isSavingOpenPlayRef.current = false;
    setIsSubmittingOpenPlay(false);

    setEditingOpenPlay(null);
    setOpenPlayTitle('');
    // Automatically select court only if 1 court is available; if > 1 court, leave empty for explicit host selection
    setOpenPlayCourtIds(targetCourts.length === 1 ? [targetCourts[0].id] : []);
    setOpenPlayLocation(targetCourts[0]?.location || myCompany?.address || myCompany?.name || '');
    setOpenPlayDate(today.toISOString().split('T')[0]);
    setOpenPlayStartTime('18:00');
    setOpenPlayEndTime('21:00');
    setOpenPlayCategory('Open to All');
    setOpenPlaySkillLevel('All Skill Levels');
    setOpenPlayHostPhone(ownerHostPhone);
    setOpenPlayDescription('');
    setOpenPlayPosterUrl(null);
    setOpenPlayRulesPosters([]);
    setOpenPlayMaxParticipants(16);
    setOpenPlayFee(250);
    setOpenPlayGcashAccountId(personalAccounts[0]?.id || 'global');
    setOpenPlayRotationRule('winners_stay');
    setOpenPlayStatusSetting('draft');
    setIsDuprOpenPlay(false);
    setIsRecurringEnabled(false);
    setRecurringDays([currentDayName || 'tuesday']);
    setRecurringWeeksCount(4);
    setOpenPlayFormReturnToDetails(false);
    setOpenPlayFormOpen(true);
  };

  const handleCloseOpenPlayForm = () => {
    setOpenPlayFormOpen(false);
    if (!openPlayFormReturnToDetails) {
      setSelectedEventForRegs(null);
    }
    setOpenPlayFormReturnToDetails(false);
    setEditingOpenPlay(null);
  };

  const handleOpenEditOpenPlay = (event: OpenPlayEvent) => {
    if (isSuperAdmin) {
      showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Open Play events and cannot edit sessions.', 'warning');
      return;
    }

    isSavingOpenPlayRef.current = false;
    setIsSubmittingOpenPlay(false);
    pendingCreateEventIdRef.current = null;
    const targetCourts = availableAdminCourts;
    const eventDay = event.eventDate ? new Date(event.eventDate + 'T00:00:00').getDay() : 0;
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const ownerHostPhone = event.hostPhone || myCompany?.phone || (myCompany as any)?.hostPhone || (user as any)?.phone || '';

    setEditingOpenPlay(event);
    setOpenPlayTitle(event.title);
    setOpenPlayCourtIds(
      event.courtIds && event.courtIds.length > 0 
        ? event.courtIds 
        : (targetCourts.length === 1 ? [targetCourts[0].id] : [])
    );
    setOpenPlayLocation(event.location || targetCourts[0]?.location || myCompany?.address || '');
    setOpenPlayDate(event.eventDate);
    setOpenPlayStartTime(event.startTime);
    setOpenPlayEndTime(event.endTime);
    setOpenPlayCategory(event.category);
    setOpenPlaySkillLevel(event.skillLevel || 'All Skill Levels');
    setOpenPlayHostPhone(ownerHostPhone);
    setOpenPlayRotationRule(event.rotationRule || 'winners_stay');
    setOpenPlayStatusSetting(event.status === 'draft' ? 'draft' : 'active');
    setOpenPlayDescription(event.description);
    setOpenPlayPosterUrl(event.posterImageUrl || null);
    setOpenPlayRulesPosters(Array.isArray(event.rulesPosterUrls) ? event.rulesPosterUrls.slice(0, 3) : []);
    setOpenPlayMaxParticipants(event.maxParticipants);
    setOpenPlayFee(event.registrationFee);
    
    // Match GCash Account selection by ID or fallback to matching Account Name (gcashName)
    let selectedAccId = event.gcashAccountId || 'global';
    if ((!event.gcashAccountId || event.gcashAccountId === 'global') && event.gcashName && personalAccounts.length > 0) {
      const nameMatch = personalAccounts.find(p => p.gcashName?.toLowerCase() === event.gcashName?.toLowerCase());
      if (nameMatch) {
        selectedAccId = nameMatch.id;
      }
    }
    setOpenPlayGcashAccountId(selectedAccId);
    
    setIsDuprOpenPlay(Boolean(event.isDupr));
    setIsRecurringEnabled(event.isRecurring || false);
    setRecurringDays([dayNames[eventDay] || 'tuesday']);
    setRecurringWeeksCount(4);
    setOpenPlayFormReturnToDetails(Boolean(selectedEventForRegs));
    setOpenPlayFormOpen(true);
  };

  const handleSaveOpenPlayEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingOpenPlayRef.current) {
      console.warn('⚠️ [OpenPlay Save] Event save already in progress. Ignoring duplicate submission.');
      return;
    }
    isSavingOpenPlayRef.current = true;
    setIsSubmittingOpenPlay(true);

    if (!openPlayTitle.trim() || !openPlayDate) {
      alert("Please fill in event title and date.");
      isSavingOpenPlayRef.current = false;
      setIsSubmittingOpenPlay(false);
      return;
    }

    const targetCourts = availableAdminCourts;
    let finalCourtIds = openPlayCourtIds;
    if (finalCourtIds.length === 0 && targetCourts.length > 0) {
      finalCourtIds = targetCourts.map(c => c.id);
    }

    const selectedCourtObjects = courts.filter(c => finalCourtIds.includes(c.id));
    const selectedCourtNames = selectedCourtObjects.map(c => c.name);

    let selectedGcashName = globalGcashNameSetting || effectiveOrgName || 'Facility';
    let selectedGcashNumber = globalGcashNumberSetting || '';
    let selectedGcashQr = globalGcashQrSetting || '';

    if (openPlayGcashAccountId && openPlayGcashAccountId !== 'global') {
      const foundPersonal = personalAccounts.find(p => p.id === openPlayGcashAccountId);
      if (foundPersonal) {
        selectedGcashName = foundPersonal.gcashName;
        selectedGcashNumber = foundPersonal.gcashNumber;
        selectedGcashQr = foundPersonal.gcashQrCode;
      }
    }

    const resolvedLocation = openPlayLocation.trim() || selectedCourtObjects[0]?.location || myCompany?.address || '';

    // CASE A: RECURRING BATCH GENERATION (Creation Mode)
    if (isRecurringEnabled && !editingOpenPlay) {
      const generatedDates = calculateRecurringDates(openPlayDate, recurringDays, recurringWeeksCount);
      const groupId = 'rg-' + Date.now();
      const formattedDaysLabel = recurringDays.map(d => d.charAt(0).toUpperCase() + d.slice(1)).join(', ');
      const recurrencePatternLabel = `Every ${formattedDaysLabel} (${recurringWeeksCount} Wks)`;

      const newEventsBatch: OpenPlayEvent[] = generatedDates.map((dateStr, idx) => ({
        id: `op-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        title: openPlayTitle.trim(),
        location: resolvedLocation,
        eventDate: dateStr,
        startTime: openPlayStartTime,
        endTime: openPlayEndTime,
        category: openPlayCategory,
        skillLevel: openPlaySkillLevel,
        hostPhone: openPlayHostPhone.trim() || undefined,
        description: openPlayDescription.trim(),
        posterImageUrl: openPlayPosterUrl || undefined,
        rulesPosterUrls: openPlayRulesPosters.length > 0 ? openPlayRulesPosters.slice(0, 3) : [],
        maxParticipants: Number(openPlayMaxParticipants) || 16,
        registrationFee: Number(openPlayFee) || 0,
        gcashAccountId: openPlayGcashAccountId,
        gcashName: selectedGcashName,
        gcashNumber: selectedGcashNumber,
        gcashQrCode: selectedGcashQr,
        companyId: myCompany?.id,
        companyName: myCompany?.name || (user as any)?.companyName,
        companyLogoUrl: myCompany?.logoUrl || (user as any)?.companyLogoUrl || (user as any)?.logoUrl,
        createdByUid: currentUserUid,
        createdByEmail: currentUserEmail,
        createdAt: new Date().toISOString(),
        status: isEventExpired(dateStr, openPlayEndTime) ? 'expired' : openPlayStatusSetting,
        rotationRule: openPlayRotationRule,
        courtIds: finalCourtIds,
        courtNames: selectedCourtNames,
        isRecurring: true,
        recurrencePattern: recurrencePatternLabel,
        recurrenceGroupId: groupId,
        isDupr: isDuprOpenPlay,
      }));

      setActionLoading('batch');
      try {
        if (isFirebaseConfigured && db) {
          for (const ev of newEventsBatch) {
            try {
              const cleanEv = Object.fromEntries(Object.entries(ev).filter(([_, v]) => v !== undefined));
              await setDoc(doc(db, 'openplay_events', ev.id), cleanEv);
            } catch (cloudErr) {
              console.warn('Firestore openplay batch event save failed:', cloudErr);
            }
          }
        }

        const localStr = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
        const localEvents = localStr ? JSON.parse(localStr) as OpenPlayEvent[] : [];
        localEvents.push(...newEventsBatch);
        try { localStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvents)); } catch (e) {}
        try { sessionStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvents)); } catch (e) {}
        try { window.dispatchEvent(new Event('openplay_updated')); } catch (e) {}

        setOpenPlayEvents(prev => [...prev, ...newEventsBatch]);
        setOpenPlayFormOpen(false);
        setOpenPlayFormReturnToDetails(false);
        setEditingOpenPlay(null);
      } catch (err) {
        console.error('Failed to save recurring events:', err);
        alert('Failed to save recurring events: ' + (err as Error).message);
      } finally {
        setActionLoading(null);
        isSavingOpenPlayRef.current = false;
        setIsSubmittingOpenPlay(false);
      }
      return;
    }

    // CASE B: SINGLE EVENT SAVE (Create or Edit)
    // Use pre-assigned pendingCreateEventIdRef to guarantee idempotency across rapid submits
    const eventId = editingOpenPlay
      ? editingOpenPlay.id
      : (pendingCreateEventIdRef.current || `op-${Date.now()}`);
    const isPast = isEventExpired(openPlayDate, openPlayEndTime);

    // Conflict Check: Alert admin if private court bookings exist during proposed Open Play hours
    const parseTimeHour = (tStr?: string): number => {
      if (!tStr) return 0;
      const trimmed = tStr.trim();
      const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
      if (match12) {
        let h = parseInt(match12[1], 10);
        const pm = match12[3].toUpperCase() === 'PM';
        if (pm && h < 12) h += 12;
        if (!pm && h === 12) h = 0;
        return h;
      }
      if (trimmed.includes(':')) {
        const parts = trimmed.split(':');
        let h = parseInt(parts[0], 10) || 0;
        if (trimmed.toLowerCase().includes('pm') && h < 12) h += 12;
        if (trimmed.toLowerCase().includes('am') && h === 12) h = 0;
        return h;
      }
      return parseInt(trimmed, 10) || 0;
    };

    const existingConflicts = bookings.filter(b => {
      if (b.status === 'cancelled' || b.type === 'open_play' || b.type === 'openplay' || b.openPlayEventId) return false;
      if (b.date !== openPlayDate) return false;
      const isCourtMatch = finalCourtIds.length === 0 || finalCourtIds.includes(b.courtId);
      if (!isCourtMatch) return false;

      const startH = parseTimeHour(openPlayStartTime);
      const endH = parseTimeHour(openPlayEndTime);
      return b.slots?.some(s => {
        const slotStart = parseTimeHour(s.split(' - ')[0]);
        return slotStart >= startH && slotStart < endH;
      });
    });

    if (existingConflicts.length > 0) {
      const conflictMsg = `Notice: ${existingConflicts.length} existing private court reservation(s) overlap with this Open Play schedule on ${openPlayDate} (${openPlayStartTime} - ${openPlayEndTime}).\n\nThose overlapping hours will be reserved for Open Play. Do you wish to proceed?`;
      if (!confirm(conflictMsg)) {
        isSavingOpenPlayRef.current = false;
        setIsSubmittingOpenPlay(false);
        return;
      }
    }

    const payload: OpenPlayEvent = {
      id: eventId,
      title: openPlayTitle.trim(),
      location: resolvedLocation,
      eventDate: openPlayDate,
      startTime: openPlayStartTime,
      endTime: openPlayEndTime,
      category: openPlayCategory,
      skillLevel: openPlaySkillLevel,
      hostPhone: openPlayHostPhone.trim() || undefined,
      rotationRule: openPlayRotationRule,
      description: openPlayDescription.trim(),
      posterImageUrl: openPlayPosterUrl || undefined,
      rulesPosterUrls: openPlayRulesPosters.slice(0, 3),
      maxParticipants: Number(openPlayMaxParticipants) || 16,
      registrationFee: Number(openPlayFee) || 0,
      gcashAccountId: openPlayGcashAccountId,
      gcashName: selectedGcashName,
      gcashNumber: selectedGcashNumber,
      gcashQrCode: selectedGcashQr,
      companyId: myCompany?.id,
      companyName: myCompany?.name || (user as any)?.companyName,
      companyLogoUrl: myCompany?.logoUrl || (user as any)?.companyLogoUrl || (user as any)?.logoUrl,
      createdByUid: currentUserUid,
      createdByEmail: currentUserEmail,
      createdAt: editingOpenPlay ? editingOpenPlay.createdAt : new Date().toISOString(),
      status: openPlayStatusSetting === 'draft' ? 'draft' : (isPast ? 'expired' : openPlayStatusSetting),
      courtIds: finalCourtIds,
      courtNames: selectedCourtNames,
      isRecurring: editingOpenPlay?.isRecurring || isRecurringEnabled,
      recurrencePattern: editingOpenPlay?.recurrencePattern,
      recurrenceGroupId: editingOpenPlay?.recurrenceGroupId,
      isDupr: isDuprOpenPlay
    };

    setActionLoading(eventId);
    console.log('💾 [OpenPlay Event Save] Saving OP ID:', eventId, payload);
    try {
      if (isFirebaseConfigured && db) {
        try {
          const cleanPayload = Object.fromEntries(Object.entries(payload).filter(([_, v]) => v !== undefined));
          await setDoc(doc(db, 'openplay_events', eventId), cleanPayload, { merge: true });
          console.log('☁️ [Firestore OpenPlay Save Success] Saved OP ID to cloud:', eventId);
        } catch (cloudErr) {
          console.warn('Firestore openplay event save failed, persisting locally:', cloudErr);
        }
      }

      const localStr = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
      const localEvents = localStr ? JSON.parse(localStr) as OpenPlayEvent[] : [];
      const existingIdx = localEvents.findIndex(e => e.id === eventId);
      if (existingIdx >= 0) {
        localEvents[existingIdx] = payload;
      } else {
        localEvents.push(payload);
      }
      try { localStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvents)); } catch (e) {}
      try { sessionStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvents)); } catch (e) {}
      try { window.dispatchEvent(new Event('openplay_updated')); } catch (e) {}

      // Deduplicate state: update in-place if existing, otherwise append
      setOpenPlayEvents(prev => {
        const exists = prev.some(e => e.id === eventId);
        if (exists) {
          return prev.map(e => e.id === eventId ? payload : e);
        }
        return [...prev, payload];
      });
      if (selectedEventForRegs && selectedEventForRegs.id === eventId) {
        setSelectedEventForRegs(payload);
      }
      setOpenPlayFormOpen(false);
      setOpenPlayFormReturnToDetails(false);
      setEditingOpenPlay(null);
    } catch (err) {
      console.error('Failed to save open play event:', err);
      alert('Failed to save event: ' + (err as Error).message);
    } finally {
      setActionLoading(null);
      isSavingOpenPlayRef.current = false;
      setIsSubmittingOpenPlay(false);
    }
  };

  const handleCopyShareableLink = (eventId: string) => {
    const shareableUrl = `${window.location.origin}/?openplay=${eventId}`;
    navigator.clipboard.writeText(shareableUrl);
  };

  const handleToggleEventStatus = async (event: OpenPlayEvent) => {
    if (isSuperAdmin) {
      showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Open Play events and cannot modify session status.', 'warning');
      return;
    }
    const newStatus = event.status === 'draft' ? 'active' : 'draft';
    const updatedPayload: OpenPlayEvent = {
      ...event,
      status: newStatus,
    };

    setActionLoading(event.id);
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'openplay_events', event.id), updatedPayload, { merge: true });
      }
      const localStr = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
      const localEvs = localStr ? JSON.parse(localStr) as OpenPlayEvent[] : [];
      const existingIdx = localEvs.findIndex((e: any) => e.id === event.id);
      if (existingIdx >= 0) {
        localEvs[existingIdx] = updatedPayload;
      } else {
        localEvs.push(updatedPayload);
      }
      try { localStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvs)); } catch (e) {}
      try { sessionStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvs)); } catch (e) {}
      setOpenPlayEvents(prev => prev.map(e => e.id === event.id ? updatedPayload : e));
      if (selectedEventForRegs && selectedEventForRegs.id === event.id) {
        setSelectedEventForRegs(updatedPayload);
      }
    } catch (err) {
      console.error('Failed to update event status:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateOpenPlayRulesPosters = async (eventId: string, rulesPosterUrls: string[]) => {
    const cleanPosters = rulesPosterUrls.slice(0, 3);
    const targetEvent = openPlayEvents.find((e) => e.id === eventId) || selectedEventForRegs;
    if (!targetEvent) return;

    const updatedPayload: OpenPlayEvent = {
      ...targetEvent,
      rulesPosterUrls: cleanPosters,
    };

    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'openplay_events', eventId), { rulesPosterUrls: cleanPosters }, { merge: true });
      }
      const localStr = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
      const localEvs = localStr ? (JSON.parse(localStr) as OpenPlayEvent[]) : [];
      const existingIdx = localEvs.findIndex((e) => e.id === eventId);
      if (existingIdx >= 0) {
        localEvs[existingIdx] = updatedPayload;
      } else {
        localEvs.push(updatedPayload);
      }
      try { localStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvs)); } catch (e) {}
      try { sessionStorage.setItem('picklepoint_openplay_events', JSON.stringify(localEvs)); } catch (e) {}
      try { window.dispatchEvent(new Event('openplay_updated')); } catch (e) {}

      setOpenPlayEvents((prev) => prev.map((e) => (e.id === eventId ? updatedPayload : e)));
      if (selectedEventForRegs && selectedEventForRegs.id === eventId) {
        setSelectedEventForRegs(updatedPayload);
      }
    } catch (err) {
      console.error('Failed to update Open Play rules posters:', err);
      throw err;
    }
  };

  const handleDuplicateOpenPlayEvent = (event: OpenPlayEvent) => {
    if (isSuperAdmin) {
      showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Open Play events and cannot duplicate sessions.', 'warning');
      return;
    }
    pendingCreateEventIdRef.current = `op-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    isSavingOpenPlayRef.current = false;
    setIsSubmittingOpenPlay(false);
    setEditingOpenPlay(null);
    setOpenPlayTitle(`${event.title} (Copy)`);
    setOpenPlayCategory(event.category);
    setOpenPlaySkillLevel(event.skillLevel || 'All Skill Levels');
    setOpenPlayHostPhone(event.hostPhone || myCompany?.phone || (user as any)?.phone || '');
    setOpenPlayRotationRule(event.rotationRule || 'winners_stay');
    setOpenPlayDescription(event.description || '');
    setOpenPlayPosterUrl(event.posterImageUrl || null);
    setOpenPlayRulesPosters(Array.isArray(event.rulesPosterUrls) ? event.rulesPosterUrls.slice(0, 3) : []);
    setOpenPlayMaxParticipants(event.maxParticipants || 16);
    setOpenPlayFee(event.registrationFee || 0);
    setOpenPlayGcashAccountId(event.gcashAccountId || 'global');
    setOpenPlayCourtIds(event.courtIds || []);
    setOpenPlayLocation(event.location || '');
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    setOpenPlayDate(`${yyyy}-${mm}-${dd}`);
    setOpenPlayStartTime(event.startTime || '18:00');
    setOpenPlayEndTime(event.endTime || '21:00');
    setIsRecurringEnabled(false);
    setOpenPlayFormReturnToDetails(Boolean(selectedEventForRegs));
    setOpenPlayFormOpen(true);
  };

  const handleExportOpenPlayRoster = (event: OpenPlayEvent) => {
    const eventRegs = openPlayRegistrations.filter(r => r.eventId === event.id);
    if (eventRegs.length === 0) {
      alert(`No registrations recorded for "${event.title}".`);
      return;
    }
    
    const headers = ['Attendee Name', 'Participant Role', 'DUPR ID', 'DUPR Rate', 'Host Player', 'Email', 'Phone', 'GCash Reference', 'Payment Status', 'Registration Status', 'Date Registered'];
    
    const rows: (string | number)[][] = [];
    
    eventRegs.forEach(r => {
      const primaryName = r.playerName || r.userName || 'Player';
      const primaryEmail = r.playerEmail || r.userEmail || '';
      const primaryPhone = r.playerPhone || r.userPhone || '';
      const primaryDupr = r.adminDuprId || r.duprId || (r as any).user?.duprId || '';
      const primaryDuprRating = r.adminDuprRating || r.duprRating || (r as any).user?.duprRating || '';
      const gcashRef = r.gcashReferenceNumber || '';
      const paymentStatus = r.paymentStatus || 'pending';
      const status = r.status || 'pending';
      const dateReg = r.createdAt || '';

      // Primary Player row
      rows.push([
        `"${primaryName.replace(/"/g, '""')}"`,
        '"Primary Player"',
        `"${primaryDupr.replace(/"/g, '""')}"`,
        `"${primaryDuprRating.replace(/"/g, '""')}"`,
        '"-"',
        `"${primaryEmail.replace(/"/g, '""')}"`,
        `"${primaryPhone.replace(/"/g, '""')}"`,
        `"${gcashRef.replace(/"/g, '""')}"`,
        paymentStatus,
        status,
        `"${dateReg.replace(/"/g, '""')}"`
      ]);

      // Guest rows
      const spots = r.playerCount || 1;
      const guestCount = Math.max((r.guests?.length || 0), (r.guestNames?.length || 0), (spots > 1 ? spots - 1 : 0));
      
      for (let i = 0; i < guestCount; i++) {
        const guestName = r.guests?.[i]?.name || r.guestNames?.[i] || `Guest #${i + 1} (${primaryName})`;
        const guestEmail = r.guests?.[i]?.email || r.guestEmails?.[i] || `Shared (${primaryEmail})`;
        const guestDupr = (r.guests?.[i] as any)?.adminDuprId || (r.guests?.[i] as any)?.duprId || '';
        const guestDuprRating = (r.guests?.[i] as any)?.adminDuprRating || (r.guests?.[i] as any)?.duprRating || '';
        
        rows.push([
          `"${guestName.replace(/"/g, '""')}"`,
          '"Guest"',
          `"${guestDupr.replace(/"/g, '""')}"`,
          `"${guestDuprRating.replace(/"/g, '""')}"`,
          `"${primaryName.replace(/"/g, '""')}"`,
          `"${guestEmail.replace(/"/g, '""')}"`,
          `"${primaryPhone.replace(/"/g, '""')}"`,
          `"${gcashRef.replace(/"/g, '""')}"`,
          paymentStatus,
          status,
          `"${dateReg.replace(/"/g, '""')}"`
        ]);
      }
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `openplay_roster_${event.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${event.eventDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Court Modal States
  const [editingCourt, setEditingCourt] = useState<Court | null>(null);
  const [courtModalOpen, setCourtModalOpen] = useState(false);
  const [courtGcashAccountId, setCourtGcashAccountId] = useState('');
  const [courtName, setCourtName] = useState('');
  const [courtType, setCourtType] = useState('Premium Indoor Plexicushion');
  const [courtDayPrice, setCourtDayPrice] = useState(100);
  const [courtNightPrice, setCourtNightPrice] = useState(150);
  const [courtMapUrl, setCourtMapUrl] = useState('');
  const [courtLatitude, setCourtLatitude] = useState<number | null>(null);
  const [courtLongitude, setCourtLongitude] = useState<number | null>(null);
  const [courtImages, setCourtImages] = useState<string[]>([]);
  const [courtAddressLine1, setCourtAddressLine1] = useState('');
  const [courtAddressLine2, setCourtAddressLine2] = useState('');
  const [courtCountry, setCourtCountry] = useState('Philippines');
  const [courtPostalCode, setCourtPostalCode] = useState('');
  const [courtRentals, setCourtRentals] = useState<RentalItem[]>([]);
  const [courtPublished, setCourtPublished] = useState(false);
  // Court Modal Popover Dropdown Toggle States
  const [isCourtTypeOpen, setIsCourtTypeOpen] = useState(false);
  const [isCourtGcashOpen, setIsCourtGcashOpen] = useState(false);
  const [isCourtRegionOpen, setIsCourtRegionOpen] = useState(false);
  const [isCourtProvinceOpen, setIsCourtProvinceOpen] = useState(false);
  const [isCourtCityOpen, setIsCourtCityOpen] = useState(false);
  const [isCourtBarangayOpen, setIsCourtBarangayOpen] = useState(false);
  // Open Play Modal Popover Dropdown Toggle States
  const [isOpenPlayCategoryOpen, setIsOpenPlayCategoryOpen] = useState(false);
  const [isOpenPlaySkillOpen, setIsOpenPlaySkillOpen] = useState(false);
  const [isOpenPlayGcashOpen, setIsOpenPlayGcashOpen] = useState(false);
  const [posterDragActive, setPosterDragActive] = useState(false);
  // Bookings View States
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const [selectedCalendarCourtId] = useState<string>('all');
  const [calendarSlotFilter, setCalendarSlotFilter] = useState<'all' | 'blocked' | 'available'>('all');

  // Venue Policies States
  const [selectedPolicyCourtId, setSelectedPolicyCourtId] = useState<string>('');
  const [policyCancellation, setPolicyCancellation] = useState<string>('');
  const [policyRules, setPolicyRules] = useState<string>('');
  const [policyWeather, setPolicyWeather] = useState<string>('');
  const [policyEquipment, setPolicyEquipment] = useState<string>('');
  const [showPoliciesSuccessModal, setShowPoliciesSuccessModal] = useState(false);

  // Voucher Creation & Management States
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [voucherDiscountType, setVoucherDiscountType] = useState<'percentage' | 'fixed_amount'>('percentage');
  const [voucherDiscountValue, setVoucherDiscountValue] = useState<number>(50);
  const [voucherCourtId, setVoucherCourtId] = useState<string>('all');
  const [voucherRecipientEmail, setVoucherRecipientEmail] = useState<string>('');
  const [voucherRecipientName, setVoucherRecipientName] = useState<string>('');
  const [voucherMaxUses, setVoucherMaxUses] = useState<number>(1);
  const [voucherExpiryDays, setVoucherExpiryDays] = useState<number>(30);
  const [voucherMinSpendInput, setVoucherMinSpendInput] = useState<string>('');
  const [voucherMinSlotsInput, setVoucherMinSlotsInput] = useState<string>('');
  const [voucherCompanyIdInput, setVoucherCompanyIdInput] = useState<string>('');
  const [voucherPlayerSearchQuery, setVoucherPlayerSearchQuery] = useState<string>('');
  const [isVoucherPlayerDropdownOpen, setIsVoucherPlayerDropdownOpen] = useState<boolean>(false);

  // Policy Cancellation Modal States
  const [cancelBookingModalOpen, setCancelBookingModalOpen] = useState(false);
  const [bookingToCancel, setBookingToCancel] = useState<Booking | null>(null);
  const [cancellationVoucherPercent, setCancellationVoucherPercent] = useState<number>(50);
  const [hoursUntilMatch, setHoursUntilMatch] = useState<number>(48);

  // Rainout Weather Stoppage Modal States
  const [weatherModalOpen, setWeatherModalOpen] = useState(false);
  const [weatherBooking, setWeatherBooking] = useState<Booking | null>(null);
  const [stoppageDuration, setStoppageDuration] = useState<'under_30' | 'over_30'>('under_30');

  // Sync selected court or company policies when selectedPolicyCourtId or myCompany changes
  useEffect(() => {
    const availableCourts = isSuperAdmin ? courts : availableAdminCourts;
    if (availableCourts.length > 0 && (!selectedPolicyCourtId || !availableCourts.some(c => c.id === selectedPolicyCourtId))) {
      setSelectedPolicyCourtId(availableCourts[0].id);
    }

    const currentCourt = courts.find((c) => c.id === selectedPolicyCourtId);
    const activePolicies = currentCourt?.policies || (myCompany as any)?.policies;
    if (activePolicies) {
      setPolicyCancellation(activePolicies.cancellationPolicy || '');
      setPolicyRules(activePolicies.rulesPolicy || '');
      setPolicyWeather(activePolicies.weatherPolicy || '');
      setPolicyEquipment(activePolicies.equipmentPolicy || '');
    }
  }, [selectedPolicyCourtId, courts, availableAdminCourts, isSuperAdmin, myCompany]);

  const handleSavePolicies = async () => {
    const targetCourtId = selectedPolicyCourtId || (availableAdminCourts.length > 0 ? availableAdminCourts[0].id : null);

    const updatedPolicies: CourtPolicies = {
      cancellationPolicy: policyCancellation.trim(),
      rulesPolicy: policyRules.trim(),
      weatherPolicy: policyWeather.trim(),
      equipmentPolicy: policyEquipment.trim(),
    };

    setActionLoading(targetCourtId || 'policies');
    try {
      // 1. Save to Company record in Firestore & Local Storage if available
      const companyDocId = myCompany?.id || (currentUserUid !== 'unknown' ? currentUserUid : null);
      if (companyDocId) {
        if (isFirebaseConfigured && db) {
          await setDoc(doc(db, 'companies', companyDocId), { policies: updatedPolicies }, { merge: true }).catch(() => {});
        }
        const compStr = localStorage.getItem('picklepoint_companies');
        if (compStr) {
          const localComps = JSON.parse(compStr) as Company[];
          const updatedComps = localComps.map(c => c.id === companyDocId || (c.clientAdminEmail && currentUserEmail && c.clientAdminEmail.toLowerCase() === currentUserEmail.toLowerCase()) ? { ...c, policies: updatedPolicies } : c);
          localStorage.setItem('picklepoint_companies', JSON.stringify(updatedComps));
          setCompanies(updatedComps);
        }
      }

      // 2. Save to Court record(s) in Firestore & Local Storage
      if (targetCourtId && isFirebaseConfigured && db) {
        const courtRef = doc(db, 'courts', targetCourtId);
        await updateDoc(courtRef, { policies: updatedPolicies }).catch(() => {});
      }

      const courtsStr = localStorage.getItem('picklepoint_courts');
      if (courtsStr) {
        const localCourts = JSON.parse(courtsStr) as Court[];
        const updatedLocalCourts = localCourts.map((c: Court) => {
          if (!targetCourtId || c.id === targetCourtId) {
            return { ...c, policies: updatedPolicies };
          }
          return c;
        });
        localStorage.setItem('picklepoint_courts', JSON.stringify(updatedLocalCourts));
        setCourts(updatedLocalCourts);
      } else {
        setCourts((prev) =>
          prev.map((c) => (!targetCourtId || c.id === targetCourtId ? { ...c, policies: updatedPolicies } : c))
        );
      }

      setShowPoliciesSuccessModal(true);
    } catch (err) {
      console.error('Failed to save policies:', err);
      alert('Failed to save policies: ' + (err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  // Voucher Handlers
  const activeVoucherCompany = useMemo(() => {
    if (isSuperAdmin) {
      const targetId = voucherCompanyIdInput || selectedSuperAdminCompanyId;
      if (!targetId) return null;
      return companies.find((c) => c.id === targetId) || null;
    }
    return currentCompany || myCompany || null;
  }, [isSuperAdmin, voucherCompanyIdInput, selectedSuperAdminCompanyId, companies, currentCompany, myCompany]);

  const eligibleVoucherPlayers = useMemo(() => {
    const map = new Map<
      string,
      {
        email: string;
        name: string;
        courtBookingsCount: number;
        openPlayCount: number;
        lastActivityDate: string;
      }
    >();

    const recordActivity = (
      rawEmail: string | undefined,
      rawName: string | undefined,
      kind: 'court' | 'openplay',
      activityDate: string
    ) => {
      const email = (rawEmail || '').trim().toLowerCase();
      if (!email || !email.includes('@')) return;
      const existing = map.get(email);
      const matchedUser = users.find((u) => u.email?.trim().toLowerCase() === email);
      const bestName =
        (rawName && rawName.trim()) ||
        (matchedUser?.name && matchedUser.name.trim()) ||
        existing?.name ||
        email.split('@')[0];

      if (existing) {
        if (kind === 'court') existing.courtBookingsCount += 1;
        else existing.openPlayCount += 1;
        if (activityDate && (!existing.lastActivityDate || activityDate > existing.lastActivityDate)) {
          existing.lastActivityDate = activityDate;
        }
        if (!existing.name && bestName) existing.name = bestName;
      } else {
        map.set(email, {
          email,
          name: bestName,
          courtBookingsCount: kind === 'court' ? 1 : 0,
          openPlayCount: kind === 'openplay' ? 1 : 0,
          lastActivityDate: activityDate || '',
        });
      }
    };

    const doesBookingMatchCompany = (b: Booking, comp: Company | null): boolean => {
      if (!comp) return true;
      if (b.companyId && b.companyId === comp.id) return true;
      if (
        b.ownerCompanyName &&
        comp.name &&
        b.ownerCompanyName.trim().toLowerCase() === comp.name.trim().toLowerCase()
      ) {
        return true;
      }
      if (b.courtId) {
        const matchedCourt = courts.find((c) => c.id === b.courtId);
        if (matchedCourt && isCourtAssociatedWithCompany(matchedCourt, comp)) return true;
      }
      if (b.openPlayEventId) {
        const matchedEv = openPlayEvents.find((ev) => ev.id === b.openPlayEventId);
        if (matchedEv) {
          if (matchedEv.companyId && matchedEv.companyId === comp.id) return true;
          if (
            (matchedEv as any).companyName &&
            comp.name &&
            String((matchedEv as any).companyName).trim().toLowerCase() === comp.name.trim().toLowerCase()
          ) {
            return true;
          }
        }
      }
      return false;
    };

    bookings.forEach((b) => {
      if (!doesBookingMatchCompany(b, activeVoucherCompany)) return;
      const isOP = b.type === 'openplay' || b.type === 'open_play' || Boolean(b.openPlayEventId);
      const kind: 'court' | 'openplay' = isOP ? 'openplay' : 'court';
      const actDate = b.date || b.createdAt || '';
      recordActivity(b.user?.email || b.userEmail, b.user?.name || b.userName, kind, actDate);
      if (Array.isArray(b.guests)) {
        b.guests.forEach((g) => {
          if (g?.email) recordActivity(g.email, g.name, kind, actDate);
        });
      }
    });

    openPlayRegistrations.forEach((r) => {
      if (r.status === 'cancelled') return;
      if (activeVoucherCompany) {
        let matchesComp = false;
        if (r.companyId && r.companyId === activeVoucherCompany.id) {
          matchesComp = true;
        } else if (r.eventId) {
          const ev = openPlayEvents.find((e) => e.id === r.eventId);
          if (ev) {
            if (ev.companyId && ev.companyId === activeVoucherCompany.id) matchesComp = true;
            else if (
              (ev as any).companyName &&
              activeVoucherCompany.name &&
              String((ev as any).companyName).trim().toLowerCase() ===
                activeVoucherCompany.name.trim().toLowerCase()
            ) {
              matchesComp = true;
            } else if (
              Array.isArray(ev.courtIds) &&
              ev.courtIds.some((cid) => {
                const c = courts.find((ct) => ct.id === cid);
                return c ? isCourtAssociatedWithCompany(c, activeVoucherCompany) : false;
              })
            ) {
              matchesComp = true;
            }
          }
        }
        if (!matchesComp) return;
      }
      recordActivity(
        r.playerEmail || r.userEmail,
        r.playerName || r.userName,
        'openplay',
        r.eventDate || (r as any).createdAt || ''
      );
    });

    return Array.from(map.values()).sort((a, b) => {
      const totalB = b.courtBookingsCount + b.openPlayCount;
      const totalA = a.courtBookingsCount + a.openPlayCount;
      if (totalB !== totalA) return totalB - totalA;
      return a.name.localeCompare(b.name);
    });
  }, [bookings, openPlayRegistrations, openPlayEvents, courts, users, activeVoucherCompany]);

  const cleanVoucherRecipientEmail = voucherRecipientEmail.trim().toLowerCase();
  const matchedEligibleVoucherPlayer = useMemo(() => {
    if (!cleanVoucherRecipientEmail) return null;
    return eligibleVoucherPlayers.find((p) => p.email === cleanVoucherRecipientEmail) || null;
  }, [cleanVoucherRecipientEmail, eligibleVoucherPlayers]);

  const isVoucherRecipientUnverified = Boolean(cleanVoucherRecipientEmail && !matchedEligibleVoucherPlayer);

  const handleOpenCreateVoucher = () => {
    const randomCode = 'PROMO-' + Math.random().toString(36).substring(2, 7).toUpperCase();
    setVoucherCodeInput(randomCode);
    setVoucherDiscountType('percentage');
    setVoucherDiscountValue(50);
    setVoucherCourtId('all');
    setVoucherRecipientEmail('');
    setVoucherRecipientName('');
    setVoucherPlayerSearchQuery('');
    setIsVoucherPlayerDropdownOpen(false);
    setVoucherMaxUses(1);
    setVoucherExpiryDays(30);
    setVoucherMinSpendInput('');
    setVoucherMinSlotsInput('');
    setVoucherCompanyIdInput(targetSuperAdminComp?.id || myCompany?.id || '');
    setVoucherModalOpen(true);
  };

  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherCodeInput.trim()) {
      alert('Voucher Code is required.');
      return;
    }

    if (cleanVoucherRecipientEmail && !matchedEligibleVoucherPlayer) {
      const facilityLabel = activeVoucherCompany?.name || 'this club/facility';
      alert(
        `Cannot lock voucher to "${voucherRecipientEmail.trim()}": This player has not previously reserved a court or joined an Open Play session at ${facilityLabel}.`
      );
      return;
    }

    const vId = 'vouch-' + Date.now();
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + Number(voucherExpiryDays || 30));

    const targetCourt = voucherCourtId !== 'all' ? courts.find(c => c.id === voucherCourtId) : courts[0];
    const selectedComp = companies.find(c => c.id === voucherCompanyIdInput) || targetSuperAdminComp || myCompany;
    const resolvedCompanyId = selectedComp?.id || targetCourt?.companyId || '';
    const resolvedCompanyName = selectedComp?.name || targetCourt?.ownerCompanyName || orgProfileName || effectiveOrgName || 'Facility';

    const minSpendNum = Number(voucherMinSpendInput);
    const minSlotsNum = Number(voucherMinSlotsInput);

    const payload: Voucher = {
      id: vId,
      code: voucherCodeInput.trim().toUpperCase(),
      type: 'promo',
      discountType: voucherDiscountType,
      discountValue: Number(voucherDiscountValue) || 0,
      companyId: resolvedCompanyId || undefined,
      companyName: resolvedCompanyName,
      courtId: voucherCourtId === 'all' ? undefined : voucherCourtId,
      ownerId: targetCourt?.ownerId || currentUserUid,
      issuedToEmail: voucherRecipientEmail.trim() ? voucherRecipientEmail.trim().toLowerCase() : undefined,
      issuedToName: voucherRecipientName.trim() || undefined,
      maxUses: Number(voucherMaxUses) || 1,
      usedCount: 0,
      expiryDate: expiryDate.toISOString().split('T')[0],
      status: 'active',
      createdAt: new Date().toISOString(),
      minSpend: minSpendNum > 0 ? minSpendNum : undefined,
      minSlots: minSlotsNum > 0 ? minSlotsNum : undefined,
      redemptions: [],
    };

    setActionLoading(vId);
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'vouchers', vId), JSON.parse(JSON.stringify(payload)));
      }
      const vStr = localStorage.getItem('picklepoint_vouchers');
      const localVouchers = vStr ? JSON.parse(vStr) as Voucher[] : [];
      localVouchers.push(payload);
      localStorage.setItem('picklepoint_vouchers', JSON.stringify(localVouchers));

      setVouchers(prev => [payload, ...prev]);
      setVoucherModalOpen(false);

      if (payload.issuedToEmail) {
        sendVoucherIssuedEmail({
          userEmail: payload.issuedToEmail,
          userName: payload.issuedToName || 'Valued Player',
          voucherCode: payload.code,
          discountText: payload.discountType === 'percentage' ? `${payload.discountValue}% Off` : `₱${payload.discountValue} Off`,
          reasonText: 'You have been issued an exclusive promotional credit voucher!',
          expiryDate: payload.expiryDate,
          companyName: payload.companyName,
        }).catch(err => console.warn('Voucher email failed:', err));
      }

      alert(`Voucher ${payload.code} created successfully!`);
    } catch (err) {
      console.error('Failed to create voucher:', err);
      alert('Failed to create voucher: ' + (err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleBulkCreateVouchers = async (data: {
    quantity: number;
    prefix: string;
    discountType: 'percentage' | 'fixed_amount';
    discountValue: number;
    companyId?: string;
    maxUses: number;
    expiryDays: number;
    minSpend?: number;
    minSlots?: number;
  }): Promise<Voucher[]> => {
    const batchId = `batch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + Number(data.expiryDays || 30));
    const expiryDateStr = expiryDate.toISOString().split('T')[0];

    const selectedComp = companies.find((c) => c.id === data.companyId) || targetSuperAdminComp || myCompany;
    const resolvedCompanyId = selectedComp?.id || '';
    const resolvedCompanyName = selectedComp?.name || effectiveOrgName || 'Facility';

    const newVouchers: Voucher[] = [];
    const cleanPrefix = data.prefix ? data.prefix.trim().toUpperCase() : 'PROMO-';

    for (let i = 0; i < data.quantity; i++) {
      const randomSuffix = Math.random().toString(36).substring(2, 7).toUpperCase();
      const code = `${cleanPrefix}${randomSuffix}`;
      const vId = `vouch-${Date.now()}-${i}-${randomSuffix}`;

      const v: Voucher = {
        id: vId,
        code,
        type: 'promo',
        discountType: data.discountType,
        discountValue: Number(data.discountValue) || 0,
        companyId: resolvedCompanyId || undefined,
        companyName: resolvedCompanyName,
        ownerId: currentUserUid,
        maxUses: Number(data.maxUses) || 1,
        usedCount: 0,
        expiryDate: expiryDateStr,
        status: 'active',
        createdAt: new Date().toISOString(),
        minSpend: data.minSpend && data.minSpend > 0 ? data.minSpend : undefined,
        minSlots: data.minSlots && data.minSlots > 0 ? data.minSlots : undefined,
        batchId,
        batchPrefix: cleanPrefix,
        redemptions: [],
      };
      newVouchers.push(v);
    }

    if (isFirebaseConfigured && db) {
      for (const v of newVouchers) {
        try {
          await setDoc(doc(db, 'vouchers', v.id), JSON.parse(JSON.stringify(v)));
        } catch (err) {
          console.error('Error saving bulk voucher to Firestore:', err);
        }
      }
    }

    const vStr = localStorage.getItem('picklepoint_vouchers');
    const localVouchers = vStr ? (JSON.parse(vStr) as Voucher[]) : [];
    const updatedLocal = [...newVouchers, ...localVouchers];
    localStorage.setItem('picklepoint_vouchers', JSON.stringify(updatedLocal));

    setVouchers((prev) => [...newVouchers, ...prev]);
    return newVouchers;
  };

  const handleRevokeVoucher = async (vId: string) => {
    if (!confirm('Are you sure you want to revoke this voucher? It can no longer be redeemed.')) return;
    setActionLoading(vId);
    try {
      if (isFirebaseConfigured && db) {
        await updateDoc(doc(db, 'vouchers', vId), { status: 'expired' });
      }
      const vStr = localStorage.getItem('picklepoint_vouchers');
      if (vStr) {
        const localVouchers = JSON.parse(vStr) as Voucher[];
        const updated = localVouchers.map(v => v.id === vId ? { ...v, status: 'expired' as const } : v);
        localStorage.setItem('picklepoint_vouchers', JSON.stringify(updated));
      }
      setVouchers(prev => prev.map(v => v.id === vId ? { ...v, status: 'expired' } : v));
    } catch (err) {
      console.error('Failed to revoke voucher:', err);
    } finally {
      setActionLoading(null);
    }
  };

  // Cancellation & Rainout Handlers
  const handlePromptCancelBooking = (booking: Booking) => {
    setBookingToCancel(booking);
    let hrs = 48;
    try {
      const firstSlot = booking.slots?.[0] || '08:00 AM';
      const slotHour = SLOTS.find(s => s.time === firstSlot)?.startHour || 8;
      const matchDateStr = booking.date;
      const matchStart = new Date(`${matchDateStr}T${String(slotHour).padStart(2, '0')}:00:00`);
      const now = new Date();
      hrs = (matchStart.getTime() - now.getTime()) / (1000 * 60 * 60);
    } catch {}

    setHoursUntilMatch(hrs);
    if (hrs >= 24) {
      setCancellationVoucherPercent(100);
    } else if (hrs >= 12) {
      setCancellationVoucherPercent(50);
    } else {
      setCancellationVoucherPercent(0);
    }
    setCancelBookingModalOpen(true);
  };

  const handleConfirmCancelWithVoucher = async () => {
    if (!bookingToCancel) return;
    const isVoucherEligible = cancellationVoucherPercent > 0;
    const vCode = `CREDIT-${cancellationVoucherPercent}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const vId = 'vouch-' + Date.now();

    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 30);

    const targetCourt = courts.find(c => c.id === bookingToCancel.courtId);
    const resolvedCompanyId = bookingToCancel.companyId || targetCourt?.companyId || '';
    const resolvedCompanyName = bookingToCancel.ownerCompanyName || targetCourt?.ownerCompanyName || bookingToCancel.courtName || effectiveOrgName || 'Facility';

    const voucherPayload: Voucher = {
      id: vId,
      code: vCode,
      type: 'cancellation_credit',
      discountType: 'percentage',
      discountValue: cancellationVoucherPercent,
      companyId: resolvedCompanyId || undefined,
      companyName: resolvedCompanyName,
      courtId: bookingToCancel.courtId,
      ownerId: targetCourt?.ownerId || bookingToCancel.courtOwnerId || currentUserUid,
      issuedToEmail: bookingToCancel.user.email?.toLowerCase(),
      issuedToName: bookingToCancel.user.name,
      sourceBookingId: bookingToCancel.id,
      maxUses: 1,
      usedCount: 0,
      expiryDate: expiryDate.toISOString().split('T')[0],
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    setActionLoading(bookingToCancel.id);
    try {
      await syncBookingUpdateToCloudAndStorage(bookingToCancel, { status: 'cancelled' });
      if (isFirebaseConfigured && db && isVoucherEligible) {
        try {
          await setDoc(doc(db, 'vouchers', vId), JSON.parse(JSON.stringify(voucherPayload)));
        } catch (cloudErr) {
          console.warn('Firestore voucher write failed (check security rules), storing locally:', cloudErr);
        }
      }

      if (isVoucherEligible) {
        const vStr = localStorage.getItem('picklepoint_vouchers');
        const localV = vStr ? JSON.parse(vStr) as Voucher[] : [];
        localV.push(voucherPayload);
        localStorage.setItem('picklepoint_vouchers', JSON.stringify(localV));
        setVouchers(prev => [voucherPayload, ...prev]);

        sendVoucherIssuedEmail({
          userEmail: bookingToCancel.user.email,
          userName: bookingToCancel.user.name,
          voucherCode: vCode,
          discountText: `${cancellationVoucherPercent}% Credit Voucher`,
          reasonText: `Your reservation at ${bookingToCancel.courtName} on ${bookingToCancel.date} was cancelled.`,
          expiryDate: voucherPayload.expiryDate,
          companyName: voucherPayload.companyName,
        }).catch(err => console.warn('Voucher email error:', err));
      }

      setCancelBookingModalOpen(false);
      setBookingToCancel(null);
      alert(isVoucherEligible ? `Booking cancelled and ${cancellationVoucherPercent}% Credit Voucher (${vCode}) issued to ${bookingToCancel.user.email}!` : `Booking cancelled.`);
    } catch (err) {
      console.error('Failed to cancel booking:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const getBookingCompositeSignature = (b: any): string => {
    if (!b) return '';
    const cId = (b.courtId || b.openPlayEventId || '').trim();
    const dStr = (b.date || '').trim();
    if (!cId || !dStr) return '';
    const slotsKey = Array.isArray(b.slots) ? b.slots.slice().sort().join('|') : '';
    const uName = (b.userName || b.user?.name || '').trim().toLowerCase();
    return `${cId}__${dStr}__${slotsKey}__${uName}`;
  };

  const isBookingResolvedStatus = (b: any): boolean => {
    if (!b) return false;
    const st = String(b.status || '').toLowerCase();
    const pst = String(b.paymentStatus || '').toLowerCase();
    return (
      st === 'approved' ||
      st === 'cancelled' ||
      pst === 'paid' ||
      pst === 'completed' ||
      pst === 'failed' ||
      pst === 'refunded' ||
      pst === 'rebooking_credit' ||
      pst === 'cancelled_no_refund'
    );
  };

  const mergeAndDeduplicateBookings = (
    cloudDocs: { docId: string; data: Booking }[],
    localBookings: Booking[]
  ): Booking[] => {
    const byKey = new Map<string, Booking>();
    const aliasToKey = new Map<string, string>();
    const ghostDocIdsToDelete: string[] = [];
    const staleDuplicateDocsToSync: { docId: string; status: any; paymentStatus: any }[] = [];

    const registerAliases = (canonicalKey: string, b: any, docId?: string) => {
      const candidates = [
        docId,
        b.firestoreDocId,
        b.originalId,
        b.id,
        b.bookingId,
        b.bookingReference,
      ].filter((v): v is string => Boolean(v && typeof v === 'string' && v.trim()));
      candidates.forEach((c) => aliasToKey.set(c.trim(), canonicalKey));
      const sig = getBookingCompositeSignature(b);
      if (sig) aliasToKey.set(`sig:${sig}`, canonicalKey);
    };

    const findExistingKey = (b: any, docId?: string): string | undefined => {
      const candidates = [
        docId,
        b.firestoreDocId,
        b.originalId,
        b.id,
        b.bookingId,
        b.bookingReference,
      ].filter((v): v is string => Boolean(v && typeof v === 'string' && v.trim()));
      for (const c of candidates) {
        const found = aliasToKey.get(c.trim());
        if (found && byKey.has(found)) return found;
      }
      const sig = getBookingCompositeSignature(b);
      if (sig) {
        const foundSig = aliasToKey.get(`sig:${sig}`);
        if (foundSig && byKey.has(foundSig)) return foundSig;
      }
      return undefined;
    };

    // 1. Process authoritative Firestore documents first
    cloudDocs.forEach(({ docId, data }) => {
      // Detect partial ghost documents created by legacy merge bugs (missing courtId, openPlayEventId, and date)
      const hasCoreBookingFields = Boolean(data.courtId || data.openPlayEventId || data.date);
      if (!hasCoreBookingFields) {
        ghostDocIdsToDelete.push(docId);
        return;
      }

      const normalized: Booking = {
        ...data,
        id: docId,
        ...( { firestoreDocId: docId, originalId: data.id || docId } as any ),
        bookingReference: data.bookingReference || docId,
        bookingId: data.bookingId || data.id || docId,
      };

      const existingKey = findExistingKey(normalized, docId);
      if (!existingKey) {
        const canonicalKey = normalized.bookingReference || docId;
        byKey.set(canonicalKey, normalized);
        registerAliases(canonicalKey, normalized, docId);
      } else {
        const existing = byKey.get(existingKey)!;
        const existingResolved = isBookingResolvedStatus(existing);
        const incomingResolved = isBookingResolvedStatus(normalized);

        if (incomingResolved && !existingResolved) {
          // Incoming doc is resolved (e.g. approved/paid or cancelled), existing was pending
          const prevDocId = (existing as any).firestoreDocId || existing.id;
          if (prevDocId && prevDocId !== docId) {
            staleDuplicateDocsToSync.push({
              docId: prevDocId,
              status: normalized.status,
              paymentStatus: normalized.paymentStatus,
            });
          }
          byKey.set(existingKey, normalized);
          registerAliases(existingKey, normalized, docId);
        } else if (existingResolved && !incomingResolved) {
          // Existing doc is already resolved, incoming duplicate is still pending -> sync incoming duplicate!
          if (docId && docId !== ((existing as any).firestoreDocId || existing.id)) {
            staleDuplicateDocsToSync.push({
              docId,
              status: existing.status,
              paymentStatus: existing.paymentStatus,
            });
          }
          registerAliases(existingKey, normalized, docId);
        } else {
          // Prefer the document whose docId matches data.id (the original bk_manual_* or primary doc)
          const incomingIsPrimary = data.id === docId || docId.startsWith('bk_');
          if (incomingIsPrimary) {
            byKey.set(existingKey, normalized);
          }
          registerAliases(existingKey, normalized, docId);
        }
      }
    });

    // Heal ghost documents and stale duplicate documents in Firestore in the background
    if (isFirebaseConfigured && db) {
      for (const ghostId of ghostDocIdsToDelete) {
        deleteDoc(doc(db, 'bookings', ghostId)).catch(() => {});
      }
      for (const stale of staleDuplicateDocsToSync) {
        updateDoc(doc(db, 'bookings', stale.docId), {
          status: stale.status,
          paymentStatus: stale.paymentStatus,
        }).catch(() => {});
      }
    }

    // 2. Include local-only bookings that are not yet in Firestore (or when offline)
    localBookings.forEach((b) => {
      if (!b || (!b.courtId && !b.openPlayEventId && !b.date)) return;
      const existingKey = findExistingKey(b);
      if (!existingKey) {
        // Only add local booking if cloudDocs was empty (offline) or if it's a brand-new local item
        if (cloudDocs.length === 0) {
          const canonicalKey = b.bookingReference || b.bookingId || b.id;
          if (canonicalKey) {
            byKey.set(canonicalKey, b);
            registerAliases(canonicalKey, b);
          }
        }
      }
    });

    const result = Array.from(byKey.values());
    if (cloudDocs.length > 0) {
      try {
        localStorage.setItem('picklepoint_bookings', JSON.stringify(result));
        sessionStorage.setItem('picklepoint_bookings', JSON.stringify(result));
      } catch (e) {}
    }
    return result;
  };

  const syncBookingUpdateToCloudAndStorage = async (
    targetBookingOrId: Booking | string,
    updatedFields: Record<string, any>
  ) => {
    const targetObj: Booking | undefined =
      typeof targetBookingOrId === 'object'
        ? targetBookingOrId
        : bookings.find(
            (b) =>
              b.id === targetBookingOrId ||
              b.bookingId === targetBookingOrId ||
              b.bookingReference === targetBookingOrId ||
              (b as any).firestoreDocId === targetBookingOrId ||
              (b as any).originalId === targetBookingOrId
          );

    const candidateIds = Array.from(
      new Set(
        (targetObj
          ? [
              (targetObj as any).firestoreDocId,
              (targetObj as any).originalId,
              targetObj.id,
              targetObj.bookingReference,
              targetObj.bookingId,
              (targetObj as any).gcashReferenceNumber,
              (targetObj as any).registrationId,
            ]
          : [targetBookingOrId as string]
        ).filter((v): v is string => Boolean(v && typeof v === 'string' && v.trim()))
      )
    );

    const targetSig = targetObj ? getBookingCompositeSignature(targetObj) : '';

    const matchFn = (b: any, docId?: string): boolean => {
      if (!b) return false;
      const bIds = [
        docId,
        b.firestoreDocId,
        b.originalId,
        b.id,
        b.bookingId,
        b.bookingReference,
        b.registrationId,
        b.gcashReferenceNumber,
      ].filter((v): v is string => Boolean(v && typeof v === 'string' && v.trim()));

      if (bIds.some((id) => candidateIds.includes(id))) return true;
      if (targetSig && getBookingCompositeSignature(b) === targetSig) return true;
      return false;
    };

    // 1. Update all matching documents in Firestore ('bookings' and 'openplay_registrations')
    if (isFirebaseConfigured && db) {
      const updatedDocIds = new Set<string>();

      // 1a. Direct document ID checks on 'bookings'
      for (const cid of candidateIds) {
        try {
          const bRef = doc(db, 'bookings', cid);
          const bSnap = await getDoc(bRef);
          if (bSnap.exists()) {
            const bData = bSnap.data();
            if (!bData.courtId && !bData.openPlayEventId && !bData.date) {
              await deleteDoc(bRef);
            } else {
              await updateDoc(bRef, updatedFields);
              updatedDocIds.add(cid);
            }
          }
        } catch (e) {
          console.warn(`Direct updateDoc on bookings/${cid} warning:`, e);
        }
      }

      // 1b. Scan 'bookings' collection to guarantee updating documents where doc.id !== bookingReference (or duplicates)
      try {
        const allBookingsSnap = await getDocs(collection(db, 'bookings'));
        const updatePromises: Promise<any>[] = [];
        allBookingsSnap.forEach((dSnap) => {
          if (updatedDocIds.has(dSnap.id)) return;
          const dData = dSnap.data();
          if (matchFn(dData, dSnap.id)) {
            if (!dData.courtId && !dData.openPlayEventId && !dData.date) {
              updatePromises.push(deleteDoc(dSnap.ref).catch(() => {}));
            } else {
              updatedDocIds.add(dSnap.id);
              updatePromises.push(updateDoc(dSnap.ref, updatedFields));
            }
          }
        });
        if (updatePromises.length > 0) {
          await Promise.all(updatePromises);
        }
      } catch (scanErr) {
        console.warn('Scan update on bookings warning:', scanErr);
      }

      // 1c. Also update matching 'openplay_registrations' documents if any exist
      const updatedRegIds = new Set<string>();
      for (const cid of candidateIds) {
        try {
          const opRef = doc(db, 'openplay_registrations', cid);
          const opSnap = await getDoc(opRef);
          if (opSnap.exists()) {
            const opData = opSnap.data();
            if (!opData.eventId && !opData.openPlayEventId) {
              await deleteDoc(opRef).catch(() => {});
            } else {
              await updateDoc(opRef, updatedFields);
              updatedRegIds.add(cid);
            }
          }
        } catch (e) {}
      }

      // 1d. Scan 'openplay_registrations' for matching bookingReference / composite signature
      try {
        const allRegsSnap = await getDocs(collection(db, 'openplay_registrations'));
        const regUpdatePromises: Promise<any>[] = [];
        allRegsSnap.forEach((dSnap) => {
          if (updatedRegIds.has(dSnap.id)) return;
          const dData = dSnap.data();
          if (matchFn(dData, dSnap.id)) {
            updatedRegIds.add(dSnap.id);
            regUpdatePromises.push(updateDoc(dSnap.ref, updatedFields).catch(() => {}));
          }
        });
        if (regUpdatePromises.length > 0) {
          await Promise.all(regUpdatePromises);
        }
      } catch (e) {}

      // 1e. Also update matching 'tournament_registrations' documents if any exist
      if (updatedFields.status === 'approved' || updatedFields.status === 'cancelled') {
        const tPaymentStatus = updatedFields.status === 'approved' ? 'paid' : 'rejected';
        const tStatus = updatedFields.status === 'approved' ? 'confirmed' : 'cancelled';
        for (const cid of candidateIds) {
          try {
            const tRef = doc(db, 'tournament_registrations', cid);
            const tSnap = await getDoc(tRef);
            if (tSnap.exists()) {
              await setDoc(tRef, { paymentStatus: tPaymentStatus, status: tStatus }, { merge: true });
            }
          } catch (e) {}
        }
      }
    }

    // 2. Sync LocalStorage & SessionStorage
    ['picklepoint_bookings', 'picklepoint_openplay_registrations'].forEach((sKey) => {
      try {
        const raw = localStorage.getItem(sKey);
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            const updated = list.map((b: any) => (matchFn(b) ? { ...b, ...updatedFields } : b));
            localStorage.setItem(sKey, JSON.stringify(updated));
          }
        }
      } catch (e) {}
      try {
        const raw = sessionStorage.getItem(sKey);
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            const updated = list.map((b: any) => (matchFn(b) ? { ...b, ...updatedFields } : b));
            sessionStorage.setItem(sKey, JSON.stringify(updated));
          }
        }
      } catch (e) {}
    });

    if (updatedFields.status === 'approved' || updatedFields.status === 'cancelled') {
      const tPaymentStatus = updatedFields.status === 'approved' ? 'paid' : 'rejected';
      const tStatus = updatedFields.status === 'approved' ? 'confirmed' : 'cancelled';
      try {
        const rawT = localStorage.getItem('picklepoint_tournament_registrations');
        if (rawT) {
          const listT = JSON.parse(rawT);
          if (Array.isArray(listT)) {
            const updatedT = listT.map((r: any) =>
              matchFn(r, r.id) ? { ...r, paymentStatus: tPaymentStatus, status: tStatus } : r
            );
            localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(updatedT));
          }
        }
      } catch (e) {}

      setTournamentRegistrations((prev) =>
        prev.map((r) =>
          matchFn(r, r.id) ? { ...r, paymentStatus: tPaymentStatus, status: tStatus } : r
        )
      );
    }

    // 3. Update React state immediately
    setBookings((prev) => prev.map((b) => (matchFn(b) ? { ...b, ...updatedFields } : b)));
    setOpenPlayRegistrations((prev) =>
      prev.map((r) => (matchFn(r, r.id) ? { ...r, ...updatedFields } : r))
    );
    window.dispatchEvent(new Event('picklepoint_booking_added'));
  };

  const handleCreateManualBooking = async (bookingData: Partial<Booking>) => {
    setIsSubmittingManualBooking(true);
    try {
      const docId = bookingData.id || `bk_manual_${Date.now()}`;
      const matchedCourt = courts.find((c) => c.id === bookingData.courtId);
      const rawRef = (bookingData.bookingReference || '').trim();
      const isRawRefUrlSafe = Boolean(rawRef && /^[A-Za-z0-9_-]{3,40}$/.test(rawRef));
      const cleanBookingRef = isRawRefUrlSafe
        ? rawRef.toUpperCase()
        : `WALKIN-${Math.floor(100000 + Math.random() * 900000)}`;
      const preservedAdminNotes =
        (bookingData as any).adminNotes ||
        (bookingData as any).notes ||
        (!isRawRefUrlSafe && rawRef ? rawRef : '');

      const resolvedOwnerCompanyName =
        bookingData.ownerCompanyName ||
        matchedCourt?.ownerCompanyName ||
        (matchedCourt as any)?.companyName ||
        currentCompany?.name ||
        effectiveOrgName ||
        '';
      const resolvedOwnerAddress =
        (bookingData as any).ownerCompanyAddress ||
        bookingData.companyAddress ||
        (matchedCourt as any)?.ownerCompanyAddress ||
        matchedCourt?.location ||
        (currentCompany ? [currentCompany.addressLine1, currentCompany.municipality, currentCompany.province].filter(Boolean).join(', ') : '');
      const resolvedOwnerEmail =
        bookingData.ownerEmail ||
        matchedCourt?.ownerEmail ||
        matchedCourt?.createdByEmail ||
        currentCompany?.clientAdminEmail ||
        currentUserEmail ||
        '';
      const resolvedOwnerPhone =
        bookingData.ownerPhone ||
        (matchedCourt as any)?.ownerPhone ||
        currentCompany?.phone ||
        '';
      const resolvedCourtOwnerId =
        bookingData.courtOwnerId ||
        matchedCourt?.ownerId ||
        currentUserUid ||
        '';
      const resolvedGcashAccountId =
        (bookingData as any).gcashAccountId ||
        (matchedCourt as any)?.gcashAccountId ||
        '';

      const rawCandidateEmail = (bookingData.userEmail || bookingData.user?.email || '').trim().toLowerCase();
      const rawCandidateName = (bookingData.userName || bookingData.user?.name || '').trim().toLowerCase();
      const matchedPlayerAccount = users.find(
        (u) =>
          ((bookingData as any).userId && u.uid === (bookingData as any).userId) ||
          (bookingData.user?.uid && u.uid === bookingData.user.uid) ||
          (rawCandidateEmail &&
            !rawCandidateEmail.includes('@internal') &&
            rawCandidateEmail !== 'walkin@bookpicklecourt.com' &&
            u.email?.toLowerCase() === rawCandidateEmail) ||
          ((!rawCandidateEmail || rawCandidateEmail === 'walkin@bookpicklecourt.com') &&
            rawCandidateName &&
            rawCandidateName !== 'walk-in guest' &&
            u.name?.trim().toLowerCase() === rawCandidateName)
      );

      const resolvedPlayerUid =
        (bookingData as any).userId ||
        bookingData.user?.uid ||
        matchedPlayerAccount?.uid ||
        '';
      const resolvedPlayerName =
        bookingData.userName ||
        bookingData.user?.name ||
        matchedPlayerAccount?.name ||
        'Walk-in Guest';
      const resolvedPlayerEmail =
        (rawCandidateEmail && rawCandidateEmail !== 'walkin@bookpicklecourt.com'
          ? bookingData.userEmail || bookingData.user?.email
          : matchedPlayerAccount?.email) ||
        bookingData.userEmail ||
        bookingData.user?.email ||
        'walkin@bookpicklecourt.com';
      const resolvedPlayerPhone =
        bookingData.userPhone ||
        bookingData.user?.phone ||
        (matchedPlayerAccount as any)?.phone ||
        '';

      const resolvedStatus: Booking['status'] = (bookingData.status as any) || 'pending';
      const resolvedPaymentStatus =
        bookingData.paymentStatus ||
        (resolvedStatus === 'approved' ? 'paid' : resolvedStatus === 'cancelled' ? 'failed' : 'pending_verification');

      const fullBooking: Booking = {
        id: docId,
        ...( { firestoreDocId: docId, originalId: docId } as any ),
        bookingId: cleanBookingRef,
        type: 'court',
        isManual: true,
        bookingSource: 'manual',
        ...(bookingData.bookingCategory ? { bookingCategory: bookingData.bookingCategory } : {}),
        companyId: bookingData.companyId || matchedCourt?.companyId || currentCompany?.id || '',
        courtId: bookingData.courtId!,
        courtName: bookingData.courtName || matchedCourt?.name || 'Court',
        courtType: bookingData.courtType || matchedCourt?.type || 'Standard Court',
        ownerCompanyName: resolvedOwnerCompanyName,
        ...(resolvedOwnerAddress ? { companyAddress: resolvedOwnerAddress, ownerCompanyAddress: resolvedOwnerAddress } as any : {}),
        ownerEmail: resolvedOwnerEmail,
        ownerPhone: resolvedOwnerPhone,
        courtOwnerId: resolvedCourtOwnerId,
        ...(resolvedGcashAccountId ? { gcashAccountId: resolvedGcashAccountId } as any : {}),
        date: bookingData.date!,
        slots: bookingData.slots || [],
        totalCost: bookingData.totalCost || 0,
        status: resolvedStatus,
        paymentMethod: bookingData.paymentMethod || 'cash',
        paymentStatus: resolvedPaymentStatus,
        ...(resolvedPlayerUid ? { userId: resolvedPlayerUid } : {}),
        user: {
          ...(resolvedPlayerUid ? { uid: resolvedPlayerUid } : {}),
          name: resolvedPlayerName,
          email: resolvedPlayerEmail,
          ...(resolvedPlayerPhone ? { phone: resolvedPlayerPhone } : {}),
        },
        userName: resolvedPlayerName,
        userEmail: resolvedPlayerEmail,
        userPhone: resolvedPlayerPhone,
        createdAt: bookingData.createdAt || new Date().toISOString(),
        bookingReference: cleanBookingRef,
        ...(preservedAdminNotes ? { adminNotes: preservedAdminNotes, notes: preservedAdminNotes } as any : {}),
        createdByAdminName: bookingData.createdByAdminName || user?.name || userObj?.companyName || adminDisplayName || currentUserEmail || 'Admin',
        createdByAdminEmail: bookingData.createdByAdminEmail || currentUserEmail || (user as any)?.email || '',
      };

      if (isFirebaseConfigured && db) {
        try {
          await setDoc(doc(db, 'bookings', fullBooking.id), JSON.parse(JSON.stringify(fullBooking)));
          console.log('✅ [Manual Booking] Successfully saved to Firestore:', fullBooking.id);
        } catch (cloudErr) {
          console.warn('⚠️ Firestore manual booking save failed, caching locally:', cloudErr);
        }
      }

      // Dispatch booking confirmation email to the player if a real player email was provided
      const isRealPlayerEmail =
        Boolean(resolvedPlayerEmail) &&
        resolvedPlayerEmail.includes('@') &&
        !resolvedPlayerEmail.toLowerCase().includes('@internal') &&
        resolvedPlayerEmail.toLowerCase() !== 'walkin@bookpicklecourt.com';
      if (isRealPlayerEmail) {
        sendBookingConfirmationEmail({
          bookingId: fullBooking.bookingReference || fullBooking.id,
          courtName: fullBooking.courtName,
          date: fullBooking.date,
          slots: fullBooking.slots || [],
          totalCost: fullBooking.totalCost || 0,
          userEmail: resolvedPlayerEmail,
          userName: resolvedPlayerName,
          paymentMethod: fullBooking.paymentMethod || 'cash',
          bookingReference: fullBooking.bookingReference || fullBooking.id,
          ownerCompanyName: resolvedOwnerCompanyName || fullBooking.courtName,
          ownerCompanyAddress: resolvedOwnerAddress,
          ownerEmail: resolvedOwnerEmail,
          ownerPhone: resolvedOwnerPhone,
        }).catch((err) => console.warn('Manual booking confirmation email failed:', err));
      }

      const updatedBookings = [fullBooking, ...bookings];
      setBookings(updatedBookings);

      try {
        localStorage.setItem('picklepoint_bookings', JSON.stringify(updatedBookings));
        sessionStorage.setItem('picklepoint_bookings', JSON.stringify(updatedBookings));
      } catch (e) {
        console.warn('Failed to update local storage for manual booking:', e);
      }

      setManualBookingInitialParams(null);
      setActiveTab('checkouts');
      setCheckoutStatusFilter('all');
      setCheckoutCategoryFilter('all');

      showModalAlert(
        'Reservation Created!',
        `Manual reservation for ${fullBooking.userName} (${fullBooking.courtName} - ${fullBooking.date}) has been created successfully. Redirecting you to Checkouts to view the booking.`,
        'success'
      );
    } catch (err: any) {
      console.error('Failed to create manual booking:', err);
      showModalAlert('Booking Failed', 'Failed to create manual booking: ' + (err as Error).message, 'error');
      throw err;
    } finally {
      setIsSubmittingManualBooking(false);
    }
  };

  const handleUpdateManualBookingDetails = async (
    targetBooking: string | Booking,
    updatedData: BookingUpdatePayload
  ) => {
    try {
      const modifierEmail = currentUserEmail || (user as any)?.email || 'admin@picklepoint.com';
      const modifierName = user?.name || userObj?.companyName || adminDisplayName || 'Admin';
      const modifiedTimestamp = new Date().toISOString();

      const updatePayload: Record<string, any> = {
        lastModifiedByAdminEmail: modifierEmail,
        lastModifiedByAdminName: modifierName,
        lastModifiedAt: modifiedTimestamp,
      };

      if (updatedData.userName !== undefined || updatedData.userEmail !== undefined || updatedData.userPhone !== undefined) {
        const targetEmail = (updatedData.userEmail ?? (typeof targetBooking === 'object' ? targetBooking.userEmail || targetBooking.user?.email : '') ?? '').trim();
        const targetName = (updatedData.userName ?? (typeof targetBooking === 'object' ? targetBooking.userName || targetBooking.user?.name : '') ?? '').trim();
        const matchedAccount = users.find(
          (u) =>
            (targetEmail && u.email?.toLowerCase() === targetEmail.toLowerCase()) ||
            (!targetEmail && targetName && u.name?.trim().toLowerCase() === targetName.toLowerCase())
        );
        const existingUid = typeof targetBooking === 'object' ? (targetBooking as any).userId || targetBooking.user?.uid : undefined;
        const resolvedUid = matchedAccount?.uid || existingUid || '';

        if (updatedData.userName !== undefined) updatePayload.userName = updatedData.userName;
        if (updatedData.userEmail !== undefined) updatePayload.userEmail = updatedData.userEmail;
        if (updatedData.userPhone !== undefined) updatePayload.userPhone = updatedData.userPhone;
        if (resolvedUid) updatePayload.userId = resolvedUid;

        updatePayload.user = {
          ...(typeof targetBooking === 'object' ? targetBooking.user : {}),
          ...(resolvedUid ? { uid: resolvedUid } : {}),
          name: targetName || (typeof targetBooking === 'object' ? targetBooking.user?.name : '') || 'Player',
          email: targetEmail || matchedAccount?.email || (typeof targetBooking === 'object' ? targetBooking.user?.email : '') || '',
          phone: updatedData.userPhone ?? (typeof targetBooking === 'object' ? targetBooking.user?.phone : '') ?? '',
        };
      }
      if (updatedData.paymentMethod !== undefined) updatePayload.paymentMethod = updatedData.paymentMethod;
      if (updatedData.totalCost !== undefined) updatePayload.totalCost = updatedData.totalCost;
      if (updatedData.date !== undefined) updatePayload.date = updatedData.date;
      if (updatedData.slots !== undefined) updatePayload.slots = updatedData.slots;
      if (updatedData.courtId !== undefined) updatePayload.courtId = updatedData.courtId;
      if (updatedData.courtName !== undefined) updatePayload.courtName = updatedData.courtName;
      if (updatedData.status !== undefined) {
        updatePayload.status = updatedData.status;
        updatePayload.paymentStatus =
          updatedData.status === 'approved'
            ? 'paid'
            : updatedData.status === 'cancelled'
            ? 'failed'
            : 'pending_verification';
      }

      await syncBookingUpdateToCloudAndStorage(targetBooking, updatePayload);

      showModalAlert('Booking Updated', 'Reservation details updated successfully.', 'success');
    } catch (err: any) {
      console.error('Failed to update booking:', err);
      showModalAlert('Update Failed', err?.message || 'Failed to update reservation details.', 'error');
    }
  };



  const handleConfirmWeatherStoppage = async () => {
    if (!weatherBooking) return;
    const voucherPercent = stoppageDuration === 'under_30' ? 100 : 50;
    const vCode = `RAINOUT-${voucherPercent}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const vId = 'vouch-' + Date.now();

    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 30);

    const targetCourt = courts.find(c => c.id === weatherBooking.courtId);
    const resolvedCompanyId = weatherBooking.companyId || targetCourt?.companyId || '';
    const resolvedCompanyName = weatherBooking.ownerCompanyName || targetCourt?.ownerCompanyName || weatherBooking.courtName || effectiveOrgName || 'Facility';

    const voucherPayload: Voucher = {
      id: vId,
      code: vCode,
      type: 'rainout_voucher',
      discountType: 'percentage',
      discountValue: voucherPercent,
      companyId: resolvedCompanyId || undefined,
      companyName: resolvedCompanyName,
      courtId: weatherBooking.courtId,
      ownerId: targetCourt?.ownerId || weatherBooking.courtOwnerId || currentUserUid,
      issuedToEmail: weatherBooking.user.email?.toLowerCase(),
      issuedToName: weatherBooking.user.name,
      sourceBookingId: weatherBooking.id,
      maxUses: 1,
      usedCount: 0,
      expiryDate: expiryDate.toISOString().split('T')[0],
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    setActionLoading(weatherBooking.id);
    try {
      if (isFirebaseConfigured && db) {
        try {
          await setDoc(doc(db, 'vouchers', vId), JSON.parse(JSON.stringify(voucherPayload)));
          await updateDoc(doc(db, 'bookings', weatherBooking.id), { status: 'cancelled' });
        } catch (cloudErr) {
          console.warn('Firestore weather stoppage write failed (check security rules), storing locally:', cloudErr);
        }
      }

      const vStr = localStorage.getItem('picklepoint_vouchers');
      const localV = vStr ? JSON.parse(vStr) as Voucher[] : [];
      localV.push(voucherPayload);
      localStorage.setItem('picklepoint_vouchers', JSON.stringify(localV));

      const bStr = localStorage.getItem('picklepoint_bookings');
      if (bStr) {
        const localB = JSON.parse(bStr) as Booking[];
        const updated = localB.map(b => b.id === weatherBooking.id ? { ...b, status: 'cancelled' as const } : b);
        localStorage.setItem('picklepoint_bookings', JSON.stringify(updated));
      }

      setVouchers(prev => [voucherPayload, ...prev]);
      setBookings(prev => prev.map(b => b.id === weatherBooking.id ? { ...b, status: 'cancelled' } : b));

      sendVoucherIssuedEmail({
        userEmail: weatherBooking.user.email,
        userName: weatherBooking.user.name,
        voucherCode: vCode,
        discountText: `${voucherPercent}% Off Court Rebooking`,
        reasonText: `We are sorry your match at ${weatherBooking.courtName} was interrupted by weather (${stoppageDuration === 'under_30' ? 'less than 30 mins played' : 'over 30 mins played'}).`,
        expiryDate: voucherPayload.expiryDate,
        companyName: voucherPayload.companyName,
      }).catch(err => console.warn('Voucher email failed:', err));

      setWeatherModalOpen(false);
      setWeatherBooking(null);
      alert(`Rainout ${voucherPercent}% Rebooking Voucher issued! Code: ${vCode}`);
    } catch (err) {
      console.error('Failed to issue rainout voucher:', err);
      alert('Failed to issue rainout voucher: ' + (err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  // Rental Modal States
  const [rentalModalOpen, setRentalModalOpen] = useState(false);
  const [editingRental, setEditingRental] = useState<RentalItem | null>(null);
  const [rentalName, setRentalName] = useState('');
  const [rentalDescription, setRentalDescription] = useState('');
  const [rentalPrice, setRentalPrice] = useState(80);
  const [rentalPricingType, setRentalPricingType] = useState<'per_booking' | 'per_hour' | 'per_session'>('per_booking');
  const [rentalQuantity, setRentalQuantity] = useState(20);
  const [rentalEnabled, setRentalEnabled] = useState(true);
  const [rentalImages, setRentalImages] = useState<string[]>([]);
  const [rentalDragActive, setRentalDragActive] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // PSGC API states
  const [regions, setRegions] = useState<{ code: string; name: string }[]>(REGIONS_FALLBACK);
  const [provinces, setProvinces] = useState<{ code: string; name: string }[]>([]);
  const [cities, setCities] = useState<{ code: string; name: string }[]>([]);
  const [barangays, setBarangays] = useState<{ code: string; name: string }[]>([]);

  const [selectedRegion, setSelectedRegion] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedBarangay, setSelectedBarangay] = useState('');

  const [regionName, setRegionName] = useState('');
  const [provinceName, setProvinceName] = useState('');
  const [cityName, setCityName] = useState('');
  const [barangayName, setBarangayName] = useState('');

  const [courtFormError, setCourtFormError] = useState('');

  const courtConstructedFallbackAddress = useMemo(() => {
    return [
      courtName,
      courtAddressLine1,
      courtAddressLine2,
      barangayName ? `Brgy. ${barangayName}` : '',
      cityName,
      provinceName,
      courtPostalCode,
      courtCountry
    ].filter(Boolean).join(', ');
  }, [courtName, courtAddressLine1, courtAddressLine2, barangayName, cityName, provinceName, courtPostalCode, courtCountry]);

  const parsedCourtMap = useMemo(() => {
    return parseGoogleMapsUrl(courtMapUrl, courtConstructedFallbackAddress);
  }, [courtMapUrl, courtConstructedFallbackAddress]);

  const effectiveOrgShortLocation = useMemo(() => {
    const city = myCompany?.municipality || (myCompany as any)?.city || orgCityName;
    const province = myCompany?.province || orgProvinceName;
    const country = myCompany?.country || orgCountry || 'Philippines';

    const parts = [city, province, country].filter(Boolean);
    if (parts.length > 0) return parts.join(', ');

    return 'Libmanan, Camarines Sur, Philippines';
  }, [myCompany, orgCityName, orgProvinceName, orgCountry]);

  const effectiveOrgAddress = myCompany?.address ||
    [
      (myCompany as any)?.addressLine1,
      (myCompany as any)?.barangay,
      (myCompany as any)?.city,
      (myCompany as any)?.province,
      (myCompany as any)?.region,
      (myCompany as any)?.postalCode,
      'Philippines'
    ].filter(Boolean).join(', ') ||
    '#158 Herrera St, Zone 1, Brgy. Puro-Batia, Libmanan, Camarines Sur, Region V (Bicol Region), 4407, Philippines';

  const [adminDisplayName, setAdminDisplayName] = useState(user?.name || '');
  const [adminPhone, setAdminPhone] = useState('');
  const [_adminProfileSaveSuccess, setAdminProfileSaveSuccess] = useState(false);

  useEffect(() => {
    if (user?.name) {
      setAdminDisplayName(user.name);
    }
  }, [user]);

  const handleSaveAdminPersonalProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserUid || currentUserUid === 'unknown') return;

    try {
      if (isFirebaseConfigured && db) {
        await updateDoc(doc(db, 'users', currentUserUid), {
          name: adminDisplayName.trim(),
          phone: adminPhone.trim(),
        });
      }
      const savedSession = localStorage.getItem('picklepoint_session');
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        parsed.name = adminDisplayName.trim();
        parsed.phone = adminPhone.trim();
        localStorage.setItem('picklepoint_session', JSON.stringify(parsed));
      }
      setAdminProfileSaveSuccess(true);
      setTimeout(() => setAdminProfileSaveSuccess(false), 4000);
    } catch (err) {
      console.error('Failed to update admin personal profile:', err);
      const savedSession = localStorage.getItem('picklepoint_session');
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        parsed.name = adminDisplayName.trim();
        parsed.phone = adminPhone.trim();
        localStorage.setItem('picklepoint_session', JSON.stringify(parsed));
      }
      setAdminProfileSaveSuccess(true);
      setTimeout(() => setAdminProfileSaveSuccess(false), 4000);
    }
  };

  useEffect(() => {
    if (myCompany) {
      if (loadedCompanyIdRef.current === myCompany.id) return;
      loadedCompanyIdRef.current = myCompany.id;

      setOrgProfileName(myCompany.name || '');
      setOrgProfilePhone(myCompany.phone || '');
      setOrgAddressLine1(myCompany.addressLine1 || myCompany.address || '');
      setOrgAddressLine2(myCompany.addressLine2 || '');
      setOrgRegionName(myCompany.region || '');
      setOrgProvinceName(myCompany.province || '');
      setOrgCityName(myCompany.municipality || '');
      setOrgBarangayName(myCompany.barangay || '');
      setOrgPostalCode(myCompany.postalCode || '');
      setOrgCountry(myCompany.country || 'Philippines');
      setOrgProfileWebsite(myCompany.websiteUrl || '');
      setOrgProfileFacebook(myCompany.facebookUrl || '');
      setOrgProfileInstagram(myCompany.instagramUrl || '');
      setOrgProfileLogoUrl(myCompany.logoUrl || null);
      setOrgSubdomain(myCompany.subdomain || myCompany.id || '');
      setBookingLeadTimeMinutes(myCompany.bookingLeadTimeMinutes ?? 30);
      if (myCompany.operatingHours) {
        setOrgOperatingHours({
          ...DEFAULT_OPERATING_HOURS,
          ...myCompany.operatingHours,
        });
      } else {
        setOrgOperatingHours(DEFAULT_OPERATING_HOURS);
      }

      // Pre-select PSGC region and cascade provinces/cities if company has region data
      const activeRegions = regions.length > 0 ? regions : REGIONS_FALLBACK;
      if (myCompany.region) {
        const matchReg = activeRegions.find(
          (r) => r.name.toLowerCase() === myCompany.region?.toLowerCase() || r.code === myCompany.region
        );
        if (matchReg) {
          setOrgSelectedRegion(matchReg.code);
          safeFetchPsgcJson(`https://psgc.cloud/api/regions/${matchReg.code}/provinces`)
            .then((provs) => {
              const hasProvinces = Array.isArray(provs) && provs.length > 0;
              setOrgProvinces(hasProvinces ? provs : []);

              if (!hasProvinces) {
                return safeFetchPsgcJson(`https://psgc.cloud/api/regions/${matchReg.code}/cities-municipalities`)
                  .then((cts) => {
                    if (Array.isArray(cts)) {
                      setOrgCities(cts);
                      if (myCompany.municipality) {
                        const matchCity = cts.find(
                          (c: any) =>
                            c.name.toLowerCase() === myCompany.municipality?.toLowerCase() ||
                            c.code === myCompany.municipality
                        );
                        if (matchCity) {
                          setOrgSelectedCity(matchCity.code);
                          safeFetchPsgcJson(`https://psgc.cloud/api/cities-municipalities/${matchCity.code}/barangays`)
                            .then((brgys) => {
                              if (Array.isArray(brgys)) {
                                setOrgBarangays(brgys);
                                if (myCompany.barangay) {
                                  const matchB = brgys.find(
                                    (b: any) =>
                                      b.name.toLowerCase() === myCompany.barangay?.toLowerCase() ||
                                      b.code === myCompany.barangay
                                  );
                                  if (matchB) setOrgSelectedBarangay(matchB.code);
                                }
                              }
                            })
                            .catch(() => {});
                        }
                      }
                    }
                  });
              } else if (myCompany.province) {
                const matchProv = provs.find(
                  (p: any) =>
                    p.name.toLowerCase() === myCompany.province?.toLowerCase() ||
                    p.code === myCompany.province
                );
                if (matchProv) {
                  setOrgSelectedProvince(matchProv.code);
                  return safeFetchPsgcJson(`https://psgc.cloud/api/provinces/${matchProv.code}/cities-municipalities`)
                    .then((cts) => {
                      if (Array.isArray(cts)) {
                        setOrgCities(cts);
                        if (myCompany.municipality) {
                          const matchCity = cts.find(
                            (c: any) =>
                              c.name.toLowerCase() === myCompany.municipality?.toLowerCase() ||
                              c.code === myCompany.municipality
                          );
                          if (matchCity) {
                            setOrgSelectedCity(matchCity.code);
                            safeFetchPsgcJson(`https://psgc.cloud/api/cities-municipalities/${matchCity.code}/barangays`)
                              .then((brgys) => {
                                if (Array.isArray(brgys)) {
                                  setOrgBarangays(brgys);
                                  if (myCompany.barangay) {
                                    const matchB = brgys.find(
                                      (b: any) =>
                                        b.name.toLowerCase() === myCompany.barangay?.toLowerCase() ||
                                        b.code === myCompany.barangay
                                    );
                                    if (matchB) setOrgSelectedBarangay(matchB.code);
                                  }
                                }
                              })
                              .catch(() => {});
                          }
                        }
                      }
                    });
                }
              }
            })
            .catch(() => {});
        }
      }
    }
  }, [myCompany, regions]);

  const handleSaveLeadTimeSettings = async () => {
    setLeadTimeSaveLoading(true);
    try {
      const companyDocId = myCompany?.id || (currentUserUid !== 'unknown' ? currentUserUid : 'company-' + currentUserEmail.replace(/[^a-zA-Z0-9]/g, '_'));

      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'companies', companyDocId), { bookingLeadTimeMinutes }, { merge: true });
        await setDoc(doc(db, 'settings', 'booking_rules', 'users', currentUserUid), { bookingLeadTimeMinutes }, { merge: true });
      }

      const compStr = localStorage.getItem('picklepoint_companies');
      if (compStr) {
        const localComps = JSON.parse(compStr) as Company[];
        const updated = localComps.map(c => c.id === companyDocId || (c.clientAdminEmail && currentUserEmail && c.clientAdminEmail.toLowerCase() === currentUserEmail.toLowerCase()) ? { ...c, bookingLeadTimeMinutes } : c);
        localStorage.setItem('picklepoint_companies', JSON.stringify(updated));
        setCompanies(updated);
      }
      localStorage.setItem(`picklepoint_booking_lead_time_${currentUserUid}`, String(bookingLeadTimeMinutes));

      setLeadTimeSaveSuccess(true);
      setTimeout(() => setLeadTimeSaveSuccess(false), 3500);
    } catch (err) {
      console.error('Failed to save lead time settings:', err);
      alert('Failed to save lead time settings: ' + (err as Error).message);
    } finally {
      setLeadTimeSaveLoading(false);
    }
  };

  const extractCodeValue = (val: any): string => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'object' && val.target && typeof val.target.value === 'string') {
      return val.target.value;
    }
    return String(val);
  };

  const handleOrgRegionChange = async (val: any) => {
    const code = extractCodeValue(val);
    setOrgSelectedRegion(code);
    const activeRegions = regions.length > 0 ? regions : REGIONS_FALLBACK;
    const regionObj = activeRegions.find((r) => r.code === code);
    setOrgRegionName(regionObj ? regionObj.name : '');
    
    setOrgSelectedProvince('');
    setOrgProvinceName('');
    setOrgSelectedCity('');
    setOrgCityName('');
    setOrgSelectedBarangay('');
    setOrgBarangayName('');
    
    setOrgProvinces([]);
    setOrgCities([]);
    setOrgBarangays([]);
    
    if (code) {
      try {
        const provs = await safeFetchPsgcJson(`https://psgc.cloud/api/regions/${code}/provinces`);
        const hasProvinces = Array.isArray(provs) && provs.length > 0;
        setOrgProvinces(hasProvinces ? provs : []);
        
        if (!hasProvinces) {
          const cts = await safeFetchPsgcJson(`https://psgc.cloud/api/regions/${code}/cities-municipalities`);
          setOrgCities(Array.isArray(cts) ? cts : []);
        }
      } catch (err) {}
    }
  };

  const handleOrgProvinceChange = async (val: any) => {
    const code = extractCodeValue(val);
    setOrgSelectedProvince(code);
    const provObj = orgProvinces.find(p => p.code === code);
    setOrgProvinceName(provObj ? provObj.name : '');
    
    setOrgSelectedCity('');
    setOrgCityName('');
    setOrgSelectedBarangay('');
    setOrgBarangayName('');
    
    setOrgCities([]);
    setOrgBarangays([]);
    
    if (code) {
      try {
        const cts = await safeFetchPsgcJson(`https://psgc.cloud/api/provinces/${code}/cities-municipalities`);
        setOrgCities(Array.isArray(cts) ? cts : []);
      } catch (err) {}
    }
  };

  const handleOrgCityChange = async (val: any) => {
    const code = extractCodeValue(val);
    setOrgSelectedCity(code);
    const cityObj = orgCities.find(c => c.code === code);
    setOrgCityName(cityObj ? cityObj.name : '');
    
    setOrgSelectedBarangay('');
    setOrgBarangayName('');
    
    setOrgBarangays([]);
    
    if (code) {
      try {
        const brgys = await safeFetchPsgcJson(`https://psgc.cloud/api/cities-municipalities/${code}/barangays`);
        setOrgBarangays(Array.isArray(brgys) ? brgys : []);
      } catch (err) {}
    }
  };

  const handleOrgBarangayChange = (val: any) => {
    const code = extractCodeValue(val);
    setOrgSelectedBarangay(code);
    const brgyObj = orgBarangays.find(b => b.code === code);
    setOrgBarangayName(brgyObj ? brgyObj.name : '');
  };


  const handleSaveOrgProfile = async (e?: React.FormEvent) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    
    const companyDocId = myCompany?.id || (currentUserUid !== 'unknown' ? currentUserUid : 'company-' + currentUserEmail.replace(/[^a-zA-Z0-9]/g, '_'));

    setOrgProfileSaveLoading(true);

    const addressParts = [
      orgAddressLine1.trim(),
      orgAddressLine2.trim(),
      orgBarangayName ? `Brgy. ${orgBarangayName}` : '',
      orgCityName,
      orgProvinceName,
      orgRegionName,
      orgPostalCode.trim(),
      orgCountry.trim()
    ].filter(Boolean);

    const constructedAddress = addressParts.join(', ');

    const updatedCompany: Company = {
      id: companyDocId,
      name: orgProfileName.trim() || myCompany?.name || 'Facility',
      address: constructedAddress || myCompany?.address || '',
      clientAdminEmail: currentUserEmail || myCompany?.clientAdminEmail || '',
      status: myCompany?.status || 'active',
      createdAt: myCompany?.createdAt || new Date().toISOString(),
      phone: orgProfilePhone.trim() || '',
      websiteUrl: orgProfileWebsite.trim() || '',
      facebookUrl: orgProfileFacebook.trim() || '',
      instagramUrl: orgProfileInstagram.trim() || '',
      logoUrl: orgProfileLogoUrl || '',
      addressLine1: orgAddressLine1.trim(),
      addressLine2: orgAddressLine2.trim(),
      barangay: orgBarangayName,
      municipality: orgCityName,
      province: orgProvinceName,
      region: orgRegionName,
      country: orgCountry.trim() || 'Philippines',
      postalCode: orgPostalCode.trim(),
      operatingHours: orgOperatingHours,
      subdomain: orgSubdomain.trim().toLowerCase().replace(/[^a-z0-9-]/g, ''),
    };

    try {
      if (isFirebaseConfigured && db) {
        try {
          // Save directly to Firestore companies collection
          await setDoc(doc(db, 'companies', companyDocId), updatedCompany, { merge: true });

          // Also save/merge into user document in Firestore for instant multi-way lookup
          if (currentUserUid && currentUserUid !== 'unknown') {
            await setDoc(doc(db, 'users', currentUserUid), {
              companyId: companyDocId,
              companyName: updatedCompany.name,
              companyAddress: updatedCompany.address,
              companyLogoUrl: updatedCompany.logoUrl,
            }, { merge: true });
          }
        } catch (cloudErr) {
          console.warn('Firestore company profile update failed, persisting locally:', cloudErr);
        }
      }

      const compStr = localStorage.getItem('picklepoint_companies');
      const localComps = (compStr ? JSON.parse(compStr) : []) as Company[];
      const existingIdx = localComps.findIndex((c) => c.id === companyDocId || c.clientAdminEmail?.toLowerCase() === currentUserEmail);
      if (existingIdx >= 0) {
        localComps[existingIdx] = updatedCompany;
      } else {
        localComps.push(updatedCompany);
      }
      localStorage.setItem('picklepoint_companies', JSON.stringify(localComps));

      setCompanies((prev) => {
        const idx = prev.findIndex((c) => c.id === companyDocId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = updatedCompany;
          return updated;
        }
        return [...prev, updatedCompany];
      });

      setOrgProfileSaveSuccess(true);
      setTimeout(() => setOrgProfileSaveSuccess(false), 4000);
    } catch (err) {
      console.error('Failed to update organization profile:', err);
      alert('Failed to update organization profile: ' + (err as Error).message);
    } finally {
      setOrgProfileSaveLoading(false);
    }
  };

  // Fetch all data
  const fetchData = async (isBackgroundSilent = false) => {
    // Only show full-screen spinner if we don't have any cached data loaded yet
    if (!isBackgroundSilent && courts.length === 0 && bookings.length === 0 && openPlayEvents.length === 0) {
      setLoading(true);
    }

    try {
      if (isFirebaseConfigured && db) {
        // Parallel queries via Promise.allSettled to drastically reduce network round trips on mobile
        // Fetch all companies globally so client admins and staff always resolve their facility record reliably
        const compPromise = getDocs(collection(db, 'companies'));
        const courtsPromise = getDocs(collection(db, 'courts'));
        const bookingsPromise = getDocs(collection(db, 'bookings'));
        const usersPromise = getDocs(collection(db, 'users'));
        const invitationsPromise = getDocs(collection(db, 'invitations'));
        const eventsPromise = getDocs(collection(db, 'openplay_events'));
        const regsPromise = getDocs(collection(db, 'openplay_registrations'));
        const tournamentsPromise = getDocs(collection(db, 'tournaments'));
        const tournamentRegsPromise = getDocs(collection(db, 'tournament_registrations'));
        const vouchersPromise = getDocs(collection(db, 'vouchers'));
        const shortLinksPromise = getDocs(collection(db, 'short_links'));
        const remindersPromise = currentUserUid ? getDoc(doc(db, 'settings', 'reminders', 'users', currentUserUid)) : Promise.resolve(null);
        const globalGcashPromise = getDoc(doc(db, 'settings', 'checkout'));

        const [
          compRes,
          courtsRes,
          bookingsRes,
          usersRes,
          invitationsRes,
          eventsRes,
          regsRes,
          tournamentsRes,
          tournamentRegsRes,
          vouchersRes,
          shortLinksRes,
          remindersRes,
          globalGcashRes
        ] = await Promise.allSettled([
          compPromise,
          courtsPromise,
          bookingsPromise,
          usersPromise,
          invitationsPromise,
          eventsPromise,
          regsPromise,
          tournamentsPromise,
          tournamentRegsPromise,
          vouchersPromise,
          shortLinksPromise,
          remindersPromise,
          globalGcashPromise
        ]);

        // 1. Process Companies
        let loadedCompanies: Company[] = [];
        const stubCompanyDocIdsToDelete: string[] = [];
        if (compRes.status === 'fulfilled' && compRes.value) {
          compRes.value.forEach((docSnap) => {
            const cData = { id: docSnap.id, ...docSnap.data() } as Company;
            if (isGenericStubComp(cData)) {
              stubCompanyDocIdsToDelete.push(docSnap.id);
            } else {
              loadedCompanies.push(cData);
            }
          });
        }
        if (loadedCompanies.length === 0) {
          const compStr = localStorage.getItem('picklepoint_companies');
          const rawLocal: Company[] = compStr ? JSON.parse(compStr) : [];
          loadedCompanies = rawLocal.filter(c => !isGenericStubComp(c));
        }

        // Auto-purge legacy stub company documents in Firestore so they never re-emerge
        for (const stubId of stubCompanyDocIdsToDelete) {
          deleteDoc(doc(db, 'companies', stubId)).catch(() => {});
        }

        setCompanies(loadedCompanies);
        try { localStorage.setItem('picklepoint_companies', JSON.stringify(loadedCompanies)); } catch (e) {}

        const myActiveCompany = loadedCompanies.find((c) =>
          (c.clientAdminEmail && currentUserEmail && c.clientAdminEmail.toLowerCase() === currentUserEmail.toLowerCase()) ||
          c.id === currentUserUid ||
          c.id === (user as any)?.companyId ||
          (c.name && (user as any)?.companyName && c.name.toLowerCase() === (user as any).companyName.toLowerCase())
        );

        // 2. Process Courts
        let loadedCourts: Court[] = [];
        if (courtsRes.status === 'fulfilled' && courtsRes.value) {
          courtsRes.value.forEach((docSnap) => {
            if (docSnap.id !== 'court-championship') {
              loadedCourts.push({ id: docSnap.id, ...docSnap.data() } as Court);
            }
          });
        }
        if (loadedCourts.length === 0) {
          const courtsStr = localStorage.getItem('picklepoint_courts');
          loadedCourts = courtsStr ? JSON.parse(courtsStr) : [];
          loadedCourts = loadedCourts.filter(c => c.id !== 'court-championship');
        }
        setCourts(loadedCourts);
        try { localStorage.setItem('picklepoint_courts', JSON.stringify(loadedCourts)); } catch (e) {}

        const scopedAdminCourts = (() => {
          const hostEmail = currentUserEmail.trim().toLowerCase();
          const hostCompanyId = myActiveCompany?.id || (user as any)?.companyId;
          const hostCompName = (myActiveCompany?.name || (user as any)?.companyName || '').trim().toLowerCase();
          const inviterEmail = ((user as any)?.invitedBy || myActiveCompany?.clientAdminEmail || '').trim().toLowerCase();
          const isGenericPlaceholder = !hostCompName || hostCompName === 'picklepoint venue' || hostCompName === 'book picklecourt venue';

          const matched = loadedCourts.filter((c) => {
            if (c.ownerId && currentUserUid && currentUserUid !== 'unknown' && c.ownerId === currentUserUid) return true;
            if (hostEmail) {
              if (c.ownerEmail && c.ownerEmail.trim().toLowerCase() === hostEmail) return true;
              if (c.createdByEmail && c.createdByEmail.trim().toLowerCase() === hostEmail) return true;
            }
            if (inviterEmail) {
              if (c.ownerEmail && c.ownerEmail.trim().toLowerCase() === inviterEmail) return true;
              if (c.createdByEmail && c.createdByEmail.trim().toLowerCase() === inviterEmail) return true;
            }
            if (hostCompanyId && c.companyId && c.companyId === hostCompanyId) return true;
            if (!isGenericPlaceholder) {
              if (c.ownerCompanyName && c.ownerCompanyName.trim().toLowerCase() === hostCompName) return true;
              if (c.companyName && c.companyName.trim().toLowerCase() === hostCompName) return true;
            }
            return false;
          });

          if (matched.length > 0) return matched;
          if (!isSuperAdmin) return [];
          if (isSuperAdmin && !myActiveCompany) return loadedCourts;
          return [];
        })();
        void scopedAdminCourts;

        // 3. Process Bookings (Single fetch reused for bookings and OpenPlay registrations!)
        let localBookingsList: Booking[] = [];
        const localBookingsStr = localStorage.getItem('picklepoint_bookings');
        if (localBookingsStr) {
          try {
            const parsed = JSON.parse(localBookingsStr);
            if (Array.isArray(parsed)) localBookingsList = parsed as Booking[];
          } catch (e) {}
        }

        const cloudBookingDocs: { docId: string; data: Booking }[] = [];
        if (bookingsRes.status === 'fulfilled' && bookingsRes.value) {
          bookingsRes.value.forEach((docSnap) => {
            cloudBookingDocs.push({ docId: docSnap.id, data: docSnap.data() as Booking });
          });
        }

        let loadedBookings: Booking[] = mergeAndDeduplicateBookings(cloudBookingDocs, localBookingsList);
        loadedBookings.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setBookings(loadedBookings);

        // 4. Process OpenPlay Events
        const eventsMap = new Map<string, OpenPlayEvent>();
        const localEventsStr = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
        if (localEventsStr) {
          try {
            const localEventsRaw = JSON.parse(localEventsStr);
            localEventsRaw.forEach((e: any) => {
              const normalized = normalizeOpenPlayEvent(e.id || 'op-' + Date.now(), e);
              if (normalized.id) eventsMap.set(normalized.id, normalized);
            });
          } catch (e) {}
        }
        if (eventsRes.status === 'fulfilled' && eventsRes.value) {
          eventsRes.value.forEach((dSnap) => {
            const cloudEvent = normalizeOpenPlayEvent(dSnap.id, dSnap.data());
            eventsMap.set(cloudEvent.id, cloudEvent);
          });
        }
        const mergedEvents = Array.from(eventsMap.values());
        try {
          localStorage.setItem('picklepoint_openplay_events', JSON.stringify(mergedEvents));
          sessionStorage.setItem('picklepoint_openplay_events', JSON.stringify(mergedEvents));
        } catch (e) {}
        setOpenPlayEvents(mergedEvents);

        // 4b. Process Tournaments
        const tournamentsMap = new Map<string, TournamentEvent>();
        const localTournamentsStr = localStorage.getItem('picklepoint_tournaments');
        if (localTournamentsStr) {
          try {
            const parsedT = JSON.parse(localTournamentsStr) as TournamentEvent[];
            parsedT.forEach((t) => {
              if (t?.id) tournamentsMap.set(t.id, t);
            });
          } catch (e) {}
        }
        if (tournamentsRes.status === 'fulfilled' && tournamentsRes.value) {
          tournamentsRes.value.forEach((dSnap) => {
            const data = dSnap.data() as TournamentEvent;
            tournamentsMap.set(dSnap.id, { ...data, id: dSnap.id });
          });
        }
        const mergedTournaments = Array.from(tournamentsMap.values());
        try { localStorage.setItem('picklepoint_tournaments', JSON.stringify(mergedTournaments)); } catch (e) {}
        setTournaments(mergedTournaments);

        // 4c. Process Tournament Registrations
        const tRegMap = new Map<string, TournamentRegistration>();
        const localTRegsStr = localStorage.getItem('picklepoint_tournament_registrations');
        if (localTRegsStr) {
          try {
            const parsedTR = JSON.parse(localTRegsStr) as TournamentRegistration[];
            parsedTR.forEach((r) => {
              if (r?.id) tRegMap.set(r.id, r);
            });
          } catch (e) {}
        }
        if (tournamentRegsRes.status === 'fulfilled' && tournamentRegsRes.value) {
          tournamentRegsRes.value.forEach((dSnap) => {
            const data = dSnap.data() as TournamentRegistration;
            tRegMap.set(dSnap.id, { ...data, id: dSnap.id });
          });
        }
        const mergedTRegs = Array.from(tRegMap.values());
        try { localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(mergedTRegs)); } catch (e) {}
        setTournamentRegistrations(mergedTRegs);

        // 5. Process OpenPlay Registrations
        const regMap = new Map<string, OpenPlayRegistration>();
        const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations') || sessionStorage.getItem('picklepoint_openplay_registrations');
        if (localRegsStr) {
          try {
            const allRegs = JSON.parse(localRegsStr) as OpenPlayRegistration[];
            allRegs.forEach((r) => {
              if (r.eventId) regMap.set(r.id, r);
            });
          } catch (e) {}
        }

        // Extract open play bookings from already fetched cloudBookingDocs
        cloudBookingDocs.forEach(({ docId, data: b }: any) => {
          if ((b.type === 'open_play' || b.type === 'openplay' || b.openPlayEventId) && b.openPlayEventId) {
            if (b.status === 'cancelled') {
              regMap.delete(docId);
            } else {
              const existing = regMap.get(docId);
              const resolvedPayStatus = b.paymentStatus || (b.status === 'approved' ? 'paid' : 'pending_verification');
              const resolvedRegStatus = b.status || (b.paymentStatus === 'paid' ? 'approved' : 'pending');
              regMap.set(docId, {
                id: docId,
                eventId: b.openPlayEventId,
                eventTitle: b.openPlayTitle || b.courtName,
                playerUid: b.userId || b.user?.uid || '',
                playerName: b.user?.name || b.userName || 'Player',
                playerEmail: b.user?.email || b.userEmail || '',
                playerPhone: b.userPhone,
                playerCount: b.playerCount || 1,
                guestCount: b.guestCount || (b.guests?.length || 0),
                guests: b.guests || [],
                guestNames: b.guestNames || [],
                guestEmails: b.guestEmails || [],
                gcashReferenceNumber: b.gcashReferenceNumber,
                receiptImageUrl: b.receiptImageUrl || existing?.receiptImageUrl,
                paymentStatus: resolvedPayStatus,
                status: resolvedRegStatus,
                createdAt: b.createdAt || new Date().toISOString(),
                isAddGuestOnly: b.isAddGuestOnly === true,
                primaryPlayerName: b.primaryPlayerName || b.userName || b.user?.name,
                primaryPlayerEmail: b.primaryPlayerEmail || b.userEmail || b.user?.email,
                duprId: b.duprId || b.user?.duprId || existing?.duprId || '',
                adminDuprId: b.adminDuprId || existing?.adminDuprId || '',
                duprRating: b.duprRating || b.user?.duprRating || existing?.duprRating || '',
                adminDuprRating: b.adminDuprRating || existing?.adminDuprRating || '',
              } as OpenPlayRegistration);
            }
          }
        });

        // Merge openplay_registrations collection
        if (regsRes.status === 'fulfilled' && regsRes.value) {
          regsRes.value.forEach((dSnap) => {
            const rData = dSnap.data();
            if (rData.status === 'cancelled') {
              regMap.delete(dSnap.id);
            } else {
              const existing = regMap.get(dSnap.id);
              if (existing) {
                regMap.set(dSnap.id, {
                  ...existing,
                  ...rData,
                  guests: (Array.isArray(rData.guests) && rData.guests.length > 0) ? rData.guests : (existing.guests || []),
                  adminDuprId: rData.adminDuprId || existing.adminDuprId || '',
                  adminDuprRating: rData.adminDuprRating || existing.adminDuprRating || '',
                  duprId: rData.duprId || existing.duprId || '',
                  duprRating: rData.duprRating || existing.duprRating || '',
                });
              } else {
                regMap.set(dSnap.id, { id: dSnap.id, ...rData } as OpenPlayRegistration);
              }
            }
          });
        }
        const loadedOpenPlayRegs = Array.from(regMap.values());
        try {
          localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(loadedOpenPlayRegs));
          sessionStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(loadedOpenPlayRegs));
        } catch (e) {}
        setOpenPlayRegistrations(loadedOpenPlayRegs);

        // 6. Process Users & Invitations
        let loadedUsers: UserAccount[] = [];
        if (usersRes.status === 'fulfilled' && usersRes.value) {
          const userMap = new Map<string, UserAccount>();
          const orphanDocIdsToDelete: string[] = [];

          usersRes.value.forEach((docSnap) => {
            const uData = docSnap.data();
            const emailKey = (uData.email || '').trim().toLowerCase();
            if (!emailKey) return;

            const isPlaceholder = docSnap.id.startsWith('invited-');
            const userObj: UserAccount = {
              uid: docSnap.id,
              ...uData,
              status: uData.status || (uData.isInvitedPending ? 'pending' : 'active'),
            } as UserAccount;

            const existing = userMap.get(emailKey);
            if (!existing) {
              userMap.set(emailKey, userObj);
            } else {
              if (existing.uid?.startsWith('invited-') && !isPlaceholder) {
                orphanDocIdsToDelete.push(existing.uid);
                userObj.companyId = userObj.companyId || existing.companyId;
                userObj.companyName = userObj.companyName || existing.companyName;
                userMap.set(emailKey, userObj);
              } else if (isPlaceholder) {
                orphanDocIdsToDelete.push(docSnap.id);
                existing.companyId = existing.companyId || userObj.companyId;
                existing.companyName = existing.companyName || userObj.companyName;
              } else {
                if (existing.status === 'deleted' && userObj.status !== 'deleted') {
                  orphanDocIdsToDelete.push(existing.uid!);
                  userMap.set(emailKey, userObj);
                } else {
                  orphanDocIdsToDelete.push(docSnap.id);
                }
              }
            }
          });

          // Merge invitations
          if (invitationsRes.status === 'fulfilled' && invitationsRes.value) {
            invitationsRes.value.forEach((invDoc) => {
              const invData = invDoc.data();
              const invEmail = (invData.email || '').trim().toLowerCase();
              if (!invEmail) return;

              // Strictly ignore revoked or deleted invitations
              if (invData.status === 'revoked' || invData.status === 'deleted') {
                return;
              }

              const isPending = invData.status === 'pending';
              const existingUser = userMap.get(invEmail);

              if (!existingUser) {
                if (isPending) {
                  const invRole = invData.role || 'client_admin';
                  const defaultName = invRole === 'manager' ? 'Invited Manager' : invRole === 'editor' ? 'Invited Editor' : 'Invited Client Admin';
                  userMap.set(invEmail, {
                    uid: `invite-${invDoc.id}`,
                    name: invData.name || defaultName,
                    email: invData.email,
                    role: invRole,
                    companyId: invData.companyId || (user as any)?.companyId || myCompany?.id || '',
                    companyName: invData.company || invData.companyName || myCompany?.name || '',
                    permissions: invData.permissions || getUserEffectivePermissions({ role: invRole }),
                    status: 'pending',
                    isInvitedPending: true,
                    isInvitation: true,
                    inviteToken: invDoc.id,
                    invitedBy: invData.invitedBy,
                    expiresAt: invData.expiresAt,
                    customMessage: invData.customMessage,
                    createdAt: invData.createdAt || new Date().toISOString(),
                  });
                }
              } else {
                // If existing user has been removed/demoted to 'player', do not re-promote or re-affiliate
                const invCompId = invData.companyId || '';
                const invCompName = invData.company || invData.companyName || '';
                const invBy = invData.invitedBy || '';

                if (existingUser.role !== 'player') {
                  if (!existingUser.invitedBy && invBy) {
                    existingUser.invitedBy = invBy;
                  }
                  if (!existingUser.companyId && invCompId) {
                    existingUser.companyId = invCompId;
                  }
                  if (!existingUser.companyName && invCompName) {
                    existingUser.companyName = invCompName;
                  }
                  if (!existingUser.inviteToken) {
                    existingUser.inviteToken = invDoc.id;
                  }
                  if (!existingUser.permissions && invData.permissions) {
                    existingUser.permissions = invData.permissions;
                  }

                  // Self-heal Firestore document if it was missing companyId or invitedBy
                  if (
                    db &&
                    existingUser.uid &&
                    !existingUser.uid.startsWith('invite-') &&
                    !existingUser.uid.startsWith('invited-') &&
                    (invCompId || invBy)
                  ) {
                    const healPayload: Record<string, any> = {};
                    if (!existingUser.companyId && invCompId) healPayload.companyId = invCompId;
                    if (!existingUser.companyName && invCompName) healPayload.companyName = invCompName;
                    if (!existingUser.invitedBy && invBy) healPayload.invitedBy = invBy;
                    if (Object.keys(healPayload).length > 0) {
                      updateDoc(doc(db, 'users', existingUser.uid), healPayload).catch(() => {});
                    }
                  }
                }

                if (isPending) {
                  existingUser.status = 'pending';
                  existingUser.isInvitedPending = true;
                  existingUser.isInvitation = true;
                  existingUser.inviteToken = invDoc.id;
                  existingUser.expiresAt = invData.expiresAt;
                  existingUser.invitedBy = invData.invitedBy;
                  existingUser.customMessage = invData.customMessage;
                  if (invData.role) existingUser.role = invData.role;
                  existingUser.companyId = invData.companyId || existingUser.companyId || (user as any)?.companyId || myCompany?.id || '';
                  existingUser.companyName = invData.company || invData.companyName || existingUser.companyName || myCompany?.name || '';
                  existingUser.permissions = invData.permissions || getUserEffectivePermissions({ role: invData.role || existingUser.role });
                  if (invData.name && (!existingUser.name || existingUser.name === 'Player' || existingUser.name.startsWith('Invited'))) {
                    existingUser.name = invData.name;
                  }
                }
              }
            });
          }

          for (const orphanId of orphanDocIdsToDelete) {
            deleteDoc(doc(db, 'users', orphanId)).catch(() => {});
          }

          loadedUsers = Array.from(userMap.values());
        }
        if (loadedUsers.length === 0) {
          const usersStr = localStorage.getItem('picklepoint_users');
          loadedUsers = usersStr ? JSON.parse(usersStr) : [];
        }
        setUsers(loadedUsers);

        // 7. Process GCash Accounts & Checkout Settings
        let gcashAccountsList: GcashAccount[] = [];
        const ownerUidsToTry = new Set<string>();
        if (currentUserUid && currentUserUid !== 'unknown') ownerUidsToTry.add(currentUserUid);
        const hostCompanyId = myActiveCompany?.id || (user as any)?.companyId;
        if (hostCompanyId) ownerUidsToTry.add(hostCompanyId);
        if ((myActiveCompany as any)?.clientAdminUid) ownerUidsToTry.add((myActiveCompany as any).clientAdminUid);
        const inviterEmail = ((user as any)?.invitedBy || myActiveCompany?.clientAdminEmail || '').trim().toLowerCase();
        if (inviterEmail) {
          const inviterUser = loadedUsers.find(u => u.email?.toLowerCase() === inviterEmail);
          if (inviterUser?.uid && !inviterUser.uid.startsWith('invite-')) ownerUidsToTry.add(inviterUser.uid);
        }
        scopedAdminCourts.forEach(c => {
          if (c.ownerId && !c.ownerId.startsWith('invite-')) ownerUidsToTry.add(c.ownerId);
        });

        // Fast parallel fetch of personal settings docs
        const personalFetches = Array.from(ownerUidsToTry).map(async (targetUid) => {
          try {
            const pSnap = await getDoc(doc(db!, 'settings', 'checkout', 'users', targetUid));
            if (pSnap.exists()) {
              const data = pSnap.data();
              if (data.accounts && Array.isArray(data.accounts) && data.accounts.length > 0) {
                return data.accounts as GcashAccount[];
              }
            }
          } catch (e) {}
          const localStr = localStorage.getItem(`picklepoint_checkout_settings_accounts_${targetUid}`);
          if (localStr) {
            try {
              const parsed = JSON.parse(localStr);
              if (Array.isArray(parsed) && parsed.length > 0) return parsed as GcashAccount[];
            } catch (e) {}
          }
          return null;
        });
        const personalResults = await Promise.all(personalFetches);
        for (const res of personalResults) {
          if (res && res.length > 0) {
            gcashAccountsList = res;
            break;
          }
        }
        setPersonalAccounts(gcashAccountsList);

        // Global GCash settings
        if (globalGcashRes.status === 'fulfilled' && globalGcashRes.value && globalGcashRes.value.exists()) {
          const data = globalGcashRes.value.data();
          setGlobalGcashQrSetting(data.gcashQrCode || '');
          setGlobalGcashNameSetting(data.gcashName || '');
          setGlobalGcashNumberSetting(data.gcashNumber || '');
          setGlobalServiceFeeSetting(typeof data.serviceFee === 'number' ? data.serviceFee : 30);
          setGlobalServiceFeeEnabled(data.serviceFeeEnabled !== undefined ? Boolean(data.serviceFeeEnabled) : true);
        } else {
          const globalStr = localStorage.getItem('picklepoint_checkout_settings');
          if (globalStr) {
            try {
              const data = JSON.parse(globalStr);
              setGlobalGcashQrSetting(data.gcashQrCode || '');
              setGlobalGcashNameSetting(data.gcashName || '');
              setGlobalGcashNumberSetting(data.gcashNumber || '');
              setGlobalServiceFeeSetting(typeof data.serviceFee === 'number' ? data.serviceFee : 30);
              setGlobalServiceFeeEnabled(data.serviceFeeEnabled !== undefined ? Boolean(data.serviceFeeEnabled) : true);
            } catch (e) {}
          }
        }

        // 8. Process Vouchers
        let loadedVouchers: Voucher[] = [];
        if (vouchersRes.status === 'fulfilled' && vouchersRes.value) {
          vouchersRes.value.forEach((dSnap) => {
            loadedVouchers.push({ id: dSnap.id, ...dSnap.data() } as Voucher);
          });
        }
        if (loadedVouchers.length === 0) {
          const vStr = localStorage.getItem('picklepoint_vouchers');
          loadedVouchers = vStr ? JSON.parse(vStr) : [];
        }
        loadedVouchers = loadedVouchers.filter(v => !v.ownerId || v.ownerId === currentUserUid);
        setVouchers(loadedVouchers);

        // 9. Process Reminders
        let loadedReminderSettings: PaymentReminderSettings | null = null;
        if (remindersRes.status === 'fulfilled' && remindersRes.value && remindersRes.value.exists()) {
          const data = remindersRes.value.data();
          loadedReminderSettings = {
            enabled: Boolean(data.enabled),
            preset: data.preset || '15',
            intervalMinutes: Number(data.intervalMinutes) || 15,
            customMinutes: Number(data.customMinutes) || 15,
            emailEnabled: Boolean(data.emailEnabled),
            emailRecipient: data.emailRecipient || user?.email || '',
            soundEnabled: data.soundEnabled !== undefined ? Boolean(data.soundEnabled) : true,
            browserNotificationEnabled: Boolean(data.browserNotificationEnabled),
          };
        }
        if (!loadedReminderSettings) {
          const localRemStr = localStorage.getItem(`picklepoint_payment_reminder_settings_${currentUserUid}`);
          if (localRemStr) {
            try { loadedReminderSettings = JSON.parse(localRemStr); } catch (e) {}
          }
        }
        if (loadedReminderSettings) setPaymentReminderSettings(loadedReminderSettings);

        // 10. Process Short Links
        let loadedShortLinks: ShortLink[] = [];
        if (shortLinksRes.status === 'fulfilled' && shortLinksRes.value) {
          shortLinksRes.value.forEach((dSnap) => {
            loadedShortLinks.push({ id: dSnap.id, ...dSnap.data() } as ShortLink);
          });
        }
        if (loadedShortLinks.length === 0) {
          const slStr = localStorage.getItem('picklepoint_short_links');
          loadedShortLinks = slStr ? JSON.parse(slStr) : [];
        }
        setShortLinks(loadedShortLinks);

      } else {
        // Fallback when Firebase is not configured (offline / simulated demo mode)
        const compStr = localStorage.getItem('picklepoint_companies');
        setCompanies(compStr ? JSON.parse(compStr) : []);

        const courtsStr = localStorage.getItem('picklepoint_courts');
        const localCourts = (courtsStr ? JSON.parse(courtsStr) : []).filter((c: any) => c.id !== 'court-championship');
        setCourts(localCourts);

        const localBookingsStr = localStorage.getItem('picklepoint_bookings');
        const localBookings = localBookingsStr ? JSON.parse(localBookingsStr) : [];
        setBookings(localBookings);

        const localEventsStr = localStorage.getItem('picklepoint_openplay_events');
        setOpenPlayEvents(localEventsStr ? JSON.parse(localEventsStr) : []);

        const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations');
        setOpenPlayRegistrations(localRegsStr ? JSON.parse(localRegsStr) : []);

        const usersStr = localStorage.getItem('picklepoint_users');
        setUsers(usersStr ? JSON.parse(usersStr) : []);

        const vStr = localStorage.getItem('picklepoint_vouchers');
        setVouchers(vStr ? JSON.parse(vStr) : []);

        const slStr = localStorage.getItem('picklepoint_short_links');
        setShortLinks(slStr ? JSON.parse(slStr) : []);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    fetchRegions();
  }, []);

  // Sync refs for event listeners & onSnapshot filtering to prevent infinite re-subscription loops
  const courtsRef = useRef(courts);
  const isSuperAdminRef = useRef(isSuperAdmin);
  const currentUserUidRef = useRef(currentUserUid);
  const currentUserEmailRef = useRef(currentUserEmail);
  const myCompanyRef = useRef(myCompany);
  const userRef = useRef(user);

  useEffect(() => {
    courtsRef.current = courts;
    isSuperAdminRef.current = isSuperAdmin;
    currentUserUidRef.current = currentUserUid;
    currentUserEmailRef.current = currentUserEmail;
    myCompanyRef.current = myCompany;
    userRef.current = user;
  }, [courts, isSuperAdmin, currentUserUid, currentUserEmail, myCompany, user]);

  // Tab visibility tracker to pause background work when user leaves tab idle
  const lastFetchTimestampRef = useRef<number>(Date.now());

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        const now = Date.now();
        // 5-minute cooldown to prevent refetch storms when switching mobile apps or locking screen
        if (now - lastFetchTimestampRef.current > 5 * 60 * 1000) {
          lastFetchTimestampRef.current = now;
          fetchData(true); // silent background refresh, no loading spinner!
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Real-time Firestore onSnapshot & cross-tab storage listener for Bookings / Checkouts
  useEffect(() => {
    let unsubscribeBookings: (() => void) | null = null;
    let unsubscribeCompanies: (() => void) | null = null;
    let unsubscribeOpenPlayEvents: (() => void) | null = null;
    let unsubscribeOpenPlayRegistrations: (() => void) | null = null;

    if (isFirebaseConfigured && db) {
      try {
        unsubscribeBookings = onSnapshot(collection(db!, 'bookings'), (snapshot) => {
          if (document.hidden) return; // Skip heavy state updates when tab is hidden

          let localBookingsList: Booking[] = [];
          try {
            const localBookingsStr = localStorage.getItem('picklepoint_bookings');
            if (localBookingsStr) {
              const parsed = JSON.parse(localBookingsStr);
              if (Array.isArray(parsed)) localBookingsList = parsed as Booking[];
            }
          } catch (e) {}

          const cloudBookingDocs: { docId: string; data: Booking }[] = [];
          snapshot.forEach((docSnap) => {
            cloudBookingDocs.push({ docId: docSnap.id, data: docSnap.data() as Booking });
          });

          const loadedBookings: Booking[] = mergeAndDeduplicateBookings(cloudBookingDocs, localBookingsList);
          loadedBookings.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setBookings(loadedBookings);

          // Also keep openPlayRegistrations in sync with real-time Open Play booking updates
          setOpenPlayRegistrations((prevRegs) => {
            const regMap = new Map<string, OpenPlayRegistration>();
            prevRegs.forEach((r) => {
              if (r.id) regMap.set(r.id, r);
            });
            cloudBookingDocs.forEach(({ docId, data: b }: any) => {
              if ((b.type === 'open_play' || b.type === 'openplay' || b.openPlayEventId) && b.openPlayEventId) {
                if (b.status === 'cancelled') {
                  regMap.delete(docId);
                } else {
                  const existing = regMap.get(docId);
                  const resolvedPayStatus = b.paymentStatus || (b.status === 'approved' ? 'paid' : 'pending_verification');
                  const resolvedRegStatus = b.status || (b.paymentStatus === 'paid' ? 'approved' : 'pending');
                  regMap.set(docId, {
                    ...existing,
                    id: docId,
                    eventId: b.openPlayEventId,
                    eventTitle: b.openPlayTitle || b.courtName || existing?.eventTitle,
                    playerUid: b.userId || b.user?.uid || existing?.playerUid || '',
                    playerName: b.user?.name || b.userName || existing?.playerName || 'Player',
                    playerEmail: b.user?.email || b.userEmail || existing?.playerEmail || '',
                    playerPhone: b.userPhone || existing?.playerPhone,
                    playerCount: b.playerCount || existing?.playerCount || 1,
                    guestCount: b.guestCount ?? (b.guests?.length || existing?.guestCount || 0),
                    guests: (Array.isArray(b.guests) && b.guests.length > 0) ? b.guests : (existing?.guests || []),
                    guestNames: (Array.isArray(b.guestNames) && b.guestNames.length > 0) ? b.guestNames : (existing?.guestNames || []),
                    guestEmails: (Array.isArray(b.guestEmails) && b.guestEmails.length > 0) ? b.guestEmails : (existing?.guestEmails || []),
                    gcashReferenceNumber: b.gcashReferenceNumber || existing?.gcashReferenceNumber,
                    receiptImageUrl: b.receiptImageUrl || existing?.receiptImageUrl,
                    paymentStatus: resolvedPayStatus,
                    status: resolvedRegStatus,
                    createdAt: b.createdAt || existing?.createdAt || new Date().toISOString(),
                    isAddGuestOnly: b.isAddGuestOnly === true || existing?.isAddGuestOnly === true,
                    primaryPlayerName: b.primaryPlayerName || b.userName || b.user?.name || existing?.primaryPlayerName,
                    primaryPlayerEmail: b.primaryPlayerEmail || b.userEmail || b.user?.email || existing?.primaryPlayerEmail,
                    duprId: b.duprId || b.user?.duprId || existing?.duprId || '',
                    adminDuprId: b.adminDuprId || existing?.adminDuprId || '',
                    duprRating: b.duprRating || b.user?.duprRating || existing?.duprRating || '',
                    adminDuprRating: b.adminDuprRating || existing?.adminDuprRating || '',
                  } as OpenPlayRegistration);
                }
              }
            });
            const mergedList = Array.from(regMap.values());
            try {
              localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(mergedList));
              sessionStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(mergedList));
            } catch (e) {}
            return mergedList;
          });
        }, (err) => {
          console.warn('Real-time bookings subscription error:', err);
        });
      } catch (err) {
        console.warn('Failed to initialize real-time bookings listener:', err);
      }

      try {
        unsubscribeOpenPlayRegistrations = onSnapshot(collection(db!, 'openplay_registrations'), (snapshot) => {
          if (document.hidden) return;
          setOpenPlayRegistrations((prevRegs) => {
            const regMap = new Map<string, OpenPlayRegistration>();
            prevRegs.forEach((r) => {
              if (r.id) regMap.set(r.id, r);
            });
            snapshot.forEach((dSnap) => {
              const rData = dSnap.data();
              if (rData.status === 'cancelled') {
                regMap.delete(dSnap.id);
              } else {
                const existing = regMap.get(dSnap.id);
                if (existing) {
                  regMap.set(dSnap.id, {
                    ...existing,
                    ...rData,
                    id: dSnap.id,
                    eventId: rData.eventId || rData.openPlayEventId || existing.eventId,
                    guests: (Array.isArray(rData.guests) && rData.guests.length > 0) ? rData.guests : (existing.guests || []),
                    adminDuprId: rData.adminDuprId || existing.adminDuprId || '',
                    adminDuprRating: rData.adminDuprRating || existing.adminDuprRating || '',
                    duprId: rData.duprId || existing.duprId || '',
                    duprRating: rData.duprRating || existing.duprRating || '',
                  });
                } else {
                  regMap.set(dSnap.id, {
                    id: dSnap.id,
                    ...rData,
                    eventId: rData.eventId || rData.openPlayEventId,
                  } as OpenPlayRegistration);
                }
              }
            });
            const mergedList = Array.from(regMap.values());
            try {
              localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(mergedList));
              sessionStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(mergedList));
            } catch (e) {}
            return mergedList;
          });
        }, (err) => {
          console.warn('Real-time openplay_registrations listener error:', err);
        });
      } catch (err) {
        console.warn('Failed to initialize real-time openplay_registrations listener:', err);
      }

      try {
        unsubscribeCompanies = onSnapshot(collection(db!, 'companies'), (snapshot) => {
          if (document.hidden) return; // Skip background processing when tab is hidden
          const loadedCompanies: Company[] = [];
          snapshot.forEach((docSnap) => {
            const cData = { id: docSnap.id, ...docSnap.data() } as Company;
            if (isGenericStubComp(cData)) {
              deleteDoc(doc(db!, 'companies', docSnap.id)).catch(() => {});
            } else {
              loadedCompanies.push(cData);
            }
          });
          setCompanies(loadedCompanies);
        }, (err) => {
          console.warn('Failed to initialize real-time companies listener:', err);
        });
      } catch (err) {
        console.warn('Failed to initialize real-time companies listener:', err);
      }

      try {
        unsubscribeOpenPlayEvents = onSnapshot(collection(db!, 'openplay_events'), (snapshot) => {
          if (document.hidden) return;
          const cloudEvents: OpenPlayEvent[] = [];
          snapshot.forEach((docSnap) => {
            cloudEvents.push(normalizeOpenPlayEvent(docSnap.id, docSnap.data()));
          });
          if (cloudEvents.length > 0) {
            setOpenPlayEvents(cloudEvents);
            try {
              localStorage.setItem('picklepoint_openplay_events', JSON.stringify(cloudEvents));
              sessionStorage.setItem('picklepoint_openplay_events', JSON.stringify(cloudEvents));
            } catch (e) {}
          }
        }, (err) => {
          console.warn('Real-time openplay_events listener error:', err);
        });
      } catch (err) {
        console.warn('Failed to initialize real-time openplay_events listener:', err);
      }
    }

    // Cross-tab & Custom event listeners
    const handleStorageChange = (e: StorageEvent) => {
      if (document.hidden) return;
      if (
        e.key === 'picklepoint_bookings' ||
        e.key === 'picklepoint_openplay_registrations' ||
        e.key === 'picklepoint_openplay_events' ||
        e.key === 'picklepoint_tournaments' ||
        e.key === 'picklepoint_tournament_registrations' ||
        e.key === 'picklepoint_companies' ||
        e.key === 'picklepoint_venue_leads'
      ) {
        fetchData();
      }
    };

    const handleCompanyUpdate = () => {
      if (document.hidden) return;
      fetchData();
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('picklepoint_company_updated', handleCompanyUpdate);

    return () => {
      if (unsubscribeBookings) unsubscribeBookings();
      if (unsubscribeCompanies) unsubscribeCompanies();
      if (unsubscribeOpenPlayEvents) unsubscribeOpenPlayEvents();
      if (unsubscribeOpenPlayRegistrations) unsubscribeOpenPlayRegistrations();
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('picklepoint_company_updated', handleCompanyUpdate);
    };
  }, []);



  const handleSaveCheckoutSettings = async () => {
    const trimmedName = gcashNameSetting.trim();
    const trimmedNumber = gcashNumberSetting.trim();
    const trimmedPaymentName = paymentNameSetting.trim() || 'GCash Account';

    if (!trimmedName) {
      setSettingsValidationError('Please enter the GCash Account Name.');
      return;
    }
    if (!trimmedNumber) {
      setSettingsValidationError('Please enter the GCash Mobile Number.');
      return;
    }

    setSettingsValidationError(null);
    setSettingsSaveLoading(true);

    const resolvedTargetUid =
      isSuperAdmin && targetScopedCompany?.id
        ? targetScopedCompany.id
        : user?.role === 'client_admin' || isSuperAdmin
          ? currentUserUid !== 'unknown'
            ? currentUserUid
            : myCompany?.id || currentUserUid
          : myCompany?.id ||
            (user as any)?.companyId ||
            users.find(
              (u) =>
                u.email?.toLowerCase() ===
                ((user as any)?.invitedBy || myCompany?.clientAdminEmail || '').toLowerCase()
            )?.uid ||
            courts[0]?.ownerId ||
            currentUserUid;

    let updatedAccounts = [...personalAccounts];
    if (settingsModalType === 'my') {
      if (editingAccountId) {
        updatedAccounts = updatedAccounts.map((a) =>
          a.id === editingAccountId
            ? {
                ...a,
                paymentName: trimmedPaymentName,
                gcashName: trimmedName,
                gcashNumber: trimmedNumber,
                gcashQrCode: gcashQrCodeSetting,
              }
            : a
        );
      } else {
        const newAcc: GcashAccount = {
          id: 'acc-' + Date.now(),
          paymentName: trimmedPaymentName,
          gcashName: trimmedName,
          gcashNumber: trimmedNumber,
          gcashQrCode: gcashQrCodeSetting,
        };
        updatedAccounts.push(newAcc);
      }
    }

    const syncLocalPersonalAccounts = (accountsList: GcashAccount[]) => {
      const keysToSync = new Set<string>([resolvedTargetUid]);
      if (myCompany?.id) keysToSync.add(myCompany.id);
      if (currentUserUid && currentUserUid !== 'unknown') keysToSync.add(currentUserUid);
      keysToSync.forEach((uidKey) => {
        try {
          localStorage.setItem(
            `picklepoint_checkout_settings_accounts_${uidKey}`,
            JSON.stringify(accountsList)
          );
        } catch (e) {}
      });
    };

    try {
      if (settingsModalType === 'my') {
        if (isFirebaseConfigured && db && resolvedTargetUid && resolvedTargetUid !== 'unknown') {
          const writePromise = Promise.all([
            setDoc(doc(db, 'settings', 'checkout', 'users', resolvedTargetUid), {
              accounts: updatedAccounts,
            }),
            ...(myCompany?.id && myCompany.id !== resolvedTargetUid
              ? [
                  setDoc(doc(db, 'settings', 'checkout', 'users', myCompany.id), {
                    accounts: updatedAccounts,
                  }).catch(() => {}),
                ]
              : []),
          ]);
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Firestore save timed out')), 10000)
          );
          await Promise.race([writePromise, timeoutPromise]);
        }

        syncLocalPersonalAccounts(updatedAccounts);
        setPersonalAccounts(updatedAccounts);
      } else {
        // Global configuration
        const payload = {
          gcashQrCode: gcashQrCodeSetting,
          gcashName: trimmedName,
          gcashNumber: trimmedNumber,
          serviceFee: Number(globalServiceFeeSetting) || 30,
        };
        if (isFirebaseConfigured && db) {
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Firestore save timed out')), 10000)
          );
          await Promise.race([
            setDoc(doc(db, 'settings', 'checkout'), payload, { merge: true }),
            timeoutPromise,
          ]);
        }
        const existing = JSON.parse(localStorage.getItem('picklepoint_checkout_settings') || '{}');
        localStorage.setItem('picklepoint_checkout_settings', JSON.stringify({ ...existing, ...payload }));

        setGlobalGcashQrSetting(gcashQrCodeSetting);
        setGlobalGcashNameSetting(trimmedName);
        setGlobalGcashNumberSetting(trimmedNumber);
      }

      setGcashModalOpen(false);
      setShowSettingsSuccessModal(true);
    } catch (err) {
      console.error('Failed to save checkout settings to cloud:', err);
      if (settingsModalType === 'my') {
        syncLocalPersonalAccounts(updatedAccounts);
        setPersonalAccounts(updatedAccounts);
      } else {
        const existing = JSON.parse(localStorage.getItem('picklepoint_checkout_settings') || '{}');
        localStorage.setItem(
          'picklepoint_checkout_settings',
          JSON.stringify({
            ...existing,
            gcashQrCode: gcashQrCodeSetting,
            gcashName: trimmedName,
            gcashNumber: trimmedNumber,
          })
        );
        setGlobalGcashQrSetting(gcashQrCodeSetting);
        setGlobalGcashNameSetting(trimmedName);
        setGlobalGcashNumberSetting(trimmedNumber);
      }
      setGcashModalOpen(false);
      setShowSettingsSuccessModal(true);
    } finally {
      setSettingsSaveLoading(false);
    }
  };

  const handleSaveServiceFee = async (fee?: number, enabled?: boolean) => {
    setServiceFeeSaving(true);
    try {
      const feeNum = fee !== undefined ? Number(fee) : (Number(globalServiceFeeSetting) || 0);
      const isEnabled = enabled !== undefined ? Boolean(enabled) : globalServiceFeeEnabled;
      const payload = { serviceFee: feeNum, serviceFeeEnabled: isEnabled };

      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'settings', 'checkout'), payload, { merge: true });
      }
      const globalStr = localStorage.getItem('picklepoint_checkout_settings');
      const existing = globalStr ? JSON.parse(globalStr) : {};
      const updated = { ...existing, ...payload };
      localStorage.setItem('picklepoint_checkout_settings', JSON.stringify(updated));

      setGlobalServiceFeeSetting(feeNum);
      setGlobalServiceFeeEnabled(isEnabled);
      showModalAlert(
        'Service Fee Updated!',
        `Online Booking Service Fee updated! ${isEnabled ? `ACTIVE (₱${feeNum} per booking)` : 'INACTIVE (₱0 charged to players)'}`,
        'success'
      );
    } catch (err) {
      console.error('Failed to save service fee:', err);
      showModalAlert('Save Failed', 'Failed to save service fee: ' + (err as Error).message, 'error');
    } finally {
      setServiceFeeSaving(false);
    }
  };

  // --- Payment Approval Reminder Helpers & Handlers ---
  const playReminderChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      
      const now = ctx.currentTime;
      // Tone 1
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now); // D5
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.15); // A5
      gain1.gain.setValueAtTime(0.18, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      // Tone 2 (Higher Ding)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1174.66, now + 0.18); // D6
      gain2.gain.setValueAtTime(0.22, now + 0.18);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.18);
      osc2.stop(now + 0.6);
    } catch (e) {
      console.warn('Audio chime playback failed or blocked:', e);
    }
  };

  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      alert('Desktop notifications are not supported in this browser.');
      return false;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setPaymentReminderSettings(prev => ({ ...prev, browserNotificationEnabled: true }));
        return true;
      } else {
        setPaymentReminderSettings(prev => ({ ...prev, browserNotificationEnabled: false }));
        alert('Notification permission was ' + perm + '. Please allow notifications in browser settings to receive desktop alerts.');
        return false;
      }
    } catch (err) {
      console.error('Error requesting notification permission:', err);
      return false;
    }
  };

  const sendBrowserNotification = (title: string, body: string) => {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      try {
        const notif = new Notification(title, {
          body,
          icon: '/favicon.ico',
        });
        notif.onclick = () => {
          window.focus();
          setActiveTab('checkouts');
          notif.close();
        };
      } catch (e) {
        console.warn('Failed to display browser notification:', e);
      }
    }
  };

  const handleSavePaymentReminderSettings = async () => {
    setReminderSaveLoading(true);
    setReminderSaveSuccess(false);
    try {
      const finalMinutes = paymentReminderSettings.preset === 'custom'
        ? Math.max(1, Number(paymentReminderSettings.customMinutes) || 1)
        : Number(paymentReminderSettings.preset);

      if (paymentReminderSettings.preset === 'custom' && (!paymentReminderSettings.customMinutes || paymentReminderSettings.customMinutes < 1)) {
        alert('Please enter a valid custom minute interval (at least 1 minute).');
        setReminderSaveLoading(false);
        return;
      }

      if (paymentReminderSettings.emailEnabled && !paymentReminderSettings.emailRecipient?.trim()) {
        alert('Please enter a valid recipient email address.');
        setReminderSaveLoading(false);
        return;
      }

      const payload: PaymentReminderSettings = {
        ...paymentReminderSettings,
        intervalMinutes: finalMinutes,
      };

      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'settings', 'reminders', 'users', currentUserUid), payload, { merge: true });
      }

      localStorage.setItem(`picklepoint_payment_reminder_settings_${currentUserUid}`, JSON.stringify(payload));
      setPaymentReminderSettings(payload);
      setReminderSaveSuccess(true);
      setTimeout(() => setReminderSaveSuccess(false), 4000);
    } catch (err) {
      console.error('Failed to save reminder settings:', err);
      alert('Failed to save reminder settings: ' + (err as Error).message);
    } finally {
      setReminderSaveLoading(false);
    }
  };

  const handleTestReminderAlert = () => {
    if (paymentReminderSettings.soundEnabled) {
      playReminderChime();
    }
    if (paymentReminderSettings.browserNotificationEnabled) {
      sendBrowserNotification(
        '⚠️ Test Payment Approval Reminder',
        `You have ${Math.max(1, pendingVerificationCount)} customer payment(s) awaiting verification in your PicklePoint dashboard.`
      );
    }
    setPendingReminderToast({
      open: true,
      count: Math.max(1, pendingVerificationCount),
      timestamp: Date.now(),
    });
  };

  const handleTestReminderEmail = async () => {
    const targetEmail = paymentReminderSettings.emailRecipient?.trim() || user?.email || currentUserEmail;
    if (!targetEmail) {
      alert('Please enter a recipient email address.');
      return;
    }
    setTestEmailLoading(true);
    setTestEmailMessage(null);
    try {
      const pendingItemsList = effectiveAdminBookings
        .filter(b => b.paymentStatus === 'pending_verification' || b.status === 'pending')
        .map(b => ({
          customerName: b.user?.name || b.userName || 'Customer Player',
          courtName: b.courtName || 'Court Facility',
          date: b.date || 'Today',
          slots: b.slots || ['08:00 AM - 09:00 AM'],
          totalCost: b.totalCost || 500,
          paymentMethod: b.paymentMethod || 'GCash',
          gcashReferenceNumber: b.gcashReferenceNumber || 'GC-SAMPLE-REF',
          bookingReference: b.bookingReference || b.id?.slice(0, 8),
        }));

      await sendPendingPaymentsReminderEmail({
        toEmail: targetEmail,
        toName: user?.name || 'Administrator',
        pendingCount: Math.max(1, pendingVerificationCount),
        companyName: myCompany?.name,
        pendingList: pendingItemsList.length > 0 ? pendingItemsList : [
          {
            customerName: 'Juan Dela Cruz (Sample)',
            courtName: courts[0]?.name || 'Court 1',
            date: new Date().toISOString().split('T')[0],
            slots: ['06:00 PM - 07:00 PM'],
            totalCost: 500,
            paymentMethod: 'GCash',
            gcashReferenceNumber: '109823746192',
            bookingReference: 'PKL-SAMPLE',
          }
        ],
        customMessage: 'This is a test payment approval reminder dispatched from your PicklePoint Admin Settings.',
      });

      setTestEmailMessage(`Test reminder email sent to ${targetEmail}!`);
      setTimeout(() => setTestEmailMessage(null), 5000);
    } catch (e) {
      console.error('Failed to send test reminder email:', e);
      alert('Error sending test email: ' + (e as Error).message);
    } finally {
      setTestEmailLoading(false);
    }
  };

  // Periodic Payment Approval Reminder Worker Effect
  useEffect(() => {
    if (!paymentReminderSettings.enabled) return;
    const intervalMins = paymentReminderSettings.intervalMinutes || 15;
    const intervalMs = Math.max(1, intervalMins) * 60 * 1000;

    const intervalId = setInterval(() => {
      if (document.hidden) return;
      const scopedPendingList = effectiveAdminBookings.filter(
        b => b.paymentStatus === 'pending_verification' || (b.status === 'pending' && b.paymentMethod)
      );
      const currentPendingCount = scopedPendingList.length;

      if (currentPendingCount > 0) {
        // 1. In-App Floating Toast
        setPendingReminderToast({
          open: true,
          count: currentPendingCount,
          timestamp: Date.now(),
        });

        // 2. Sound Chime
        if (paymentReminderSettings.soundEnabled) {
          playReminderChime();
        }

        // 3. Browser Desktop Notification
        if (paymentReminderSettings.browserNotificationEnabled) {
          sendBrowserNotification(
            `⚠️ Action Required: ${currentPendingCount} Payment(s) Need Approval`,
            `There are ${currentPendingCount} customer payment(s) awaiting verification in PicklePoint.`
          );
        }

        // 4. Email Reminder (Dispatched to all opted-in Client Admins & Facility Managers)
        if (paymentReminderSettings.emailEnabled) {
          const fallbackRecipient = paymentReminderSettings.emailRecipient?.trim() || myCompany?.clientAdminEmail || user?.email || currentUserEmail;
          const pendingItemsList = scopedPendingList
            .map(b => ({
              customerName: b.user?.name || b.userName || 'Player',
              courtName: b.courtName || 'Court',
              date: b.date,
              slots: b.slots || [],
              totalCost: b.totalCost || 0,
              paymentMethod: b.paymentMethod,
              gcashReferenceNumber: b.gcashReferenceNumber,
              bookingReference: b.bookingReference,
            }));

          resolveVenueNotificationRecipients({
            companyId: myCompany?.id || (user as any)?.companyId,
            companyName: myCompany?.name || (user as any)?.companyName,
            fallbackAdminEmail: fallbackRecipient,
            notificationKey: 'notifyPendingPaymentReminders',
          })
            .then((recipients) => {
              recipients.forEach((recipient) => {
                sendPendingPaymentsReminderEmail({
                  toEmail: recipient.email,
                  toName: recipient.name,
                  pendingCount: currentPendingCount,
                  companyName: myCompany?.name,
                  pendingList: pendingItemsList,
                }).catch(err => console.warn('Periodic reminder email error:', err));
              });
            })
            .catch(err => console.warn('Failed to resolve pending reminder recipients:', err));
        }
      }
    }, intervalMs);

    return () => clearInterval(intervalId);
  }, [paymentReminderSettings, bookings, openPlayRegistrations, user, currentUserEmail, myCompany]);

  const handleDeleteCheckoutSettings = async (type: 'my' | 'global', accountId?: string) => {
    const isGlobal = type === 'global';
    if (!confirm(`Are you sure you want to delete this ${isGlobal ? 'Global Fallback' : 'Personal'} GCash account?`)) return;
    try {
      if (isGlobal) {
        if (isFirebaseConfigured && db) {
          await deleteDoc(doc(db, 'settings', 'checkout'));
        } else {
          localStorage.removeItem('picklepoint_checkout_settings');
        }
        setGlobalGcashQrSetting('');
        setGlobalGcashNameSetting('');
        setGlobalGcashNumberSetting('');
      } else {
        const updatedAccounts = personalAccounts.filter(a => a.id !== accountId);
        const targetGcashSaveUid = (user?.role === 'client_admin' || isSuperAdmin)
          ? currentUserUid
          : (myCompany?.id || (user as any)?.companyId || users.find(u => u.email?.toLowerCase() === ((user as any)?.invitedBy || myCompany?.clientAdminEmail || '').toLowerCase())?.uid || courts[0]?.ownerId || currentUserUid);

        if (isFirebaseConfigured && db) {
          await setDoc(doc(db, 'settings', 'checkout', 'users', targetGcashSaveUid), { accounts: updatedAccounts });
        } else {
          localStorage.setItem(`picklepoint_checkout_settings_accounts_${targetGcashSaveUid}`, JSON.stringify(updatedAccounts));
        }
        setPersonalAccounts(updatedAccounts);
      }
      alert('GCash payment account deleted successfully!');
    } catch (err) {
      console.error('Failed to delete GCash settings:', err);
      alert('Failed to delete settings: ' + (err as Error).message);
    }
  };

  const handleOpenSettingsModal = (type: 'my' | 'global', accountOrId?: string | GcashAccount) => {
    setSettingsModalType(type);
    setSettingsValidationError(null);
    if (type === 'my') {
      const acc =
        typeof accountOrId === 'string'
          ? personalAccounts.find((a) => a.id === accountOrId)
          : accountOrId;
      if (acc && acc.id) {
        setPaymentNameSetting(acc.paymentName || '');
        setGcashNameSetting(acc.gcashName || '');
        setGcashNumberSetting(acc.gcashNumber || '');
        setGcashQrCodeSetting(acc.gcashQrCode || '');
        setEditingAccountId(acc.id);
      } else {
        setPaymentNameSetting('');
        setGcashNameSetting('');
        setGcashNumberSetting('');
        setGcashQrCodeSetting('');
        setEditingAccountId(null);
      }
    } else {
      // Global
      setPaymentNameSetting('Global Fallback GCash');
      setGcashNameSetting(globalGcashNameSetting);
      setGcashNumberSetting(globalGcashNumberSetting);
      setGcashQrCodeSetting(globalGcashQrSetting);
      setEditingAccountId(null);
    }
    setGcashModalOpen(true);
  };

  const handleGcashQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files[0]) return;

    const file = files[0];
    e.target.value = '';
    setSettingsValidationError(null);
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      if (!base64String) return;
      const img = new Image();
      img.src = base64String;
      img.onload = () => {
        if (!img.width || !img.height) {
          setGcashQrCodeSetting(base64String);
          return;
        }
        const canvas = document.createElement('canvas');
        const max_width = 400;
        const scale = Math.min(1, max_width / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.75);
          setGcashQrCodeSetting(compressedBase64);
        } else {
          setGcashQrCodeSetting(base64String);
        }
      };
      img.onerror = () => {
        if (base64String.length < 900000) {
          setGcashQrCodeSetting(base64String);
        } else {
          setSettingsValidationError('Unsupported or oversized QR image. Please upload a PNG or JPG screenshot.');
        }
      };
    };
    reader.readAsDataURL(file);
  };

  // Back to Main Site
  // @ts-expect-error Unused helper function for navigation
  const _handleBackToSite = () => {
    window.history.pushState({}, '', '/');
    setView('landing');
  };

  // Actions
  const handleUpdateStatus = async (bookingId: string, newStatus: 'approved' | 'cancelled') => {
    const targetBooking =
      effectiveAdminBookings.find(
        (b) =>
          b.id === bookingId ||
          b.bookingId === bookingId ||
          b.bookingReference === bookingId ||
          (b as any).firestoreDocId === bookingId
      ) ||
      bookings.find(
        (b) =>
          b.id === bookingId ||
          b.bookingId === bookingId ||
          b.bookingReference === bookingId ||
          (b as any).firestoreDocId === bookingId
      );
    if (targetBooking && isPastBookingDate(targetBooking.date)) {
      alert('Past reservations cannot be modified or cancelled.');
      return;
    }

    setActionLoading(bookingId);
    try {
      const paymentUpdate = newStatus === 'approved' ? 'paid' : 'failed';
      await syncBookingUpdateToCloudAndStorage(targetBooking || bookingId, {
        status: newStatus,
        paymentStatus: paymentUpdate,
      });

      // Automated email notification dispatch
      const recipientEmail = targetBooking?.userEmail || targetBooking?.user?.email || '';
      const recipientName = targetBooking?.userName || targetBooking?.user?.name || 'Valued Player';

      if (targetBooking && recipientEmail) {
        const tournamentId = (targetBooking as any).tournamentId;
        sendBookingStatusUpdateEmail(
          {
            bookingId: targetBooking.id || targetBooking.bookingId || bookingId,
            courtName: targetBooking.courtName || 'Court',
            date: targetBooking.date || '',
            slots: targetBooking.slots || [],
            totalCost: targetBooking.totalCost || 0,
            userEmail: recipientEmail,
            userName: recipientName,
            paymentMethod: targetBooking.paymentMethod || 'GCash',
            bookingReference: targetBooking.bookingReference || targetBooking.id || bookingId,
            ...(tournamentId ? { tournamentId } : {}),
          },
          newStatus
        ).catch((err) => console.warn('Automated status email failed:', err));

        if (targetBooking.type === 'tournament' && Array.isArray(targetBooking.guests)) {
          targetBooking.guests.forEach((guest) => {
            if (!guest?.email || guest.email.toLowerCase() === recipientEmail.toLowerCase()) return;
            sendBookingStatusUpdateEmail(
              {
                bookingId: targetBooking.id || targetBooking.bookingId || bookingId,
                courtName: targetBooking.courtName || 'Court',
                date: targetBooking.date || '',
                slots: targetBooking.slots || [],
                totalCost: targetBooking.totalCost || 0,
                userEmail: guest.email,
                userName: guest.name || 'Tournament Partner',
                paymentMethod: targetBooking.paymentMethod || 'GCash',
                bookingReference: targetBooking.bookingReference || targetBooking.id || bookingId,
                ...(tournamentId ? { tournamentId } : {}),
              },
              newStatus
            ).catch((err) => console.warn('Partner status email failed:', err));
          });
        }
      }

      if (targetBooking) {
        const targetCourt = courts.find((c) => c.id === targetBooking.courtId || c.name === targetBooking.courtName);
        resolveVenueNotificationRecipients({
          companyId: targetBooking.companyId || targetCourt?.companyId || myCompany?.id,
          companyName: (targetBooking as any).ownerCompanyName || targetCourt?.ownerCompanyName || myCompany?.name,
          courtId: targetBooking.courtId,
          fallbackAdminEmail: (targetBooking as any).ownerEmail || targetCourt?.ownerEmail || myCompany?.clientAdminEmail,
          notificationKey: 'notifyBookingStatusUpdates',
        })
          .then((recipients) => {
            recipients.forEach((recipient) => {
              sendBookingActionAdminAuditEmail({
                adminEmail: recipient.email,
                adminName: recipient.name,
                recipientRole: recipient.roleLabel,
                actionType: newStatus === 'approved' ? 'approved' : 'cancelled',
                performedBy: user?.name ? `${user.name} (${user.email})` : currentUserEmail || 'Staff',
                bookingReference: targetBooking.bookingReference || targetBooking.id || bookingId,
                courtName: targetBooking.courtName || 'Court',
                date: targetBooking.date || '',
                slots: targetBooking.slots || [],
                totalCost: targetBooking.totalCost || 0,
                customerName: recipientName,
                customerEmail: recipientEmail,
                ownerCompanyName: (targetBooking as any).ownerCompanyName || targetCourt?.ownerCompanyName || myCompany?.name,
              }).catch((err) => console.warn('Staff audit email failed:', err));
            });
          })
          .catch((err) => console.warn('Failed to resolve staff audit recipients:', err));
      }
    } catch (err) {
      console.error('Failed to update booking status:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files[0]) return;

    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setApproveError('Please select a valid image file (PNG, JPG, JPEG, WEBP).');
      return;
    }

    setApproveError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      setApproveReceiptBase64(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmApproveCheckout = async () => {
    if (!approveCheckoutModalBooking) return;
    setApproveSubmitting(true);
    setApproveError(null);

    const targetBooking = approveCheckoutModalBooking;

    try {
      const updatedFields: Partial<Booking> = {
        status: 'approved',
        paymentStatus: 'paid',
      };

      if (approveGcashRef.trim()) {
        updatedFields.gcashReferenceNumber = approveGcashRef.trim();
      }
      if (approveReceiptBase64.trim()) {
        updatedFields.receiptImageUrl = approveReceiptBase64.trim();
        (updatedFields as any).receiptUrl = approveReceiptBase64.trim();
        (updatedFields as any).paymentReceiptUrl = approveReceiptBase64.trim();
      }
      if (approvePaymentNotes.trim()) {
        (updatedFields as any).adminApprovalNotes = approvePaymentNotes.trim();
      }

      await syncBookingUpdateToCloudAndStorage(targetBooking, updatedFields);

      const approvedBookingRef = targetBooking.bookingReference || targetBooking.id;
      const targetCourt = courts.find((c) => c.id === targetBooking.courtId || c.name === targetBooking.courtName);
      const resolvedOwnerCompanyName =
        targetCourt?.ownerCompanyName || (targetBooking as any).ownerCompanyName || myCompany?.name || targetBooking.courtName;
      const resolvedOwnerCompanyAddress =
        targetCourt?.companyAddress || targetCourt?.location || (targetBooking as any).ownerCompanyAddress || myCompany?.address || 'Venue Location On File';
      const resolvedOwnerEmail =
        targetCourt?.ownerEmail || (targetBooking as any).ownerEmail || myCompany?.clientAdminEmail;
      const resolvedOwnerPhone =
        targetCourt?.ownerPhone || (targetBooking as any).ownerPhone;

      const customerEmail = targetBooking.userEmail || targetBooking.user?.email || '';
      const customerName = targetBooking.userName || targetBooking.user?.name || 'Valued Player';

      if (customerEmail) {
        sendPaymentApprovalReceiptEmail({
          bookingId: targetBooking.id,
          bookingReference: approvedBookingRef,
          gcashReferenceNumber: approveGcashRef.trim() || targetBooking.gcashReferenceNumber,
          courtName: targetBooking.courtName || 'Court',
          courtType: (targetBooking as any).courtType || targetCourt?.type,
          date: targetBooking.date || '',
          slots: targetBooking.slots || [],
          rentals: (targetBooking as any).rentals,
          totalCost: targetBooking.totalCost || 0,
          paymentMethod: targetBooking.paymentMethod || 'GCash',
          userEmail: customerEmail,
          userName: customerName,
          ownerCompanyName: resolvedOwnerCompanyName,
          ownerCompanyAddress: resolvedOwnerCompanyAddress,
          ownerEmail: resolvedOwnerEmail,
          ownerPhone: resolvedOwnerPhone,
        }).catch((err) => console.warn('Failed to send customer payment approval receipt email:', err));
      }

      resolveVenueNotificationRecipients({
        companyId: targetBooking.companyId || targetCourt?.companyId || myCompany?.id,
        companyName: resolvedOwnerCompanyName,
        courtId: targetBooking.courtId,
        fallbackAdminEmail: resolvedOwnerEmail,
        notificationKey: 'notifyBookingStatusUpdates',
      })
        .then((recipients) => {
          recipients.forEach((recipient) => {
            sendBookingActionAdminAuditEmail({
              adminEmail: recipient.email,
              adminName: recipient.name,
              recipientRole: recipient.roleLabel,
              actionType: 'approved',
              performedBy: user?.name ? `${user.name} (${user.email})` : currentUserEmail || 'Staff',
              bookingReference: approvedBookingRef,
              courtName: targetBooking.courtName || 'Court',
              date: targetBooking.date || '',
              slots: targetBooking.slots || [],
              totalCost: targetBooking.totalCost || 0,
              customerName,
              customerEmail,
              remarks: approvePaymentNotes.trim() || undefined,
              ownerCompanyName: resolvedOwnerCompanyName,
            }).catch((err) => console.warn('Staff approval audit email failed:', err));
          });
        })
        .catch((err) => console.warn('Failed to resolve staff approval audit recipients:', err));

      setApproveCheckoutModalBooking(null);
      showModalAlert(
        'Payment Approved!',
        `Reservation #${approvedBookingRef} has been successfully approved and marked as Paid!`,
        'success'
      );
    } catch (err: any) {
      console.error('Failed to approve checkout payment:', err);
      setApproveError(err?.message || 'Failed to approve payment. Please try again.');
    } finally {
      setApproveSubmitting(false);
    }
  };

  const handleRefundReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files[0]) return;

    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setRefundError('Please select a valid image file (PNG, JPG, JPEG, WEBP).');
      return;
    }

    setRefundError(null);
    setRefundReceiptFile(file);
    setRefundReceiptName(file.name);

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
        setRefundReceiptBase64(compressedBase64);
      };
    };
    reader.readAsDataURL(file);
  };

  const handleProcessRefund = async () => {
    if (!refundModalBooking) return;

    let refundAmt = 0;

    if (cancellationResolutionMode === 'refund') {
      if (!refundReceiptBase64) {
        setRefundError('Please upload a refund receipt image as proof of transfer.');
        return;
      }
      refundAmt = parseFloat(refundAmountInput);
      if (isNaN(refundAmt) || refundAmt <= 0) {
        setRefundError('Please enter a valid refund amount.');
        return;
      }
    } else if (cancellationResolutionMode === 'voucher') {
      refundAmt = parseFloat(refundAmountInput);
      if (isNaN(refundAmt) || refundAmt <= 0) {
        setRefundError('Please enter a valid voucher credit amount.');
        return;
      }
    }

    setRefundSubmitting(true);
    setRefundError(null);

    const refundedAtIso = new Date().toISOString();
    const refundedByInfo = currentUserEmail || currentUserUid || 'Client Admin';
    const targetCourt = courts.find(c => c.id === refundModalBooking.courtId || c.name === refundModalBooking.courtName);
    const ownerCompanyName = targetCourt?.ownerCompanyName || (refundModalBooking as any).ownerCompanyName || refundModalBooking.courtName;
    const ownerCompanyAddress = targetCourt?.companyAddress || targetCourt?.location || (refundModalBooking as any).ownerCompanyAddress || 'Venue Location On File';
    const ownerEmail = targetCourt?.ownerEmail || (refundModalBooking as any).ownerEmail;
    const ownerPhone = targetCourt?.ownerPhone || (refundModalBooking as any).ownerPhone;

    try {
      if (cancellationResolutionMode === 'refund') {
        // Mode 1: Monetary Refund with Receipt Proof
        await syncBookingUpdateToCloudAndStorage(refundModalBooking, {
          status: 'cancelled',
          paymentStatus: 'refunded',
          refundReceiptUrl: refundReceiptBase64,
          refundAmount: refundAmt,
          refundReason: refundReasonInput || 'Monetary refund issued',
          refundedAt: refundedAtIso,
          refundedBy: refundedByInfo,
          refundRequestStatus: 'approved',
        });

        sendRefundConfirmationEmail({
          bookingId: refundModalBooking.id,
          bookingReference: refundModalBooking.bookingReference || refundModalBooking.id,
          courtName: refundModalBooking.courtName || 'Court',
          date: refundModalBooking.date || '',
          slots: refundModalBooking.slots || [],
          totalCost: refundModalBooking.totalCost || 0,
          refundAmount: refundAmt,
          refundReason: refundReasonInput,
          userEmail: refundModalBooking.user?.email || '',
          userName: refundModalBooking.user?.name || 'Valued Player',
          ownerCompanyName,
          ownerCompanyAddress,
          ownerEmail,
          ownerPhone,
        }).catch((err) => console.warn('Automated refund email dispatch failed:', err));

      } else if (cancellationResolutionMode === 'voucher') {
        // Mode 2: Issue Credit Voucher for Rebooking
        const voucherCode = `CREDIT-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(100 + Math.random() * 900)}`;
        const expiryDate = new Date();
        const validityDays = Number(refundVoucherExpiryDays) || 30;
        expiryDate.setDate(expiryDate.getDate() + validityDays);

        const targetCourt = courts.find(c => c.id === refundModalBooking.courtId);
        const resolvedCompanyId = refundModalBooking.companyId || targetCourt?.companyId || '';
        const resolvedCompanyName = ownerCompanyName || targetCourt?.ownerCompanyName || refundModalBooking.courtName || effectiveOrgName || 'Facility';

        const voucherPayload: Voucher = {
          id: 'v-' + Date.now(),
          code: voucherCode,
          type: 'cancellation_credit',
          discountType: 'fixed_amount',
          discountValue: refundAmt,
          maxUses: 1,
          usedCount: 0,
          status: 'active',
          companyId: resolvedCompanyId || undefined,
          companyName: resolvedCompanyName,
          courtId: refundModalBooking.courtId,
          ownerId: targetCourt?.ownerId || refundModalBooking.courtOwnerId || currentUserUid,
          sourceBookingId: refundModalBooking.id,
          expiryDate: expiryDate.toISOString().split('T')[0],
          createdAt: refundedAtIso,
          issuedToEmail: refundModalBooking.user?.email || refundModalBooking.userEmail,
          issuedToName: refundModalBooking.user?.name || refundModalBooking.userName,
          redemptions: [],
        };

        if (isFirebaseConfigured && db) {
          try {
            await setDoc(doc(db, 'vouchers', voucherPayload.id), JSON.parse(JSON.stringify(voucherPayload)));
          } catch (cloudErr) {
            console.warn('Firestore write failed for voucher issuance (check security rules), storing locally:', cloudErr);
          }
        }

        await syncBookingUpdateToCloudAndStorage(refundModalBooking, {
          status: 'cancelled',
          paymentStatus: 'rebooking_credit',
          refundAmount: refundAmt,
          refundReason: `Credit Voucher Issued: ${voucherCode}`,
          refundedAt: refundedAtIso,
          refundedBy: refundedByInfo,
          refundRequestStatus: 'approved',
          issuedVoucherCode: voucherCode,
        });

        // Always dual-write to localStorage for instant local availability
        const vStr = localStorage.getItem('picklepoint_vouchers');
        const localV = vStr ? JSON.parse(vStr) : [];
        localV.unshift(voucherPayload);
        localStorage.setItem('picklepoint_vouchers', JSON.stringify(localV));

        setVouchers((prev) => [voucherPayload, ...prev]);

        sendVoucherIssuedEmail({
          userEmail: refundModalBooking.user?.email || refundModalBooking.userEmail || '',
          userName: refundModalBooking.user?.name || refundModalBooking.userName || 'Valued Player',
          voucherCode,
          discountText: `₱${refundAmt.toLocaleString()} Credit`,
          reasonText: `Rebooking credit for cancelled reservation #${refundModalBooking.bookingReference || refundModalBooking.id}.`,
          expiryDate: voucherPayload.expiryDate,
          companyName: voucherPayload.companyName,
        }).catch((err) => console.warn('Automated voucher email failed:', err));

      } else {
        // Mode 3: Cancel Without Refund (Non-refundable per policy)
        const finalReason = refundReasonInput.trim() || nonRefundableReason || 'Non-refundable cancellation per facility terms';

        await syncBookingUpdateToCloudAndStorage(refundModalBooking, {
          status: 'cancelled',
          paymentStatus: 'cancelled_no_refund',
          refundAmount: 0,
          refundReason: finalReason,
          refundedAt: refundedAtIso,
          refundedBy: refundedByInfo,
          refundRequestStatus: 'rejected',
        });

        sendNonRefundableCancellationEmail({
          bookingId: refundModalBooking.id,
          bookingReference: refundModalBooking.bookingReference || refundModalBooking.id,
          courtName: refundModalBooking.courtName || 'Court',
          date: refundModalBooking.date || '',
          slots: refundModalBooking.slots || [],
          totalCost: refundModalBooking.totalCost || 0,
          cancellationReason: finalReason,
          userEmail: refundModalBooking.user?.email || '',
          userName: refundModalBooking.user?.name || 'Valued Player',
          ownerCompanyName,
          ownerCompanyAddress,
          ownerEmail,
          ownerPhone,
        }).catch((err) => console.warn('Automated cancellation email failed:', err));
      }

      // Dispatch staff audit notification to opted-in Client Admins & Facility Managers
      resolveVenueNotificationRecipients({
        companyId: refundModalBooking.companyId || targetCourt?.companyId || myCompany?.id,
        companyName: ownerCompanyName,
        courtId: refundModalBooking.courtId,
        fallbackAdminEmail: ownerEmail || myCompany?.clientAdminEmail,
        notificationKey: 'notifyBookingStatusUpdates',
      })
        .then((recipients) => {
          recipients.forEach((recipient) => {
            sendBookingActionAdminAuditEmail({
              adminEmail: recipient.email,
              adminName: recipient.name,
              recipientRole: recipient.roleLabel,
              actionType: cancellationResolutionMode === 'no_refund' ? 'cancelled' : 'refunded',
              performedBy: user?.name ? `${user.name} (${user.email})` : refundedByInfo,
              bookingReference: refundModalBooking.bookingReference || refundModalBooking.id,
              courtName: refundModalBooking.courtName || 'Court',
              date: refundModalBooking.date || '',
              slots: refundModalBooking.slots || [],
              totalCost: refundModalBooking.totalCost || 0,
              customerName: refundModalBooking.user?.name || refundModalBooking.userName || 'Valued Player',
              customerEmail: refundModalBooking.user?.email || refundModalBooking.userEmail || '',
              remarks: refundReasonInput || (cancellationResolutionMode === 'refund' ? `Monetary Refund: ₱${refundAmt}` : cancellationResolutionMode === 'voucher' ? `Credit Voucher: ₱${refundAmt}` : 'Cancelled without refund'),
              ownerCompanyName,
            }).catch((err) => console.warn('Staff refund audit email failed:', err));
          });
        })
        .catch((err) => console.warn('Failed to resolve staff refund audit recipients:', err));

      // Close modal and reset state
      setRefundModalBooking(null);
      setRefundAmountInput('');
      setRefundReasonInput('');
      setRefundReceiptFile(null);
      setRefundReceiptBase64('');
      setRefundReceiptName('');
    } catch (err) {
      console.error('Failed to process cancellation resolution:', err);
      setRefundError('Failed to process resolution. Please try again.');
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleConfirmRejectCheckout = async () => {
    if (!rejectCheckoutModalBooking) return;

    const finalReason =
      rejectReasonOption === 'invalid_ref'
        ? 'GCash Reference Number is invalid or not found on bank statement.'
        : rejectReasonOption === 'unclear_receipt'
        ? 'Uploaded payment receipt screenshot is blurry, cut off, or illegible.'
        : rejectReasonOption === 'amount_mismatch'
        ? 'Transferred amount does not match the required court reservation cost.'
        : rejectReasonOption === 'payment_not_received'
        ? 'Payment proof could not be verified in the venue GCash account.'
        : rejectCustomReason.trim() || 'Transaction proof was rejected by the venue administrator.';

    setRejectCheckoutSubmitting(true);
    const targetBooking = rejectCheckoutModalBooking;

    try {
      const rejectionPayload = {
        status: 'cancelled',
        paymentStatus: 'failed',
        rejectionReason: finalReason,
        rejectedAt: new Date().toISOString(),
        rejectedBy: user?.email || 'Admin',
      };

      await syncBookingUpdateToCloudAndStorage(targetBooking, rejectionPayload);

      // Send rejection / cancellation email if enabled
      const recipientUserEmail = targetBooking.userEmail || targetBooking.user?.email;
      const recipientUserName = targetBooking.userName || targetBooking.user?.name || 'Valued Player';

      if (rejectSendEmail && recipientUserEmail) {
        const targetCourt = courts.find(
          (c) => c.id === targetBooking.courtId || c.name === targetBooking.courtName
        );
        const ownerCompanyName =
          targetCourt?.ownerCompanyName ||
          (targetBooking as any).ownerCompanyName ||
          myCompany?.name ||
          effectiveOrgName ||
          'Facility';
        const ownerCompanyAddress =
          targetCourt?.companyAddress ||
          targetCourt?.location ||
          (targetBooking as any).ownerCompanyAddress ||
          myCompany?.address ||
          'Venue Location On File';
        const ownerEmail = targetCourt?.ownerEmail || (targetBooking as any).ownerEmail || myCompany?.clientAdminEmail;
        const ownerPhone = targetCourt?.ownerPhone || (targetBooking as any).ownerPhone;

        sendNonRefundableCancellationEmail({
          bookingId: targetBooking.id || targetBooking.bookingReference || '',
          bookingReference: targetBooking.bookingReference || targetBooking.id || '',
          courtName: targetBooking.courtName || 'Court',
          date: targetBooking.date || '',
          slots: targetBooking.slots || [],
          totalCost: targetBooking.totalCost || 0,
          cancellationReason: `Payment Verification Rejected: ${finalReason}`,
          userEmail: recipientUserEmail,
          userName: recipientUserName,
          ownerCompanyName,
          ownerCompanyAddress,
          ownerEmail,
          ownerPhone,
        }).catch((err) => console.warn('Automated checkout rejection email failed:', err));
      }

      const rejectCourt = courts.find((c) => c.id === targetBooking.courtId || c.name === targetBooking.courtName);
      resolveVenueNotificationRecipients({
        companyId: targetBooking.companyId || rejectCourt?.companyId || myCompany?.id,
        companyName: rejectCourt?.ownerCompanyName || (targetBooking as any).ownerCompanyName || myCompany?.name,
        courtId: targetBooking.courtId,
        fallbackAdminEmail: rejectCourt?.ownerEmail || (targetBooking as any).ownerEmail || myCompany?.clientAdminEmail,
        notificationKey: 'notifyBookingStatusUpdates',
      })
        .then((recipients) => {
          recipients.forEach((recipient) => {
            sendBookingActionAdminAuditEmail({
              adminEmail: recipient.email,
              adminName: recipient.name,
              recipientRole: recipient.roleLabel,
              actionType: 'rejected',
              performedBy: user?.name ? `${user.name} (${user.email})` : user?.email || 'Admin',
              bookingReference: targetBooking.bookingReference || targetBooking.id || '',
              courtName: targetBooking.courtName || 'Court',
              date: targetBooking.date || '',
              slots: targetBooking.slots || [],
              totalCost: targetBooking.totalCost || 0,
              customerName: recipientUserName,
              customerEmail: recipientUserEmail,
              remarks: finalReason,
              ownerCompanyName: rejectCourt?.ownerCompanyName || (targetBooking as any).ownerCompanyName || myCompany?.name,
            }).catch((err) => console.warn('Staff rejection audit email failed:', err));
          });
        })
        .catch((err) => console.warn('Failed to resolve staff rejection audit recipients:', err));

      setRejectCheckoutModalBooking(null);
      setRejectSuccessAlert(
        `Reservation #${targetBooking.bookingReference || targetBooking.id} has been rejected and cancelled.${
          rejectSendEmail && recipientUserEmail ? ` A cancellation notice with reasons was emailed to ${recipientUserEmail}.` : ''
        }`
      );
    } catch (err) {
      console.error('Failed to reject checkout payment:', err);
      alert('Failed to reject checkout payment. Please try again.');
    } finally {
      setRejectCheckoutSubmitting(false);
    }
  };

  const handleOpenDeleteBooking = (booking: Booking) => {
    if (booking.status === 'approved') {
      return;
    }
    setBookingToDelete(booking);
    setBookingDeleteError(null);
    setDeleteBookingModalOpen(true);
  };

  const handleConfirmDeleteBooking = async () => {
    if (!bookingToDelete) return;
    setBookingDeleteLoading(true);
    setBookingDeleteError(null);
    try {
      const candidateIds = Array.from(
        new Set(
          [
            (bookingToDelete as any).firestoreDocId,
            (bookingToDelete as any).originalId,
            bookingToDelete.id,
            bookingToDelete.bookingId,
            bookingToDelete.bookingReference,
          ].filter((v): v is string => Boolean(v && typeof v === 'string' && v.trim()))
        )
      );
      if (isFirebaseConfigured && db) {
        for (const cid of candidateIds) {
          try {
            await deleteDoc(doc(db, 'bookings', cid));
          } catch (e) {}
        }
      }
      const bookingsStr = localStorage.getItem('picklepoint_bookings');
      if (bookingsStr) {
        const localBookings = JSON.parse(bookingsStr) as Booking[];
        const updated = localBookings.filter(
          (b: Booking) =>
            !candidateIds.includes(b.id) &&
            !candidateIds.includes(b.bookingId || '') &&
            !candidateIds.includes(b.bookingReference || '')
        );
        localStorage.setItem('picklepoint_bookings', JSON.stringify(updated));
      }
      setBookings((prev) =>
        prev.filter(
          (b) =>
            !candidateIds.includes(b.id) &&
            !candidateIds.includes(b.bookingId || '') &&
            !candidateIds.includes(b.bookingReference || '')
        )
      );
      setDeleteBookingModalOpen(false);
      setBookingToDelete(null);
    } catch (err) {
      console.error('Failed to delete booking:', err);
      setBookingDeleteError((err as Error).message || 'Failed to delete reservation');
    } finally {
      setBookingDeleteLoading(false);
    }
  };

  const handleOpenEdit = (booking: Booking) => {
    if (isPastBookingDate(booking.date)) {
      alert('Past reservations cannot be edited.');
      return;
    }
    setEditingBooking(booking);
    setEditDate(booking.date);
    setEditSlots(booking.slots);
    setEditStatus(booking.status);
  };

  const handleToggleEditSlot = (slotTime: string) => {
    if (!editingBooking) return;
    const isOccupied = bookings.some(
      (b) =>
        b.id !== editingBooking.id &&
        b.bookingId !== editingBooking.id &&
        b.courtId === editingBooking.courtId &&
        b.date === editDate &&
        b.status !== 'cancelled' &&
        b.slots?.includes(slotTime)
    );
    if (isOccupied) return;

    setEditSlots((prev) =>
      prev.includes(slotTime)
        ? prev.filter((t) => t !== slotTime)
        : [...prev, slotTime]
    );
  };

  const handleSaveEdit = async () => {
    if (!editingBooking) return;
    if (editSlots.length === 0) {
      alert('Please select at least one time slot.');
      return;
    }

    const isAnyConflict = editSlots.some((slotTime) =>
      bookings.some(
        (b) =>
          b.id !== editingBooking.id &&
          b.bookingId !== editingBooking.id &&
          b.courtId === editingBooking.courtId &&
          b.date === editDate &&
          b.status !== 'cancelled' &&
          b.slots?.includes(slotTime)
      )
    );
    if (isAnyConflict) {
      alert('One or more selected time slots are already reserved by another booking on this date.');
      return;
    }

    // Calculate new total cost based on slot prices
    const newTotalCost = editSlots.reduce((sum, slotTime) => {
      const slotObj = SLOTS.find((s) => s.time === slotTime);
      if (!slotObj) return sum;
      
      const bCourt = courts.find(c => c.id === editingBooking.courtId);
      const dayPrice = bCourt ? bCourt.dayPrice : 100;
      const nightPrice = bCourt ? bCourt.nightPrice : 150;
      const price = slotObj.startHour >= 18 ? nightPrice : dayPrice;
      
      return sum + price;
    }, 0);

    setActionLoading(editingBooking.id);
    try {
      const updatedFields = {
        date: editDate,
        slots: [...editSlots].sort((a, b) => {
          const idxA = SLOTS.findIndex((s) => s.time === a);
          const idxB = SLOTS.findIndex((s) => s.time === b);
          return idxA - idxB;
        }),
        totalCost: newTotalCost,
        status: editStatus,
        ...(editStatus === 'approved' ? { paymentStatus: 'paid' } : editStatus === 'cancelled' ? { paymentStatus: 'failed' } : {}),
      };

      await syncBookingUpdateToCloudAndStorage(editingBooking, updatedFields);
      setEditingBooking(null);
    } catch (err) {
      console.error('Failed to edit booking:', err);
    } finally {
      setActionLoading(null);
    }
  };

  // User Role Management
  // @ts-expect-error Unused helper function for role updates
  const _handleUpdateUserRole = async (userEmail: string, newRole: 'client_admin' | 'player' | 'super_admin', userUid?: string) => {
    if (userEmail.toLowerCase() === 'admin@picklepoint.com') {
      showModalAlert('Protected Account', "The primary admin account's role cannot be modified.", 'warning');
      return;
    }

    setActionLoading(userEmail);
    try {
      if (isFirebaseConfigured && db) {
        let uidToUse = userUid;
        if (!uidToUse) {
          const querySnapshot = await getDocs(collection(db, 'users'));
          querySnapshot.forEach((docSnap) => {
            if (docSnap.data().email?.toLowerCase() === userEmail.toLowerCase()) {
              uidToUse = docSnap.id;
            }
          });
        }
        
        if (uidToUse) {
          const userRef = doc(db, 'users', uidToUse);
          await updateDoc(userRef, { role: newRole });
        } else {
          throw new Error('User UID not found.');
        }
      } else {
        const usersStr = localStorage.getItem('picklepoint_users');
        if (usersStr) {
          const localUsers = JSON.parse(usersStr) as { name: string; email: string; role?: string }[];
          const updated = localUsers.map((u) => {
            if (u.email.toLowerCase() === userEmail.toLowerCase()) {
              return { ...u, role: newRole };
            }
            return u;
          });
          localStorage.setItem('picklepoint_users', JSON.stringify(updated));
        }
      }
      
      setUsers((prev) =>
        prev.map((u) => (u.email.toLowerCase() === userEmail.toLowerCase() ? { ...u, role: newRole } : u))
      );
    } catch (err) {
      console.error('Failed to update user role:', err);
      showModalAlert('Update Failed', 'Failed to update user role: ' + (err as Error).message, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  // User Edit & Delete Handlers
  const handleOpenEditUser = (targetUser: UserAccount) => {
    if (targetUser.email.toLowerCase() === 'admin@picklepoint.com') {
      showModalAlert('Protected Account', "The primary system admin account details cannot be modified.", 'warning');
      return;
    }

    if (!isSuperAdmin && (targetUser.role === 'super_admin' || targetUser.role === 'client_admin')) {
      showModalAlert('Permission Notice', "Client Admins can only modify standard players.", 'warning');
      return;
    }

    setEditingUser(targetUser);
    setEditUserName(targetUser.name);
    setEditUserEmail(targetUser.email);
    setEditUserRole((targetUser.role as 'player' | 'client_admin' | 'super_admin') || 'player');
    setEditUserStatus(targetUser.status || (targetUser.isInvitedPending ? 'pending' : 'active'));
    setEditUserPhotoUrl(targetUser.photoUrl || targetUser.avatarUrl || '');
    setUserModalOpen(true);
  };

  const handleQuickToggleUserStatus = async (uidOrEmail: string, currentStatus?: string) => {
    const targetUser = users.find((u) => u.uid === uidOrEmail || u.email.toLowerCase() === uidOrEmail.toLowerCase());
    if (!targetUser) return;

    if (targetUser.email.toLowerCase() === 'admin@picklepoint.com') {
      showModalAlert('Protected Account', "The primary system admin account status cannot be modified.", 'warning');
      return;
    }

    if (!isSuperAdmin && (targetUser.role === 'super_admin' || targetUser.role === 'client_admin')) {
      showModalAlert('Permission Notice', "Client Admins can only modify standard players.", 'warning');
      return;
    }

    const nextStatus = currentStatus === 'inactive' ? 'active' : 'inactive';
    setActionLoading(targetUser.email);
    try {
      if (isFirebaseConfigured && db) {
        let uidToUse = targetUser.uid;
        if (!uidToUse) {
          const querySnapshot = await getDocs(collection(db, 'users'));
          querySnapshot.forEach((docSnap) => {
            if (docSnap.data().email?.toLowerCase() === targetUser.email.toLowerCase()) {
              uidToUse = docSnap.id;
            }
          });
        }

        if (uidToUse) {
          const userRef = doc(db, 'users', uidToUse);
          await updateDoc(userRef, { status: nextStatus });
        }
      }

      const usersStr = localStorage.getItem('picklepoint_users');
      if (usersStr) {
        const localUsers = JSON.parse(usersStr) as any[];
        const updated = localUsers.map((u) => {
          if (u.email.toLowerCase() === targetUser.email.toLowerCase()) {
            return { ...u, status: nextStatus };
          }
          return u;
        });
        localStorage.setItem('picklepoint_users', JSON.stringify(updated));
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.email.toLowerCase() === targetUser.email.toLowerCase()
            ? { ...u, status: nextStatus as any }
            : u
        )
      );
    } catch (err) {
      console.error('Failed to toggle user status:', err);
      showModalAlert('Status Update Failed', 'Failed to update account status: ' + (err as Error).message, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    if (!editUserName.trim() || !editUserEmail.trim()) {
      showModalAlert('Missing Details', "Please provide both name and email.", 'warning');
      return;
    }

    setActionLoading(editingUser.email);
    try {
      const finalRole = isSuperAdmin ? editUserRole : (editingUser.role || 'player');
      if (isFirebaseConfigured && db) {
        let uidToUse = editingUser.uid;
        if (!uidToUse) {
          const querySnapshot = await getDocs(collection(db, 'users'));
          querySnapshot.forEach((docSnap) => {
            if (docSnap.data().email?.toLowerCase() === editingUser.email.toLowerCase()) {
              uidToUse = docSnap.id;
            }
          });
        }

        if (uidToUse) {
          const userRef = doc(db, 'users', uidToUse);
          await updateDoc(userRef, {
            name: editUserName,
            email: editUserEmail,
            role: finalRole,
            status: editUserStatus,
            photoUrl: editUserPhotoUrl,
          });
        } else {
          throw new Error('User UID not found in database.');
        }
      } else {
        const usersStr = localStorage.getItem('picklepoint_users');
        if (usersStr) {
          const localUsers = JSON.parse(usersStr) as any[];
          const updated = localUsers.map((u) => {
            if (u.email.toLowerCase() === editingUser.email.toLowerCase()) {
              return {
                ...u,
                name: editUserName,
                email: editUserEmail,
                role: finalRole,
                status: editUserStatus,
                photoUrl: editUserPhotoUrl,
              };
            }
            return u;
          });
          localStorage.setItem('picklepoint_users', JSON.stringify(updated));
        }
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.email.toLowerCase() === editingUser.email.toLowerCase()
            ? { ...u, name: editUserName, email: editUserEmail, role: finalRole, status: editUserStatus, photoUrl: editUserPhotoUrl }
            : u
        )
      );

      setUserModalOpen(false);
      setEditingUser(null);
    } catch (err) {
      console.error('Failed to update user:', err);
      showModalAlert('Update Failed', 'Failed to update user: ' + (err as Error).message, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handlePromptDeleteUser = (targetUser: UserAccount) => {
    if (targetUser.email.toLowerCase() === 'admin@picklepoint.com') {
      showModalAlert('Protected Account', "The primary system admin account cannot be deleted.", 'warning');
      return;
    }

    if (!isSuperAdmin && (targetUser.role === 'super_admin' || targetUser.role === 'client_admin')) {
      showModalAlert('Permission Notice', "Client Admins can only delete standard players.", 'warning');
      return;
    }

    setUserToDelete(targetUser);
    setDeleteUserModalOpen(true);
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;

    setActionLoading(userToDelete.email);
    try {
      const targetEmailLower = userToDelete.email.toLowerCase();
      if (isFirebaseConfigured && db) {
        // Permanently hard delete all document entries matching this email or UID
        try {
          const querySnapshot = await getDocs(collection(db, 'users'));
          const docsToDelete: string[] = [];
          querySnapshot.forEach((docSnap) => {
            const dEmail = docSnap.data().email?.toLowerCase();
            if (dEmail === targetEmailLower || docSnap.id === userToDelete.uid) {
              docsToDelete.push(docSnap.id);
            }
          });

          for (const docId of docsToDelete) {
            try {
              await deleteDoc(doc(db, 'users', docId));
            } catch (delErr) {
              console.warn('Failed to delete user doc in Firestore:', docId, delErr);
            }
          }
        } catch (fErr) {
          console.error('Error deleting user from Firestore:', fErr);
        }
      }

      const usersStr = localStorage.getItem('picklepoint_users');
      if (usersStr) {
        const localUsers = JSON.parse(usersStr) as any[];
        const updated = localUsers.filter((u) => u.email?.toLowerCase() !== targetEmailLower);
        localStorage.setItem('picklepoint_users', JSON.stringify(updated));
      }

      setUsers((prev) => prev.filter((u) => u.email.toLowerCase() !== targetEmailLower));
      setDeleteUserModalOpen(false);
      setUserToDelete(null);
    } catch (err) {
      console.error('Failed to delete user:', err);
      showModalAlert('Deletion Failed', 'Failed to delete user: ' + (err as Error).message, 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleSaveManager = async (updatedManager: UserAccount) => {
    try {
      const targetEmailLower = updatedManager.email.toLowerCase();

      // Guard: Client Admin cannot promote staff to client_admin or super_admin
      if (!isSuperAdmin && (updatedManager.role === 'client_admin' || updatedManager.role === 'super_admin')) {
        showModalAlert('Access Denied', 'Staff roles cannot be changed to Client Admin or Super Admin.', 'warning');
        return;
      }

      // Single Client Admin Rule: Enforce strictly 1 Client Admin per company
      if (updatedManager.role === 'client_admin') {
        const compId = updatedManager.companyId || myCompany?.id;
        const existingComp = companies.find((c) => c.id === compId);
        if (existingComp?.clientAdminEmail && existingComp.clientAdminEmail.toLowerCase() !== targetEmailLower) {
          showModalAlert(
            'Client Admin Limit Reached',
            `Facility "${existingComp.name}" already has an assigned Client Admin (${existingComp.clientAdminEmail}). An organization can only have one Client Admin.`,
            'warning'
          );
          return;
        }
      }

      if (isFirebaseConfigured && db) {
        const currentDb = db;
        const querySnapshot = await getDocs(collection(currentDb, 'users'));
        let foundDocId: string | null = null;
        querySnapshot.forEach((docSnap) => {
          const dEmail = docSnap.data().email?.toLowerCase();
          if (dEmail === targetEmailLower || docSnap.id === updatedManager.uid) {
            foundDocId = docSnap.id;
          }
        });

        if (foundDocId) {
          await updateDoc(doc(currentDb, 'users', foundDocId), {
            name: updatedManager.name,
            role: updatedManager.role || 'manager',
            status: updatedManager.status || 'active',
            permissions: updatedManager.permissions || {},
          });
        }

        if (updatedManager.inviteToken || updatedManager.isInvitedPending) {
          const invToken = updatedManager.inviteToken || updatedManager.uid?.replace('invite-', '').replace('invited-', '');
          if (invToken) {
            await updateDoc(doc(currentDb, 'invitations', invToken), {
              name: updatedManager.name,
              role: updatedManager.role || 'manager',
              status: updatedManager.status || 'pending',
              permissions: updatedManager.permissions || {},
            }).catch(() => {});
          }
        }
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.email.toLowerCase() === targetEmailLower
            ? {
                ...u,
                name: updatedManager.name,
                role: updatedManager.role || u.role,
                status: updatedManager.status || u.status,
                permissions: updatedManager.permissions || u.permissions,
              }
            : u
        )
      );

      try {
        const usersStr = localStorage.getItem('picklepoint_users');
        if (usersStr) {
          const localUsers = JSON.parse(usersStr) as any[];
          if (Array.isArray(localUsers)) {
            const updatedLocal = localUsers.map((u) =>
              (u.email || '').toLowerCase() === targetEmailLower
                ? {
                    ...u,
                    name: updatedManager.name,
                    role: updatedManager.role || u.role,
                    status: updatedManager.status || u.status,
                    permissions: updatedManager.permissions || u.permissions,
                  }
                : u
            );
            localStorage.setItem('picklepoint_users', JSON.stringify(updatedLocal));
          }
        }
        const sessionStr = localStorage.getItem('picklepoint_session');
        if (sessionStr) {
          const sessionUser = JSON.parse(sessionStr);
          if ((sessionUser?.email || '').toLowerCase() === targetEmailLower) {
            localStorage.setItem(
              'picklepoint_session',
              JSON.stringify({
                ...sessionUser,
                name: updatedManager.name || sessionUser.name,
                permissions: updatedManager.permissions || sessionUser.permissions,
              })
            );
          }
        }
      } catch {
        // Ignore localStorage sync errors
      }

      showModalAlert('Staff Member Updated', `Staff member ${updatedManager.name || updatedManager.email} profile and permissions have been updated.`, 'success');
    } catch (err) {
      console.error('Failed to update manager:', err);
      showModalAlert('Update Failed', 'Failed to update manager: ' + (err as Error).message, 'error');
    }
  };

  const handleDeleteManager = async (managerToDelete: UserAccount) => {
    try {
      const targetEmailLower = managerToDelete.email.toLowerCase();
      if (isFirebaseConfigured && db) {
        const currentDb = db;
        const deletePromises: Promise<any>[] = [];

        // 1. Update/Create matching user document in /users (preserve full record with role: 'player' unless invited pending)
        const querySnapshot = await getDocs(collection(currentDb, 'users'));
        let foundUserDoc = false;

        querySnapshot.forEach((docSnap) => {
          const dEmail = docSnap.data().email?.toLowerCase();
          if (dEmail === targetEmailLower || docSnap.id === managerToDelete.uid) {
            foundUserDoc = true;
            if (docSnap.id.startsWith('invited-') || (managerToDelete.uid && managerToDelete.uid.startsWith('invited-'))) {
              deletePromises.push(deleteDoc(doc(currentDb, 'users', docSnap.id)).catch(() => {}));
            } else {
              deletePromises.push(
                setDoc(doc(currentDb, 'users', docSnap.id), {
                  status: 'active',
                  role: 'player',
                  companyId: '',
                  companyName: '',
                  invitedBy: '',
                  inviteToken: '',
                  permissions: {},
                  isInvitedPending: false,
                  updatedAt: new Date().toISOString()
                }, { merge: true }).catch(() => {})
              );
            }
          }
        });

        // If no user document existed yet in /users and not a pending invite, create one to preserve user data
        if (!foundUserDoc && !managerToDelete.isInvitedPending && !managerToDelete.uid?.startsWith('invited-')) {
          const userDocId = managerToDelete.uid && !managerToDelete.uid.startsWith('invite-') 
            ? managerToDelete.uid 
            : `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          
          deletePromises.push(
            setDoc(doc(currentDb, 'users', userDocId), {
              uid: userDocId,
              name: managerToDelete.name || 'Player',
              email: targetEmailLower,
              role: 'player',
              status: 'active',
              companyId: '',
              companyName: '',
              invitedBy: '',
              inviteToken: '',
              permissions: {},
              isInvitedPending: false,
              createdAt: new Date().toISOString()
            }, { merge: true }).catch(() => {})
          );
        }

        // 2. Permanently delete matching invitations from /invitations so they can never revive staff roles
        const invQuery = query(collection(currentDb, 'invitations'), where('email', '==', targetEmailLower));
        const invSnap = await getDocs(invQuery).catch(() => null);
        if (invSnap && !invSnap.empty) {
          invSnap.forEach((invDoc) => {
            deletePromises.push(deleteDoc(doc(currentDb, 'invitations', invDoc.id)).catch(() => {}));
          });
        }

        if (managerToDelete.inviteToken || managerToDelete.isInvitedPending) {
          const invToken = managerToDelete.inviteToken || managerToDelete.uid?.replace('invite-', '').replace('invited-', '');
          if (invToken) {
            deletePromises.push(deleteDoc(doc(currentDb, 'invitations', invToken)).catch(() => {}));
          }
        }

        await Promise.all(deletePromises);
      }

      try {
        const usersStr = localStorage.getItem('picklepoint_users');
        if (usersStr) {
          const localUsers = JSON.parse(usersStr) as any[];
          const updated = localUsers.map((u: any) =>
            (u.email || '').toLowerCase() === targetEmailLower
              ? { ...u, role: 'player', companyId: '', companyName: '', invitedBy: '', inviteToken: '', permissions: {} }
              : u
          );
          localStorage.setItem('picklepoint_users', JSON.stringify(updated));
        }
      } catch {}

      setUsers((prev) => prev.filter((u) => u.email.toLowerCase() !== targetEmailLower && u.uid !== managerToDelete.uid));
      const wasPending = managerToDelete.status === 'pending' || managerToDelete.isInvitedPending;
      showModalAlert(
        wasPending ? 'Staff Invitation Revoked' : 'Staff Member Removed',
        wasPending
          ? `Invitation for ${managerToDelete.name || managerToDelete.email} has been revoked and removed from team roster.`
          : `Staff member ${managerToDelete.name || managerToDelete.email} manager privileges removed. Account updated to Player role.`,
        'success'
      );
    } catch (err) {
      console.error('Failed to remove manager:', err);
      showModalAlert('Deletion Failed', 'Failed to remove manager: ' + (err as Error).message, 'error');
    }
  };

  // Client Admin Secure Invitation Handlers
  const handleOpenInviteClientAdmin = () => {
    setSelectedInviteLeadId(null);
    setInviteEmailInput('');
    setInviteNameInput('');
    setInviteCustomMessage('');
    setInviteExpiryHours(48);
    setInviteSuccessInfo(null);
    setCopiedInviteLink(false);
    setInviteModalOpen(true);
  };

  // Company Management Handlers
  const handleQuickUpdateCompanyStatus = async (companyId: string, newStatus: 'pending' | 'active' | 'inactive') => {
    const targetCompany = companies.find((c) => c.id === companyId);
    if (!targetCompany) return;

    const updatedCompany: Company = {
      ...targetCompany,
      status: newStatus,
    };

    setActionLoading(companyId);
    try {
      if (isFirebaseConfigured && db) {
        try {
          await updateDoc(doc(db, 'companies', companyId), { status: newStatus });
        } catch (cloudErr) {
          console.warn('Firestore update company status failed, storing locally:', cloudErr);
        }
      }

      const compStr = localStorage.getItem('picklepoint_companies');
      if (compStr) {
        const localComps = JSON.parse(compStr) as Company[];
        const updated = localComps.map((c) => (c.id === companyId ? updatedCompany : c));
        localStorage.setItem('picklepoint_companies', JSON.stringify(updated));
      }

      setCompanies((prev) => prev.map((c) => (c.id === companyId ? updatedCompany : c)));

      // If approved to active, also activate associated client admin user
      if (newStatus === 'active' && targetCompany.clientAdminEmail) {
        const userEmail = targetCompany.clientAdminEmail.toLowerCase();
        const userObj = users.find((u) => u.email.toLowerCase() === userEmail);
        if (userObj && (userObj.status === 'pending' || userObj.isInvitedPending)) {
          if (isFirebaseConfigured && db && userObj.uid) {
            try {
              await updateDoc(doc(db, 'users', userObj.uid), { status: 'active', isInvitedPending: false });
            } catch (e) {}
          }
          const usersStr = localStorage.getItem('picklepoint_users');
          if (usersStr) {
            const localUsers = JSON.parse(usersStr) as any[];
            const updatedUsers = localUsers.map((u: any) =>
              u.email?.toLowerCase() === userEmail ? { ...u, status: 'active', isInvitedPending: false } : u
            );
            localStorage.setItem('picklepoint_users', JSON.stringify(updatedUsers));
          }
          setUsers((prev) =>
            prev.map((u) =>
              u.email?.toLowerCase() === userEmail ? { ...u, status: 'active', isInvitedPending: false } : u
            )
          );
        }

        sendCompanyApprovalEmail({
          companyName: targetCompany.name,
          companyAddress: targetCompany.address,
          clientAdminEmail: targetCompany.clientAdminEmail,
        }).catch((err) => console.warn('Automated company approval email failed:', err));
      }
    } catch (err) {
      console.error('Failed to update company status:', err);
      alert('Failed to update company status: ' + (err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteCompany = async (companyId: string) => {
    if (!confirm('Are you sure you want to delete this company?')) return;

    setActionLoading(companyId);
    try {
      if (isFirebaseConfigured && db) {
        await deleteDoc(doc(db, 'companies', companyId));
      }
      
      const compStr = localStorage.getItem('picklepoint_companies');
      if (compStr) {
        const localComps = JSON.parse(compStr) as Company[];
        const updated = localComps.filter((c) => c.id !== companyId);
        localStorage.setItem('picklepoint_companies', JSON.stringify(updated));
      }

      setCompanies((prev) => prev.filter((c) => c.id !== companyId));
    } catch (err) {
      console.error('Failed to delete company from Firestore:', err);
      alert('Failed to delete company from cloud: ' + (err as Error).message + '\n\nPlease verify that your Firebase Security Rules for /companies collection have been published.');
      
      // Still update UI & local state if requested
      const compStr = localStorage.getItem('picklepoint_companies');
      if (compStr) {
        const localComps = JSON.parse(compStr) as Company[];
        const updated = localComps.filter((c) => c.id !== companyId);
        localStorage.setItem('picklepoint_companies', JSON.stringify(updated));
      }
      setCompanies((prev) => prev.filter((c) => c.id !== companyId));
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateCompanySubscription = async (
    companyId: string,
    payload: any
  ) => {
    const { id: _ignoreId, ...restPayload } = payload || {};
    const cleanPayload = Object.fromEntries(
      Object.entries(restPayload).filter(([_, v]) => v !== undefined)
    );

    setCompanies((prev) =>
      prev.map((c) => (c.id === companyId ? { ...c, ...cleanPayload } : c))
    );

    if (isFirebaseConfigured && db) {
      try {
        await updateDoc(doc(db, 'companies', companyId), cleanPayload as any);
      } catch (e) {
        console.warn('Error updating company subscription in Firestore:', e);
      }
    }

    const compStr = localStorage.getItem('picklepoint_companies');
    if (compStr) {
      try {
        const localComps = JSON.parse(compStr);
        const updatedLocalComps = localComps.map((c: any) =>
          c.id === companyId ? { ...c, ...cleanPayload } : c
        );
        localStorage.setItem('picklepoint_companies', JSON.stringify(updatedLocalComps));
      } catch {
        /* ignore */
      }
    }

    // Sync specific subscription fields to linked client admin user accounts
    const targetComp = companies.find((c) => c.id === companyId);
    const targetEmail = targetComp?.clientAdminEmail?.toLowerCase().trim();

    const userSubPayload = {
      subscriptionPlan: payload.subscriptionPlan,
      subscriptionStatus: payload.subscriptionStatus,
      subscriptionExpiresAt: payload.subscriptionExpiresAt,
      isTrialClient: payload.isTrialClient,
      trialExpiresAt: payload.trialExpiresAt,
      forceTerminated: payload.forceTerminated,
      forceTerminatedAt: payload.forceTerminatedAt,
      forceTerminatedReason: payload.forceTerminatedReason,
    };
    const cleanUserPayload = Object.fromEntries(
      Object.entries(userSubPayload).filter(([_, v]) => v !== undefined)
    );

    setUsers((prev) =>
      prev.map((u) =>
        (targetEmail && u.email?.toLowerCase().trim() === targetEmail) || u.companyId === companyId
          ? { ...u, ...cleanUserPayload }
          : u
      )
    );

    const currentDb = db;
    if (isFirebaseConfigured && currentDb) {
      try {
        const usersSnap = await getDocs(
          query(collection(currentDb, 'users'), where('companyId', '==', companyId))
        );
        usersSnap.forEach((uDoc) => {
          updateDoc(doc(currentDb, 'users', uDoc.id), cleanUserPayload as any).catch(() => {});
        });
      } catch (e) {
        console.warn('Error syncing subscription to users in Firestore:', e);
      }
    }

    const usersStr = localStorage.getItem('picklepoint_users');
    if (usersStr) {
      try {
        const localUsers = JSON.parse(usersStr);
        const updatedLocalUsers = localUsers.map((u: any) =>
          (targetEmail && u.email?.toLowerCase().trim() === targetEmail) || u.companyId === companyId
            ? { ...u, ...cleanUserPayload }
            : u
        );
        localStorage.setItem('picklepoint_users', JSON.stringify(updatedLocalUsers));
      } catch {
        /* ignore */
      }
    }

    showModalAlert(
      'Subscription Updated',
      `Company licensing updated to ${payload.subscriptionPlan.toUpperCase()} plan. Status is now ${payload.subscriptionStatus}.`,
      'success'
    );
  };



  const handleTemplateChange = (type: 'custom' | 'approval' | 'cancellation' | 'reminder') => {
    setEmailTemplateType(type);
    if (type === 'approval') {
      setEmailSubjectInput(`Booking Approved - PicklePoint`);
      setEmailMessageInput(`Hello ${emailToName},\n\nGreat news! Your pickleball court reservation has been officially APPROVED and CONFIRMED.\n\nWe look forward to seeing you on the court!\n\nBest regards,\nPicklePoint Management`);
    } else if (type === 'cancellation') {
      setEmailSubjectInput(`Booking Status Update - PicklePoint`);
      setEmailMessageInput(`Hello ${emailToName},\n\nYour reservation status has been updated. If you have questions regarding refunds or rescheduling, please reply to this email.\n\nBest regards,\nPicklePoint Management`);
    } else if (type === 'reminder') {
      setEmailSubjectInput(`Reminder: Upcoming Pickleball Match`);
      setEmailMessageInput(`Hello ${emailToName},\n\nThis is a friendly reminder for your upcoming court reservation at PicklePoint.\n\nPlease arrive 10 minutes before your booked time slot. See you on the court!`);
    }
  };

  const handleDispatchEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailToAddress || !emailSubjectInput || !emailMessageInput) {
      alert("Please complete all email fields.");
      return;
    }

    setEmailSendLoading(true);
    try {
      const res = await sendCustomUserEmail({
        toEmail: emailToAddress,
        toName: emailToName || 'Valued User',
        subject: emailSubjectInput,
        message: emailMessageInput,
      });

      alert(res.message);
      setEmailModalOpen(false);
    } catch (err) {
      console.error('Failed to send email:', err);
      alert('Failed to send email: ' + (err as Error).message);
    } finally {
      setEmailSendLoading(false);
    }
  };

  const processCourtImageFile = async (file: File) => {
    const fileNameLower = file.name.toLowerCase();
    const isRawOrDng = fileNameLower.endsWith('.dng') || fileNameLower.endsWith('.raw') || fileNameLower.endsWith('.cr2') || fileNameLower.endsWith('.nef') || fileNameLower.endsWith('.arw');
    
    let imageSrc = '';
    let isObjectUrl = false;

    if (isRawOrDng) {
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const len = bytes.length;
        let bestStart = -1, bestEnd = -1, maxSize = 0, i = 0;
        while (i < len - 4) {
          if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
            const start = i;
            let j = start + 2, end = -1;
            while (j < len - 1) {
              if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) { end = j + 2; break; }
              j++;
            }
            if (end !== -1) {
              const size = end - start;
              if (size > maxSize && size > 5000) { maxSize = size; bestStart = start; bestEnd = end; }
              i = end; continue;
            }
          }
          i++;
        }
        if (bestStart !== -1 && bestEnd !== -1) {
          const jpegBlob = new Blob([bytes.subarray(bestStart, bestEnd)], { type: 'image/jpeg' });
          imageSrc = URL.createObjectURL(jpegBlob);
          isObjectUrl = true;
        }
      } catch (e) {
        console.warn('Failed to extract DNG preview:', e);
      }
    }

    if (!imageSrc) {
      try {
        imageSrc = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });
      } catch (err) {
        setCourtFormError(`Failed to read file "${file.name}".`);
        return;
      }
    }

    const img = new Image();
    img.src = imageSrc;
    img.onerror = () => {
      if (isObjectUrl) URL.revokeObjectURL(imageSrc);
      setCourtFormError(`Could not decode "${file.name}". Please convert to JPG or PNG.`);
    };
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const max_width = 800;
      const scale = max_width / img.width;
      canvas.width = max_width;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.8);
        setCourtImages((prev) => [...prev, compressedBase64]);
      }
      if (isObjectUrl) URL.revokeObjectURL(imageSrc);
    };
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach(processCourtImageFile);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      Array.from(e.dataTransfer.files).forEach(processCourtImageFile);
    }
  };

  // PSGC API cascading fetchers
  const fetchRegions = async () => {
    try {
      const data = await safeFetchPsgcJson('https://psgc.cloud/api/regions');
      setRegions(Array.isArray(data) && data.length > 0 ? data : REGIONS_FALLBACK);
    } catch (err) {
      setRegions(REGIONS_FALLBACK);
    }
  };

  const fetchCities = async (regionCode: string, provinceCode: string) => {
    if (!regionCode) {
      setCities([]);
      return;
    }
    try {
      const url = provinceCode 
        ? `https://psgc.cloud/api/provinces/${provinceCode}/cities-municipalities`
        : `https://psgc.cloud/api/regions/${regionCode}/cities-municipalities`;
      const data = await safeFetchPsgcJson(url);
      setCities(Array.isArray(data) ? data : []);
    } catch (err) {
      setCities([]);
    }
  };

  const fetchBarangays = async (cityCode: string) => {
    if (!cityCode) {
      setBarangays([]);
      return;
    }
    try {
      const data = await safeFetchPsgcJson(`https://psgc.cloud/api/cities-municipalities/${cityCode}/barangays`);
      setBarangays(Array.isArray(data) ? data : []);
    } catch (err) {
      setBarangays([]);
    }
  };

  const handleRegionChange = async (code: string) => {
    setSelectedRegion(code);
    const regionObj = regions.find(r => r.code === code);
    setRegionName(regionObj ? regionObj.name : '');
    
    setSelectedProvince('');
    setProvinceName('');
    setSelectedCity('');
    setCityName('');
    setSelectedBarangay('');
    setBarangayName('');
    
    setProvinces([]);
    setCities([]);
    setBarangays([]);
    
    if (code) {
      try {
        const provs = await safeFetchPsgcJson(`https://psgc.cloud/api/regions/${code}/provinces`);
        const hasProvinces = Array.isArray(provs) && provs.length > 0;
        setProvinces(hasProvinces ? provs : []);
        
        if (!hasProvinces) {
          const cts = await safeFetchPsgcJson(`https://psgc.cloud/api/regions/${code}/cities-municipalities`);
          setCities(Array.isArray(cts) ? cts : []);
        }
      } catch (err) {}
    }
  };

  const handleProvinceChange = async (code: string) => {
    setSelectedProvince(code);
    const provObj = provinces.find(p => p.code === code);
    setProvinceName(provObj ? provObj.name : '');
    
    setSelectedCity('');
    setCityName('');
    setSelectedBarangay('');
    setBarangayName('');
    
    setCities([]);
    setBarangays([]);
    
    if (code) {
      fetchCities(selectedRegion, code);
    }
  };

  const handleCityChange = async (code: string) => {
    setSelectedCity(code);
    const cityObj = cities.find(c => c.code === code);
    setCityName(cityObj ? cityObj.name : '');
    
    setSelectedBarangay('');
    setBarangayName('');
    
    setBarangays([]);
    
    if (code) {
      fetchBarangays(code);
    }
  };

  const handleBarangayChange = (code: string) => {
    setSelectedBarangay(code);
    const brgyObj = barangays.find(b => b.code === code);
    setBarangayName(brgyObj ? brgyObj.name : '');
  };

  const [autofillAddressSuccess, setAutofillAddressSuccess] = useState(false);

  const handleAutofillFromCompanyAddress = async () => {
    if (!myCompany) {
      alert('No facility profile found. Please configure your company details in Settings.');
      return;
    }

    setCourtAddressLine1(myCompany.addressLine1 || '');
    setCourtAddressLine2(myCompany.addressLine2 || '');
    setCourtPostalCode(myCompany.postalCode || '');

    const targetRegion = myCompany.region || '';
    const targetProvince = myCompany.province || '';
    const targetCity = myCompany.municipality || '';
    const targetBarangay = myCompany.barangay || '';

    setRegionName(targetRegion);
    setProvinceName(targetProvince);
    setCityName(targetCity);
    setBarangayName(targetBarangay);

    setAutofillAddressSuccess(true);
    setTimeout(() => setAutofillAddressSuccess(false), 3000);

    try {
      const activeRegions = regions.length > 0 ? regions : REGIONS_FALLBACK;
      const matchReg = activeRegions.find(
        (r) => r.name.toLowerCase() === targetRegion.toLowerCase() || r.code === targetRegion
      );

      if (matchReg) {
        setSelectedRegion(matchReg.code);

        const provs = await safeFetchPsgcJson(`https://psgc.cloud/api/regions/${matchReg.code}/provinces`);
        const hasProvinces = Array.isArray(provs) && provs.length > 0;
        setProvinces(hasProvinces ? provs : []);

        let matchedProvCode = '';
        if (hasProvinces && targetProvince) {
          const matchProv = provs.find(
            (p: any) => p.name.toLowerCase() === targetProvince.toLowerCase() || p.code === targetProvince
          );
          if (matchProv) {
            setSelectedProvince(matchProv.code);
            matchedProvCode = matchProv.code;
          }
        }

        const urlCities = matchedProvCode
          ? `https://psgc.cloud/api/provinces/${matchedProvCode}/cities-municipalities`
          : `https://psgc.cloud/api/regions/${matchReg.code}/cities-municipalities`;

        const cts = await safeFetchPsgcJson(urlCities);
        if (Array.isArray(cts)) {
          setCities(cts);
          if (targetCity) {
            const matchCity = cts.find(
              (c: any) => c.name.toLowerCase() === targetCity.toLowerCase() || c.code === targetCity
            );
            if (matchCity) {
              setSelectedCity(matchCity.code);

              const brgys = await safeFetchPsgcJson(`https://psgc.cloud/api/cities-municipalities/${matchCity.code}/barangays`);
              if (Array.isArray(brgys)) {
                setBarangays(brgys);
                if (targetBarangay) {
                  const matchBrgy = brgys.find(
                    (b: any) => b.name.toLowerCase() === targetBarangay.toLowerCase() || b.code === targetBarangay
                  );
                  if (matchBrgy) {
                    setSelectedBarangay(matchBrgy.code);
                  }
                }
              }
            }
          }
        }
      }
    } catch (e) {}
  };

  // Court Actions
  const handleOpenCreateCourt = () => {
    if (isSuperAdmin) {
      alert("Super Admins cannot create courts. Courts are created by Client Admins.");
      return;
    }
    setEditingCourt(null);
    setCourtName('');
    setCourtType('Premium Indoor Plexicushion');
    setCourtDayPrice(100);
    setCourtNightPrice(150);
    setCourtMapUrl('');
    setCourtLatitude(null);
    setCourtLongitude(null);
    setCourtImages([]);
    setCourtAddressLine1('');
    setCourtAddressLine2('');
    setCourtCountry('Philippines');
    setCourtPostalCode('');
    setCourtRentals([]);
    setCourtGcashAccountId('');
    setCourtPublished(false);

    setSelectedRegion('');
    setRegionName('');
    setSelectedProvince('');
    setProvinceName('');
    setSelectedCity('');
    setCityName('');
    setSelectedBarangay('');
    setBarangayName('');
    setProvinces([]);
    setCities([]);
    setBarangays([]);
    setCourtFormError('');
    
    setCourtModalOpen(true);
    fetchRegions();
  };

  const handleOpenEditCourt = async (court: Court) => {
    setEditingCourt(court);
    setCourtName(court.name);
    setCourtType(court.type);
    setCourtDayPrice(court.dayPrice);
    setCourtNightPrice(court.nightPrice);
    setCourtMapUrl(court.mapUrl || '');
    
    let initialLat = court.latitude ?? null;
    let initialLng = court.longitude ?? null;
    if (initialLat === null || initialLng === null) {
      const parsed = parseGoogleMapsUrl(court.mapUrl || '');
      if (parsed.coordinates) {
        initialLat = parsed.coordinates.lat;
        initialLng = parsed.coordinates.lng;
      }
    }
    setCourtLatitude(initialLat);
    setCourtLongitude(initialLng);

    setCourtImages(court.images || []);
    setCourtAddressLine1(court.addressLine1 || '');
    setCourtAddressLine2(court.addressLine2 || '');
    setCourtCountry(court.country || 'Philippines');
    setCourtPostalCode(court.postalCode || '');
    setCourtRentals(court.rentals || []);
    setCourtGcashAccountId(court.gcashAccountId || '');
    setCourtPublished(court.published !== false);

    setSelectedRegion('');
    setRegionName(court.region || '');
    setSelectedProvince('');
    setProvinceName(court.province || '');
    setSelectedCity('');
    setCityName(court.municipality || '');
    setSelectedBarangay('');
    setBarangayName(court.barangay || '');
    setProvinces([]);
    setCities([]);
    setBarangays([]);
    setCourtFormError('');

    setCourtModalOpen(true);

    try {
      const regs = await safeFetchPsgcJson('https://psgc.cloud/api/regions');
      if (Array.isArray(regs)) {
        setRegions(regs);
        const matchReg = regs.find(r => r.name.toLowerCase() === court.region?.toLowerCase());
        if (matchReg) {
          setSelectedRegion(matchReg.code);
          
          const provs = await safeFetchPsgcJson(`https://psgc.cloud/api/regions/${matchReg.code}/provinces`);
          const hasProvinces = Array.isArray(provs) && provs.length > 0;
          setProvinces(hasProvinces ? provs : []);
          
          let matchedProvCode = '';
          if (hasProvinces) {
            const matchProv = provs.find(p => p.name.toLowerCase() === court.province?.toLowerCase());
            if (matchProv) {
              setSelectedProvince(matchProv.code);
              matchedProvCode = matchProv.code;
            }
          }
          
          const urlCities = matchedProvCode 
            ? `https://psgc.cloud/api/provinces/${matchedProvCode}/cities-municipalities`
            : `https://psgc.cloud/api/regions/${matchReg.code}/cities-municipalities`;
          const cts = await safeFetchPsgcJson(urlCities);
          if (Array.isArray(cts)) {
            setCities(cts);
            const matchCity = cts.find(c => c.name.toLowerCase() === court.municipality?.toLowerCase());
            if (matchCity) {
              setSelectedCity(matchCity.code);
              
              const brgys = await safeFetchPsgcJson(`https://psgc.cloud/api/cities-municipalities/${matchCity.code}/barangays`);
              if (Array.isArray(brgys)) {
                setBarangays(brgys);
                const matchBrgy = brgys.find(b => b.name.toLowerCase() === court.barangay?.toLowerCase());
                if (matchBrgy) {
                  setSelectedBarangay(matchBrgy.code);
                }
              }
            }
          }
        }
      }
    } catch (e) {}
  };

  const handleSaveCourt = async () => {
    setCourtFormError('');

    if (!courtName.trim()) {
      setCourtFormError('Court Name is required.');
      return;
    }
    if (!courtType.trim()) {
      setCourtFormError('Court Description / Surface Type is required.');
      return;
    }
    if (!selectedRegion) {
      setCourtFormError('Region is required.');
      return;
    }
    if (!cityName.trim()) {
      setCourtFormError('Municipality / City is required.');
      return;
    }
    if (!barangayName.trim()) {
      setCourtFormError('Barangay is required.');
      return;
    }
    if (!courtAddressLine1.trim()) {
      setCourtFormError('Street Address is required.');
      return;
    }
    if (!courtPostalCode.trim()) {
      setCourtFormError('Postal Code is required.');
      return;
    }
    if (!courtMapUrl.trim()) {
      setCourtFormError('Google Maps Pin Link / Embed Code is required.');
      return;
    }

    setLoading(true);
    try {
      const ownerId = user?.uid || 'system';
      
      const addressParts = [
        courtAddressLine1.trim(),
        courtAddressLine2.trim(),
        barangayName ? `Brgy. ${barangayName}` : '',
        cityName,
        provinceName,
        regionName,
        courtPostalCode.trim(),
        courtCountry.trim()
      ].filter(Boolean);
      
      const constructedLocation = addressParts.join(', ');

      // Sanitize rentals: remove any undefined fields inside each rental item
      const sanitizedRentals = courtRentals.map(r => ({
        id: r.id,
        name: r.name,
        description: r.description ?? '',
        price: Number(r.price) || 0,
        pricingType: r.pricingType,
        quantity: Number(r.quantity) || 0,
        enabled: r.enabled,
        images: Array.isArray(r.images) ? r.images : []
      }));

      const resolvedCourtCompanyName = effectiveOrgName || editingCourt?.ownerCompanyName || editingCourt?.companyName || (companies.length > 0 ? companies[0].name : 'PickleZone1');
      const resolvedCourtCompanyAddress = effectiveOrgAddress || editingCourt?.companyAddress || constructedLocation;
      const resolvedCourtEmail = myCompany?.clientAdminEmail || editingCourt?.ownerEmail || currentUserEmail || '';
      const resolvedCourtPhone = myCompany?.phone || editingCourt?.ownerPhone || '';
      const resolvedCourtLogo = myCompany?.logoUrl || orgProfileLogoUrl || editingCourt?.logoUrl || editingCourt?.ownerCompanyLogo || '';

      const resolvedLat = courtLatitude !== null ? courtLatitude : (parsedCourtMap.coordinates ? parsedCourtMap.coordinates.lat : undefined);
      const resolvedLng = courtLongitude !== null ? courtLongitude : (parsedCourtMap.coordinates ? parsedCourtMap.coordinates.lng : undefined);
      const finalMapUrl = courtMapUrl.trim() || (resolvedLat && resolvedLng ? `https://www.google.com/maps?q=${resolvedLat},${resolvedLng}` : '');

      const courtPayload = {
        name: courtName.trim(),
        type: courtType.trim(),
        dayPrice: Number(courtDayPrice) || 0,
        nightPrice: Number(courtNightPrice) || 0,
        location: constructedLocation,
        mapUrl: finalMapUrl,
        latitude: resolvedLat,
        longitude: resolvedLng,
        images: Array.isArray(courtImages) ? courtImages : [],
        addressLine1: courtAddressLine1.trim(),
        addressLine2: courtAddressLine2.trim() || '',
        barangay: barangayName || '',
        municipality: cityName || '',
        province: provinceName || '',
        region: regionName || '',
        country: courtCountry.trim() || 'Philippines',
        postalCode: courtPostalCode.trim() || '',
        rentals: sanitizedRentals,
        companyId: myCompany?.id || editingCourt?.companyId || '',
        companyName: resolvedCourtCompanyName,
        logoUrl: resolvedCourtLogo,
        ownerCompanyLogo: resolvedCourtLogo,
        ownerId: editingCourt ? (editingCourt.ownerId || ownerId) : ownerId,
        ownerCompanyName: resolvedCourtCompanyName,
        companyAddress: resolvedCourtCompanyAddress,
        ownerEmail: resolvedCourtEmail,
        ownerPhone: resolvedCourtPhone,
        gcashAccountId: courtGcashAccountId,
        published: courtPublished,
        createdAt: editingCourt ? (editingCourt.createdAt || new Date().toISOString()) : new Date().toISOString()
      };

      const courtId = editingCourt ? editingCourt.id : ('court-' + Math.random().toString(36).substring(2, 9));
      const finalCourtPayload: Court = {
        ...courtPayload,
        id: courtId,
      };

      console.log('[handleSaveCourt] payload:', finalCourtPayload);

      if (isFirebaseConfigured && db) {
        try {
          if (editingCourt) {
            const courtRef = doc(db, 'courts', editingCourt.id);
            await updateDoc(courtRef, courtPayload);
          } else {
            const courtRef = doc(db, 'courts', courtId);
            await setDoc(courtRef, finalCourtPayload);
          }
        } catch (cloudErr) {
          console.warn('Firestore court write failed (check security rules), storing locally:', cloudErr);
        }
      }

      // Always sync local storage and component state
      const courtsStr = localStorage.getItem('picklepoint_courts');
      const localCourts = (courtsStr ? JSON.parse(courtsStr) : []) as Court[];
      
      if (editingCourt) {
        const updated = localCourts.map((c: Court) => {
          if (c.id === editingCourt.id) {
            return { ...c, ...finalCourtPayload };
          }
          return c;
        });
        localStorage.setItem('picklepoint_courts', JSON.stringify(updated));
        setCourts(prev => prev.map(c => c.id === editingCourt.id ? { ...c, ...finalCourtPayload } : c));
      } else {
        localCourts.push(finalCourtPayload);
        localStorage.setItem('picklepoint_courts', JSON.stringify(localCourts));
        setCourts(prev => [...prev, finalCourtPayload]);
      }

      setCourtModalOpen(false);
      setEditingCourt(null);
    } catch (err) {
      console.error('Error saving court:', err);
      alert('Failed to save court: ' + (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDeleteCourt = (court: Court) => {
    setCourtToDelete(court);
    setCourtDeleteError(null);
    setDeleteCourtModalOpen(true);
  };

  const handleConfirmDeleteCourt = async () => {
    if (!courtToDelete) return;
    const courtId = courtToDelete.id;
    setCourtDeleteLoading(true);
    setCourtDeleteError(null);
    try {
      if (isFirebaseConfigured && db) {
        const courtRef = doc(db, 'courts', courtId);
        await deleteDoc(courtRef);
      } else {
        const courtsStr = localStorage.getItem('picklepoint_courts');
        if (courtsStr) {
          const localCourts = JSON.parse(courtsStr) as Court[];
          const updated = localCourts.filter(c => c.id !== courtId);
          localStorage.setItem('picklepoint_courts', JSON.stringify(updated));
        }
      }
      setCourts(prev => prev.filter(c => c.id !== courtId));
      setDeleteCourtModalOpen(false);
      setCourtToDelete(null);
    } catch (err) {
      console.error('Error deleting court:', err);
      setCourtDeleteError((err as Error).message || 'Failed to delete court');
    } finally {
      setCourtDeleteLoading(false);
    }
  };

  const handleTogglePublishCourt = async (court: Court) => {
    setActionLoading(court.id);
    try {
      const newStatus = court.published !== false ? false : true;
      if (isFirebaseConfigured && db) {
        const courtRef = doc(db, 'courts', court.id);
        await updateDoc(courtRef, { published: newStatus });
      } else {
        const courtsStr = localStorage.getItem('picklepoint_courts');
        if (courtsStr) {
          const localCourts = JSON.parse(courtsStr) as Court[];
          const updated = localCourts.map((c: Court) => {
            if (c.id === court.id) {
              return { ...c, published: newStatus };
            }
            return c;
          });
          localStorage.setItem('picklepoint_courts', JSON.stringify(updated));
        }
      }
      setCourts(prev => prev.map(c => c.id === court.id ? { ...c, published: newStatus } : c));
    } catch (err) {
      console.error('Failed to toggle publish status:', err);
      alert('Failed to update publish status: ' + (err as Error).message);
    } finally {
      setActionLoading(null);
    }
  };

  // Rental Item Actions
  const handleOpenCreateRental = () => {
    setEditingRental(null);
    setRentalName('');
    setRentalDescription('');
    setRentalPrice(80);
    setRentalPricingType('per_booking');
    setRentalQuantity(20);
    setRentalEnabled(true);
    setRentalImages([]);
    setRentalModalOpen(true);
  };

  const handleOpenEditRental = (item: RentalItem) => {
    setEditingRental(item);
    setRentalName(item.name);
    setRentalDescription(item.description || '');
    setRentalPrice(item.price);
    setRentalPricingType(item.pricingType);
    setRentalQuantity(item.quantity);
    setRentalEnabled(item.enabled);
    setRentalImages(item.images || []);
    setRentalModalOpen(true);
  };

  const handleSaveRental = () => {
    if (!rentalName.trim()) {
      alert('Rental Item Name is required.');
      return;
    }

    const payload: RentalItem = {
      id: editingRental ? editingRental.id : 'rental-' + Math.random().toString(36).substring(2, 9),
      name: rentalName.trim(),
      description: rentalDescription.trim() || '',
      price: Number(rentalPrice) || 0,
      pricingType: rentalPricingType,
      quantity: Number(rentalQuantity) || 0,
      enabled: rentalEnabled,
      images: rentalImages
    };

    if (editingRental) {
      setCourtRentals(prev => prev.map(r => r.id === editingRental.id ? payload : r));
    } else {
      setCourtRentals(prev => [...prev, payload]);
    }

    setRentalModalOpen(false);
  };

  // Rental image upload helpers
  const processRentalImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const img = new Image();
      img.src = base64String;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max_width = 500;
        const scale = max_width / img.width;
        canvas.width = max_width;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.7);
          setRentalImages(prev => [...prev, compressed]);
        }
      };
    };
    reader.readAsDataURL(file);
  };

  const handleRentalImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach(processRentalImageFile);
  };

  const handleRentalDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setRentalDragActive(true);
    } else if (e.type === 'dragleave') {
      setRentalDragActive(false);
    }
  };

  const handleRentalDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setRentalDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      Array.from(e.dataTransfer.files).forEach(processRentalImageFile);
    }
  };

  const handleRentalSetCover = (index: number) => {
    setRentalImages(prev => {
      const copy = [...prev];
      const [target] = copy.splice(index, 1);
      return [target, ...copy];
    });
  };

  const handleRentalImagesDropped = (draggedIndex: number, hoverIndex: number) => {
    if (draggedIndex === hoverIndex) return;
    setRentalImages(prev => {
      const copy = [...prev];
      const [target] = copy.splice(draggedIndex, 1);
      copy.splice(hoverIndex, 0, target);
      return copy;
    });
  };

  const handleDeleteRental = (id: string) => {
    if (confirm('Are you sure you want to delete this rental item?')) {
      setCourtRentals(prev => prev.filter(r => r.id !== id));
    }
  };

  const handleToggleRentalEnabled = (id: string) => {
    setCourtRentals(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r));
  };

  // Image actions: Set cover, Reorder, drag drop
  const handleSetCoverImage = (index: number) => {
    setCourtImages(prev => {
      const copy = [...prev];
      const [target] = copy.splice(index, 1);
      return [target, ...copy];
    });
  };

  const handleMoveImage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= courtImages.length) return;
    setCourtImages(prev => {
      const copy = [...prev];
      const [target] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, target);
      return copy;
    });
  };

  const handleImagesDropped = (draggedIndex: number, hoverIndex: number) => {
    if (draggedIndex === hoverIndex) return;
    setCourtImages(prev => {
      const copy = [...prev];
      const [target] = copy.splice(draggedIndex, 1);
      copy.splice(hoverIndex, 0, target);
      return copy;
    });
  };

  const associatedPlayerEmails = new Set([
    ...bookings.map((b) => b.user?.email?.toLowerCase()).filter(Boolean),
    ...openPlayRegistrations.map((r) => (r.playerEmail || r.userEmail || r.primaryPlayerEmail)?.toLowerCase()).filter(Boolean)
  ]);

  const scopedUsers = users.filter((u) => {
    if (isSuperAdmin) return true;
    const isStandardPlayer = !u.role || u.role === 'player' || u.role === 'user';
    const isAssociated = associatedPlayerEmails.has(u.email?.toLowerCase());
    return isStandardPlayer && isAssociated;
  });

  const filteredUsers = scopedUsers.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase());

    const uRole = u.role || 'player';
    const matchesRole =
      userRoleFilter === 'all'
        ? true
        : userRoleFilter === 'player'
        ? uRole === 'player'
        : uRole === userRoleFilter;

    const uStatus = u.status || (u.isInvitedPending ? 'pending' : 'active');
    const matchesStatus =
      userStatusFilter === 'all'
        ? true
        : uStatus === userStatusFilter;

    if (isSuperAdmin) {
      return matchesSearch && matchesRole && matchesStatus;
    }

    return matchesSearch && matchesStatus;
  });

  const formatDateLabel = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    const [year, month, day] = dateStr.split('-');
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTimestamp = (timestampStr?: string) => {
    if (!timestampStr) return 'N/A';
    try {
      const d = new Date(timestampStr);
      if (isNaN(d.getTime())) return timestampStr;
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
    } catch (e) {
      return timestampStr;
    }
  };

  const handleTabChange = (tab: AdminTab) => {
    if (tab === 'courts') {
      setCourtsResetKey((prev) => prev + 1);
      try { sessionStorage.removeItem('picklepoint_selected_court_id'); } catch (e) {}
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('court_id') || url.searchParams.has('courtId')) {
          url.searchParams.delete('court_id');
          url.searchParams.delete('courtId');
          window.history.pushState(null, '', url.toString());
        }
      } catch (e) {}
    }
    if (tab === 'companies') {
      setCompaniesResetKey((prev) => prev + 1);
      try { sessionStorage.removeItem('picklepoint_selected_company_id'); } catch (e) {}
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('company_id') || url.searchParams.has('companyId')) {
          url.searchParams.delete('company_id');
          url.searchParams.delete('companyId');
          window.history.pushState(null, '', url.toString());
        }
      } catch (e) {}
    }
    if (tab === 'settings') {
      setSettingsSubTab('profile');
    }
    if (tab === 'integrations') {
      if (!isSuperAdmin) return;
      setIntegrationsSubTab('google_ai');
    }
    setOpenPlayFormOpen(false);
    setOpenPlayFormReturnToDetails(false);
    setEditingOpenPlay(null);
    setTournamentFormOpen(false);
    setEditingTournament(null);
    setDuplicateTournamentTemplate(null);
    setSelectedTournamentForDetails(null);
    setActiveTab(tab);
    if (tab === 'openplay') {
      setOpenPlayResetKey((prev) => prev + 1);
      setSelectedEventForRegs(null);
      try {
        sessionStorage.removeItem('picklepoint_matrix_event_id');
        sessionStorage.removeItem('picklepoint_selected_openplay_event_id');
      } catch (e) {}
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('eventId');
        url.searchParams.delete('openplay');
        url.searchParams.delete('openplay_event');
        url.searchParams.delete('matrix');
        url.searchParams.delete('matrixEventId');
        window.history.pushState(null, '', url.toString());
      } catch (e) {}
    } else {
      setSelectedEventForRegs(null);
      try {
        sessionStorage.removeItem('picklepoint_matrix_event_id');
        sessionStorage.removeItem('picklepoint_selected_openplay_event_id');
      } catch (e) {}
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('eventId');
        url.searchParams.delete('openplay');
        url.searchParams.delete('openplay_event');
        url.searchParams.delete('matrixEventId');
        window.history.pushState(null, '', url.toString());
      } catch (e) {}
    }
    if (tab === 'match_matrix') {
      setMatchMatrixResetKey((prev) => prev + 1);
      try {
        sessionStorage.removeItem('picklepoint_active_matrix_id');
      } catch (e) {}
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('matrixId');
        url.searchParams.delete('matrix');
        url.searchParams.delete('subtab');
        url.searchParams.delete('settingsSubTab');
        url.searchParams.delete('eventId');
        url.searchParams.delete('openplay');
        url.searchParams.delete('openplay_event');
        url.searchParams.delete('matrixEventId');
        window.history.pushState(null, '', url.toString());
      } catch (e) {}
    }
  };

  // Active Scoped Company for filtering:
  // - For Super Admin: the company selected in the sidebar company filter (or null if "All Companies")
  // - For Client Admin / Staff: ALWAYS their assigned company (currentCompany / userObj company)
  const targetScopedCompany: Company | null = useMemo(() => {
    if (isSuperAdmin) {
      return selectedSuperAdminCompanyId ? companies.find((c) => c.id === selectedSuperAdminCompanyId) || null : null;
    }
    if (currentCompany) return currentCompany;
    if (userObj?.companyId || userObj?.companyName) {
      return {
        id: userObj.companyId || '',
        name: userObj.companyName || '',
        clientAdminEmail: currentUserEmail,
        status: 'active',
      } as Company;
    }
    return null;
  }, [isSuperAdmin, selectedSuperAdminCompanyId, companies, currentCompany, userObj, currentUserEmail]);

  // Keep targetSuperAdminComp alias for subcomponents expecting this prop
  const targetSuperAdminComp = targetScopedCompany;

  // 1. Scoped Courts & Court IDs
  const effectiveAdminCourts = isSuperAdmin
    ? (targetScopedCompany ? courts.filter((c) => isCourtAssociatedWithCompany(c, targetScopedCompany, user as any)) : courts)
    : (targetScopedCompany
        ? courts.filter((c) => isCourtAssociatedWithCompany(c, targetScopedCompany, user as any) || (currentUserUid && c.ownerId === currentUserUid) || (currentUserEmail && c.ownerEmail?.toLowerCase() === currentUserEmail.toLowerCase()))
        : availableAdminCourts);
  const effectiveAdminCourtIds = new Set(effectiveAdminCourts.map((c) => c.id));

  // Helper to verify if an open play / matrix event belongs to targetScopedCompany
  const isEventInTargetCompany = (ev: OpenPlayEvent) =>
    checkEventInTargetCompany(ev, {
      isSuperAdmin,
      targetScopedCompany,
      effectiveAdminCourtIds,
      currentUserEmail,
    });

  // 2. Scoped Open Play Events (excludes dedicated match matrices for Open Play tab)
  const effectiveAdminOpenPlayEvents = openPlayEvents.filter((ev) => {
    if (ev.isMatchMatrix) return false;
    return isEventInTargetCompany(ev);
  });

  // 2a. Scoped Tournaments
  const effectiveAdminTournaments = useMemo(() => {
    return deduplicateById(tournaments).filter((t) => {
      if (t.companyId && targetScopedCompany && t.companyId !== targetScopedCompany.id) {
        return false;
      }
      return isEventInTargetCompany(t as any);
    });
  }, [tournaments, isSuperAdmin, targetScopedCompany, effectiveAdminCourtIds, currentUserEmail]);

  const effectiveAdminTournamentRegistrations = useMemo(() => {
    const uniqueRegs = deduplicateById(tournamentRegistrations);
    if (isSuperAdmin && !targetScopedCompany) return uniqueRegs;
    if (!targetScopedCompany) return [];
    const scopedTournamentIds = new Set(effectiveAdminTournaments.map((t) => t.id));
    return uniqueRegs.filter((r) => scopedTournamentIds.has(r.tournamentId) || r.companyId === targetScopedCompany.id);
  }, [tournamentRegistrations, isSuperAdmin, targetScopedCompany, effectiveAdminTournaments]);

  const handleOpenCreateTournament = () => {
    if (isSuperAdmin) {
      showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Tournaments and cannot create events.', 'warning');
      return;
    }
    setEditingTournament(null);
    setDuplicateTournamentTemplate(null);
    setTournamentFormOpen(true);
  };

  const handleOpenEditTournament = (tournament: TournamentEvent) => {
    if (isSuperAdmin) {
      showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Tournaments and cannot edit events.', 'warning');
      return;
    }
    setDuplicateTournamentTemplate(null);
    setEditingTournament(tournament);
    setTournamentFormOpen(true);
  };

  const handleDuplicateTournament = (tournament: TournamentEvent) => {
    if (isSuperAdmin) {
      showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Tournaments and cannot duplicate events.', 'warning');
      return;
    }
    setEditingTournament(null);
    setDuplicateTournamentTemplate(tournament);
    setTournamentFormOpen(true);
  };

  const handleCancelTournament = async (tournament: TournamentEvent) => {
    if (isSuperAdmin) return;
    const updated: TournamentEvent = { ...tournament, status: 'cancelled', updatedAt: new Date().toISOString() };
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'tournaments', tournament.id), { status: 'cancelled', updatedAt: updated.updatedAt }, { merge: true });
      }
      setTournaments((prev) => {
        const next = prev.map((t) => (t.id === tournament.id ? updated : t));
        try { localStorage.setItem('picklepoint_tournaments', JSON.stringify(next)); } catch (e) {}
        return next;
      });
      if (selectedTournamentForDetails && selectedTournamentForDetails.id === tournament.id) {
        setSelectedTournamentForDetails(updated);
      }
    } catch (err) {
      console.error('Failed to cancel tournament:', err);
      showModalAlert('Cancel Failed', 'Failed to cancel tournament: ' + (err as Error).message, 'error');
    }
  };

  const handleSaveTournament = async (data: {
    name: string;
    tournamentType: TournamentEvent['tournamentType'];
    matchFormat: TournamentEvent['matchFormat'];
    eventDate: string;
    startTime: string;
    endTime: string;
    maxPlayers: number;
    entryPrice: number;
    location: string;
    description: string;
    guidelines?: string;
    posterImageUrl?: string;
    rulesPosterUrls: string[];
    courtIds: string[];
    gcashAccountId: string;
    isDupr: boolean;
    status: 'draft' | 'active';
  }) => {
    setIsSubmittingTournament(true);
    const tournamentId = editingTournament?.id || `trn-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const selectedCourts = availableAdminCourts.filter((c) => data.courtIds.includes(c.id));
    const selectedAcc = personalAccounts.find((a) => a.id === data.gcashAccountId);
    const payload: TournamentEvent = {
      id: tournamentId,
      name: data.name,
      tournamentType: data.tournamentType,
      matchFormat: data.matchFormat,
      eventDate: data.eventDate,
      startTime: data.startTime,
      endTime: data.endTime,
      maxPlayers: data.maxPlayers,
      entryPrice: data.entryPrice,
      location: data.location || selectedCourts[0]?.location || myCompany?.address || '',
      description: data.description,
      guidelines: data.guidelines,
      posterImageUrl: data.posterImageUrl,
      rulesPosterUrls: data.rulesPosterUrls,
      courtIds: data.courtIds,
      courtNames: selectedCourts.map((c) => c.name),
      gcashAccountId: data.gcashAccountId,
      gcashName: selectedAcc?.gcashName || globalGcashNameSetting,
      gcashNumber: selectedAcc?.gcashNumber || globalGcashNumberSetting,
      gcashQrCode: selectedAcc?.gcashQrCode || globalGcashQrSetting || undefined,
      isDupr: data.isDupr,
      status: data.status,
      companyId: targetScopedCompany?.id || myCompany?.id || (user as any)?.companyId || editingTournament?.companyId,
      companyName: targetScopedCompany?.name || myCompany?.name || (user as any)?.companyName || editingTournament?.companyName,
      companyLogoUrl: targetScopedCompany?.logoUrl || myCompany?.logoUrl || editingTournament?.companyLogoUrl,
      createdByUid: editingTournament?.createdByUid || currentUserUid,
      createdByEmail: editingTournament?.createdByEmail || currentUserEmail,
      createdAt: editingTournament?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      if (isFirebaseConfigured && db) {
        const cleanPayload = Object.fromEntries(Object.entries(payload).filter(([_, v]) => v !== undefined));
        await setDoc(doc(db, 'tournaments', tournamentId), cleanPayload, { merge: true });
      }
      setTournaments((prev) => {
        const exists = prev.some((t) => t.id === tournamentId);
        const next = exists ? prev.map((t) => (t.id === tournamentId ? payload : t)) : [payload, ...prev];
        try { localStorage.setItem('picklepoint_tournaments', JSON.stringify(next)); } catch (e) {}
        return next;
      });
      if (selectedTournamentForDetails && selectedTournamentForDetails.id === tournamentId) {
        setSelectedTournamentForDetails(payload);
      }
      setTournamentFormOpen(false);
      setEditingTournament(null);
      setDuplicateTournamentTemplate(null);
    } catch (err) {
      console.error('Failed to save tournament:', err);
      showModalAlert('Save Failed', 'Failed to save tournament: ' + (err as Error).message, 'error');
    } finally {
      setIsSubmittingTournament(false);
    }
  };

  const handleToggleTournamentStatus = async (tournament: TournamentEvent) => {
    if (isSuperAdmin) return;
    const nextStatus: 'draft' | 'active' = tournament.status === 'draft' ? 'active' : 'draft';
    const updated: TournamentEvent = { ...tournament, status: nextStatus, updatedAt: new Date().toISOString() };
    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'tournaments', tournament.id), { status: nextStatus, updatedAt: updated.updatedAt }, { merge: true });
      }
      setTournaments((prev) => {
        const next = prev.map((t) => (t.id === tournament.id ? updated : t));
        try { localStorage.setItem('picklepoint_tournaments', JSON.stringify(next)); } catch (e) {}
        return next;
      });
      if (selectedTournamentForDetails && selectedTournamentForDetails.id === tournament.id) {
        setSelectedTournamentForDetails(updated);
      }
    } catch (err) {
      console.error('Failed to toggle tournament status:', err);
    }
  };

  const handleCopyTournamentShareLink = (tournamentId: string) => {
    const shareUrl = `${window.location.origin}/?tournamentId=${encodeURIComponent(tournamentId)}`;
    try { navigator.clipboard?.writeText(shareUrl); } catch (e) {}
  };

  const handleUpdateTournamentRosterEntry = async (updatedReg: TournamentRegistration) => {
    const cleanParticipant = (p: TournamentRegistration['primaryPlayer']) => ({
      name: p.name.trim(),
      email: p.email.trim().toLowerCase(),
      phone: p.phone.trim(),
      ...(p.duprId?.trim() ? { duprId: p.duprId.trim() } : {}),
      isRegisteredUser: p.isRegisteredUser,
      emailVerified: p.emailVerified,
      ...(!p.emailVerified && p.verificationToken ? { verificationToken: p.verificationToken } : {}),
    });

    const payload: TournamentRegistration = {
      ...updatedReg,
      primaryPlayer: cleanParticipant(updatedReg.primaryPlayer),
      ...(updatedReg.partnerPlayer ? { partnerPlayer: cleanParticipant(updatedReg.partnerPlayer) } : {}),
    };

    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'tournament_registrations', payload.id), payload, { merge: true });
    }

    setTournamentRegistrations((prev) => {
      const next = prev.map((r) => (r.id === payload.id ? payload : r));
      try { localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const handleDeleteTournamentRosterEntry = async (reg: TournamentRegistration) => {
    if (isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'tournament_registrations', reg.id));
    }

    setTournamentRegistrations((prev) => {
      const next = prev.filter((r) => r.id !== reg.id);
      try { localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(next)); } catch {}
      return next;
    });

    setBookings((prev) => prev.filter((b) => b.id !== reg.id && b.bookingReference !== reg.id));
  };

  const handleCreateTournamentRosterEntry = async (newReg: TournamentRegistration) => {
    const cleanParticipant = (p: TournamentRegistration['primaryPlayer']) => ({
      name: p.name.trim(),
      email: p.email.trim().toLowerCase(),
      phone: p.phone.trim(),
      ...(p.duprId?.trim() ? { duprId: p.duprId.trim() } : {}),
      isRegisteredUser: p.isRegisteredUser,
      emailVerified: p.emailVerified,
      ...(!p.emailVerified && p.verificationToken ? { verificationToken: p.verificationToken } : {}),
    });

    const payload: TournamentRegistration = {
      ...newReg,
      primaryPlayer: cleanParticipant(newReg.primaryPlayer),
      ...(newReg.partnerPlayer ? { partnerPlayer: cleanParticipant(newReg.partnerPlayer) } : {}),
    };

    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'tournament_registrations', payload.id), payload);
    }

    setTournamentRegistrations((prev) => {
      const next = [payload, ...prev.filter((r) => r.id !== payload.id)];
      try { localStorage.setItem('picklepoint_tournament_registrations', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  // 2b. Scoped Match Matrix Events (includes both dedicated match matrices & open play events for this company)
  const effectiveAdminMatrixEvents = openPlayEvents.filter((ev) => {
    return isEventInTargetCompany(ev);
  });

  // 2c. Scoped Open Play Registrations (deduplicated by registration id)
  const effectiveAdminOpenPlayRegistrations = useMemo(() => {
    const uniqueRegs = deduplicateById(openPlayRegistrations);
    if (isSuperAdmin && !targetScopedCompany) return uniqueRegs;
    if (!targetScopedCompany) return [];
    const scopedEventIds = new Set(effectiveAdminMatrixEvents.map((e) => e.id));
    return uniqueRegs.filter((r) => {
      if (r.eventId && scopedEventIds.has(r.eventId)) return true;
      const regCompId = (r as any).companyId;
      if (regCompId && regCompId === targetScopedCompany.id) return true;
      return false;
    });
  }, [openPlayRegistrations, isSuperAdmin, targetScopedCompany, effectiveAdminMatrixEvents]);

  // Helper to check if a booking or checkout belongs to targetScopedCompany
  const isBookingInTargetCompany = (b: Booking) =>
    checkBookingInTargetCompany(b, {
      isSuperAdmin,
      targetScopedCompany,
      effectiveAdminCourtIds,
      effectiveAdminCourts,
      effectiveAdminMatrixEvents,
      currentUserEmail,
      currentUserUid,
    });

  // 3. Scoped Bookings & Checkouts (including any standalone openplay_registrations not yet in bookings)
  const effectiveAdminBookings = useMemo(() => {
    const filteredBookings = bookings.filter(isBookingInTargetCompany);
    const existingIds = new Set<string>();
    filteredBookings.forEach((b) => {
      if (b.id) existingIds.add(b.id);
      if (b.bookingReference) existingIds.add(b.bookingReference);
      if (b.bookingId) existingIds.add(b.bookingId);
      if ((b as any).firestoreDocId) existingIds.add((b as any).firestoreDocId);
    });

    const synthesizedFromRegs: Booking[] = [];
    effectiveAdminOpenPlayRegistrations.forEach((r) => {
      if (!r || !r.id || r.status === 'waitlisted' || r.paymentStatus === 'waitlisted') return;
      const regRef = (r as any).bookingReference || r.id;
      if (existingIds.has(r.id) || existingIds.has(regRef)) return;

      const matchedEv = openPlayEvents.find((e) => e.id === r.eventId);
      const feePerPlayer = (r as any).registrationFee ?? matchedEv?.registrationFee ?? 0;
      const spots = r.playerCount || 1;
      const totalCost = (r as any).totalCost ?? (feePerPlayer * spots);
      const resolvedPayStatus = (r.paymentStatus as any) || (r.status === 'approved' ? 'paid' : 'pending_verification');
      const resolvedBookStatus = (r.status === 'approved' ? 'approved' : r.status === 'cancelled' ? 'cancelled' : 'pending') as Booking['status'];

      synthesizedFromRegs.push({
        id: r.id,
        bookingId: regRef,
        bookingReference: regRef,
        type: 'open_play',
        openPlayEventId: r.eventId,
        openPlayTitle: r.eventTitle || matchedEv?.title || 'Open Play Session',
        courtId: r.eventId,
        courtName: r.eventTitle || matchedEv?.title || 'Open Play Session',
        companyId: (r as any).companyId || matchedEv?.companyId || targetScopedCompany?.id || '',
        ownerCompanyName: (r as any).companyName || (r as any).ownerCompanyName || matchedEv?.companyName || targetScopedCompany?.name || '',
        date: (r as any).eventDate || (r as any).date || matchedEv?.eventDate || '',
        slots: (r as any).slots || (matchedEv ? [`${matchedEv.startTime} - ${matchedEv.endTime}`] : []),
        totalCost,
        status: resolvedBookStatus,
        paymentMethod: (r as any).paymentMethod || 'gcash',
        paymentStatus: resolvedPayStatus,
        gcashReferenceNumber: r.gcashReferenceNumber || '',
        receiptImageUrl: r.receiptImageUrl || '',
        userName: r.playerName || (r as any).userName || 'Player',
        userEmail: r.playerEmail || (r as any).userEmail || '',
        userPhone: r.playerPhone || (r as any).userPhone || '',
        duprId: r.duprId || '',
        playerCount: spots,
        guestCount: r.guestCount || (r.guests?.length || 0),
        guests: r.guests || [],
        guestNames: r.guestNames || [],
        guestEmails: r.guestEmails || [],
        user: {
          name: r.playerName || (r as any).userName || 'Player',
          email: r.playerEmail || (r as any).userEmail || '',
          phone: r.playerPhone || (r as any).userPhone || '',
          uid: r.playerUid || (r as any).userId || '',
        },
        createdAt: r.createdAt || new Date().toISOString(),
      } as Booking);
      existingIds.add(r.id);
    });

    effectiveAdminTournamentRegistrations.forEach((r) => {
      if (!r || !r.id || existingIds.has(r.id)) return;
      const matchedTournament = effectiveAdminTournaments.find((t) => t.id === r.tournamentId);
      const resolvedPayStatus =
        r.paymentStatus === 'paid'
          ? 'paid'
          : r.paymentStatus === 'rejected'
          ? 'failed'
          : 'pending_verification';
      const resolvedBookStatus: Booking['status'] =
        r.status === 'confirmed' ? 'approved' : r.status === 'cancelled' ? 'cancelled' : 'pending';

      const partnerGuests = r.partnerPlayer
        ? [
            {
              name: `${r.partnerPlayer.name} (Partner)`,
              email: r.partnerPlayer.email,
              phone: r.partnerPlayer.phone,
              duprId: r.partnerPlayer.duprId,
              emailVerified: r.partnerPlayer.emailVerified,
            },
          ]
        : [];

      synthesizedFromRegs.push({
        id: r.id,
        bookingId: r.id,
        bookingReference: r.id,
        type: 'tournament',
        tournamentId: r.tournamentId,
        tournamentName: r.tournamentName || matchedTournament?.name || 'Tournament',
        primaryEmailVerified: r.primaryPlayer?.emailVerified,
        courtId: r.tournamentId,
        courtName: r.tournamentName || matchedTournament?.name || 'Tournament',
        companyId: r.companyId || matchedTournament?.companyId || targetScopedCompany?.id || '',
        ownerCompanyName:
          r.companyName || matchedTournament?.companyName || targetScopedCompany?.name || '',
        date: matchedTournament?.eventDate || '',
        slots: matchedTournament
          ? [`${matchedTournament.startTime} - ${matchedTournament.endTime}`]
          : [],
        totalCost: r.totalAmount ?? 0,
        status: resolvedBookStatus,
        paymentMethod: r.paymentMethod || 'gcash',
        paymentStatus: resolvedPayStatus as any,
        gcashReferenceNumber: r.gcashReferenceNumber || '',
        receiptImageUrl: r.receiptImageUrl || '',
        userName: r.primaryPlayer?.name || 'Player',
        userEmail: r.primaryPlayer?.email || '',
        userPhone: r.primaryPlayer?.phone || '',
        duprId: r.primaryPlayer?.duprId || '',
        playerCount: r.totalPlayers || (r.partnerPlayer ? 2 : 1),
        guestCount: partnerGuests.length,
        guests: partnerGuests as any,
        user: {
          name: r.primaryPlayer?.name || 'Player',
          email: r.primaryPlayer?.email || '',
          phone: r.primaryPlayer?.phone || '',
          uid: r.userId || '',
        },
        createdAt: r.createdAt || new Date().toISOString(),
      } as Booking);
      existingIds.add(r.id);
    });

    return [...filteredBookings, ...synthesizedFromRegs].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [
    bookings,
    effectiveAdminOpenPlayRegistrations,
    effectiveAdminTournamentRegistrations,
    effectiveAdminTournaments,
    openPlayEvents,
    isSuperAdmin,
    targetScopedCompany,
    effectiveAdminCourtIds,
    effectiveAdminMatrixEvents,
    effectiveAdminCourts,
    currentUserEmail,
    currentUserUid,
  ]);

  // 3b. Scoped Booking Metrics & Filtered List
  const effectiveApprovedBookings = effectiveAdminBookings.filter((b) => b.status === 'approved');
  const effectivePendingBookings = effectiveAdminBookings.filter((b) => b.status === 'pending');
  const effectiveTotalRevenue = effectiveApprovedBookings.reduce((sum, b) => sum + (b.totalCost || 0), 0);
  const pendingVerificationCount = effectiveAdminBookings.filter(
    (b) => b.paymentStatus === 'pending_verification' || b.paymentStatus === 'pending' || b.status === 'pending'
  ).length;
  const effectiveFilteredBookings = effectiveAdminBookings.filter((b) => {
    const matchesSearch =
      (b.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
      (b.user?.email?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
      (b.date?.includes(searchQuery) ?? false);

    const matchesStatus = statusFilter === 'all' ? true : b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // 3c. Scoped Checkouts
  const effectiveAdminCheckouts = effectiveAdminBookings.filter(
    (b) => b.paymentMethod !== undefined && b.paymentMethod !== ''
  );
  const effectiveAdminFilteredCheckouts = effectiveAdminCheckouts.filter((b) => {
    const matchesSearch =
      b.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.user?.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.userName && b.userName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (b.userEmail && b.userEmail.toLowerCase().includes(searchQuery.toLowerCase())) ||
      b.gcashReferenceNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.bookingReference?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.courtName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.openPlayTitle && b.openPlayTitle.toLowerCase().includes(searchQuery.toLowerCase()));

    const isOpenPlay = b.type === 'openplay' || b.type === 'open_play' || !!b.openPlayEventId || !!(b as any).isOpenPlay;
    const isTournament = b.type === 'tournament' || !!(b as any).tournamentId;
    const matchesCategory =
      checkoutCategoryFilter === 'all'
        ? true
        : checkoutCategoryFilter === 'openplay'
        ? isOpenPlay
        : checkoutCategoryFilter === 'tournament'
        ? isTournament
        : !isOpenPlay && !isTournament;

    const isPending = b.paymentStatus === 'pending_verification' || b.paymentStatus === 'pending' || b.status === 'pending';
    const isPaid = !isPending && (b.paymentStatus === 'paid' || b.paymentStatus === 'completed' || b.status === 'approved');

    const matchesStatus =
      checkoutStatusFilter === 'all'
        ? true
        : checkoutStatusFilter === 'pending'
        ? isPending
        : checkoutStatusFilter === 'paid'
        ? isPaid
        : (b.paymentStatus === 'refunded' || b.paymentStatus === 'cancelled_no_refund' || b.paymentStatus === 'failed' || b.paymentStatus === 'rebooking_credit' || b.status === 'cancelled');

    return matchesSearch && matchesCategory && matchesStatus;
  });

  // 4. Scoped Vouchers (Company-specific + Truly Global)
  const effectiveAdminVouchers = vouchers.filter((v) => {
    if (isSuperAdmin && !targetScopedCompany) return true;
    if (!targetScopedCompany) return false;
    if (v.companyId && v.companyId === targetScopedCompany.id) return true;
    if (v.companyName && targetScopedCompany.name && v.companyName.toLowerCase() === targetScopedCompany.name.toLowerCase()) return true;
    // Only truly global vouchers with NO companyId and NO companyName set
    if (!v.companyId && !v.companyName) return true;
    return false;
  });

  // 5. Scoped Short Links (Matching companyId, creator email, or venue URL path)
  const effectiveAdminShortLinks = shortLinks.filter((link) => {
    if (isSuperAdmin && !targetScopedCompany) return true;
    if (!targetScopedCompany) return false;
    if ((link as any).companyId === targetScopedCompany.id) return true;
    if ((link as any).companyName && targetScopedCompany.name && (link as any).companyName.toLowerCase() === targetScopedCompany.name.toLowerCase()) return true;
    if (link.createdByEmail && targetScopedCompany.clientAdminEmail && link.createdByEmail.toLowerCase() === targetScopedCompany.clientAdminEmail.toLowerCase()) return true;
    const compNameSlug = targetScopedCompany.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (link.originalUrl && (link.originalUrl.includes(targetScopedCompany.id) || (compNameSlug && link.originalUrl.toLowerCase().includes(compNameSlug)))) return true;
    return false;
  });

  // Helper to verify if a staff member belongs to the active scoped company or current admin
  const isStaffMemberInTargetCompany = (u: UserAccount) => {
    const isStaff = u.role === 'client_admin' || u.role === 'manager' || u.role === 'editor';
    if (!isStaff) return false;

    // Super Admin with "All Companies" filter sees all staff
    if (isSuperAdmin && !targetScopedCompany) return true;

    const compId = targetScopedCompany?.id || myCompany?.id || (user as any)?.companyId;
    const adminEmailLower = (
      targetScopedCompany?.clientAdminEmail ||
      currentUserEmail ||
      myCompany?.clientAdminEmail ||
      ''
    ).trim().toLowerCase();
    const compNameLower = (
      targetScopedCompany?.name ||
      myCompany?.name ||
      effectiveOrgName ||
      ''
    ).trim().toLowerCase();

    // 1. Direct Inviter match (staff invited by this Client Admin / facility owner)
    if (u.invitedBy && adminEmailLower && u.invitedBy.trim().toLowerCase() === adminEmailLower) return true;

    // 2. Client Admin self-match
    if (u.email && adminEmailLower && u.email.trim().toLowerCase() === adminEmailLower) return true;

    // 3. Explicit Company ID match
    if (compId && u.companyId && u.companyId === compId) return true;

    // 4. Company Name match (case-insensitive)
    if (compNameLower && u.companyName && u.companyName.trim().toLowerCase() === compNameLower) return true;

    return false;
  };

  // 6. Scoped Users (facility staff + players who booked courts, joined Open Play, or registered in Tournaments for this company)
  const effectiveAdminUsers = useMemo(
    () =>
      buildCompanyScopedUsers({
        users: filteredUsers,
        isSuperAdmin,
        targetScopedCompany,
        isStaffMember: isStaffMemberInTargetCompany,
        bookings: effectiveAdminBookings,
        openPlayRegistrations: effectiveAdminOpenPlayRegistrations as any[],
        tournamentRegistrations: effectiveAdminTournamentRegistrations,
      }),
    [
      filteredUsers,
      isSuperAdmin,
      targetScopedCompany,
      effectiveAdminBookings,
      effectiveAdminOpenPlayRegistrations,
      effectiveAdminTournamentRegistrations,
    ]
  );

  const validAdminCompanies = companies.filter((c) => !isGenericStubComp(c));

  return (
    <div className="min-h-screen bg-dark-bg text-slate-100 flex flex-col font-sans relative overflow-hidden">
      {/* Background Decorative Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-brand-emerald/5 blur-[120px] rounded-full pointer-events-none -z-10"></div>
      <div className="absolute bottom-[10%] right-[-10%] w-[50%] h-[50%] bg-brand-lime/5 blur-[120px] rounded-full pointer-events-none -z-10"></div>

      {/* Desktop & Mobile Sidebar */}
      <AdminSidebar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        isSuperAdmin={isSuperAdmin}
        companies={validAdminCompanies}
        selectedCompanyFilter={selectedSuperAdminCompanyId}
        onSelectCompanyFilter={setSelectedSuperAdminCompanyId}
        courtsSubTab={courtsSubTab}
        setCourtsSubTab={setCourtsSubTab}
        bookingsSubTab={bookingsSubTab}
        setBookingsSubTab={setBookingsSubTab}
        settingsSubTab={settingsSubTab}
        setSettingsSubTab={setSettingsSubTab}
        settingsSubMenuOpen={settingsSubMenuOpen}
        setSettingsSubMenuOpen={setSettingsSubMenuOpen}
        integrationsSubTab={integrationsSubTab}
        setIntegrationsSubTab={setIntegrationsSubTab}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        setView={setView}
        user={user}
        currentCompany={currentCompany}
        onLogout={onLogout}
        onOpenSupportModal={() => setIsSupportModalOpen(true)}
        onOpenClientTicketsModal={() => setIsClientTicketsModalOpen(true)}
        courtsCount={effectiveAdminCourts.length}
        bookingsCount={effectiveAdminBookings.length}
        pendingBookingsCount={effectiveAdminBookings.filter(b => b.status === 'pending').length}
        companiesCount={companies.length}
        pendingCompaniesCount={(() => {
          const pendingCompCount = companies.filter((c) => c.status === 'pending').length;
          let pendingLeadsCount = 0;
          try {
            const rawLeads = localStorage.getItem('picklepoint_venue_leads');
            if (rawLeads) {
              const parsed = JSON.parse(rawLeads);
              if (Array.isArray(parsed)) {
                pendingLeadsCount = parsed.filter((l: any) => l.status !== 'invited').length;
              }
            }
          } catch (e) {}
          return pendingCompCount + pendingLeadsCount;
        })()}
        pendingVerificationCount={pendingVerificationCount}
        openPlayCount={effectiveAdminOpenPlayEvents.length}
        tournamentsCount={effectiveAdminTournaments.length}
        personalAccountsCount={personalAccounts.length}
        bookingLeadTimeMinutes={bookingLeadTimeMinutes}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto h-screen md:ml-[260px]">
        <AdminHeader
          user={user}
          activeTab={activeTab}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
          onLogout={onLogout}
          isSuperAdmin={isSuperAdmin}
        />

        {/* Main Content Container */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full pb-24 text-left">
          {/* Top Title Banner */}
          <div className="mb-8">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">
                  {activeTab === 'dashboard'
                    ? 'Analytics & Overview'
                    : activeTab === 'bookings' 
                    ? 'Reservations Management' 
                    : activeTab === 'courts' 
                    ? 'Courts Management' 
                    : activeTab === 'users' 
                    ? 'Registered Users' 
                    : activeTab === 'companies'
                    ? 'Company & Client Management'
                    : activeTab === 'checkouts'
                    ? 'Checkouts & Payments'
                    : activeTab === 'team'
                    ? 'Team & Staff Management'
                    : activeTab === 'openplay'
                    ? 'Open Play Management'
                    : activeTab === 'tournaments'
                    ? 'Tournaments Management'
                    : activeTab === 'match_matrix'
                    ? 'Match Matrix Orchestrator'
                    : activeTab === 'policies'
                    ? 'Court Policies & Guidelines'
                    : activeTab === 'vouchers'
                    ? 'Discounts & Vouchers'
                    : activeTab === 'service_fee'
                    ? 'Service Fee Configuration'
                    : activeTab === 'shortener'
                    ? 'Short URL Link Generator'
                    : activeTab === 'support'
                    ? 'Technical Support & Helpdesk'
                    : activeTab === 'image_converter'
                    ? 'WebP Image Converter'
                    : activeTab === 'integrations'
                    ? 'External API & System Integrations'
                    : 'Facility Operations & Settings'}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {activeTab === 'dashboard'
                    ? 'Real-time financial metrics, court revenue leaderboards, peak-hour distributions, and category breakdowns.'
                    : activeTab === 'team'
                    ? 'Invite and manage your facility managers, staff editors, and administrative permissions.'
                    : activeTab === 'integrations'
                    ? 'Configure credentials, API environments, and automated synchronizations for external sports systems like DUPR.'
                    : activeTab === 'support'
                    ? 'Inspect, manage, and resolve support ticket concerns submitted by Client Administrators & Facility Managers.'
                    : activeTab === 'image_converter'
                    ? 'Convert camera RAW photos (DNG), WEBP, and high-res images to web-optimized formats right in your browser.'
                    : activeTab === 'service_fee'
                    ? 'Configure global convenience & service fee per checkout, inspect fee earnings, and view revenue breakdown.'
                    : activeTab === 'openplay'
                    ? 'Create Open Play sessions, collect GCash entry fees, manage player rosters, and share direct event links.'
                    : activeTab === 'tournaments'
                    ? 'Create Mini Tournaments or Club Tournaments, configure Singles/Doubles & DUPR rules, and manage entries.'
                    : activeTab === 'match_matrix'
                    ? 'Configure tournament match boards, set court capacities, and pull player rosters from Open Play sessions.'
                    : activeTab === 'policies'
                    ? 'Configure court rules, cancellation policies, weather terms, and venue guidelines.'
                    : activeTab === 'vouchers'
                    ? 'Create and manage promotional discount vouchers for court bookings.'
                    : activeTab === 'settings'
                    ? 'Configure centralized GCash QR code, Account Name, and Phone Number for venue payments.'
                    : activeTab === 'checkouts'
                    ? 'Inspect reference numbers, review uploaded receipts, and approve or reject user bookings.'
                    : activeTab === 'companies'
                    ? 'Manage corporate pickleball clients, venue companies, and assign client admin managers.'
                    : isSuperAdmin 
                    ? 'Manage reservations, view reports, assign roles, and monitor PicklePoint system status.'
                    : 'Manage your pickleball courts, view reservations, and track business reports.'}
                </p>
              </div>
            </div>

            {/* Organization Identifier Badge - hidden on companies management tab */}
            {activeTab !== 'companies' && (
              !isSuperAdmin && effectiveOrgName ? (
                <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-xs text-slate-200 shadow-sm animate-fade-in">
                  <Building2 className="w-4 h-4 text-brand-lime flex-shrink-0" />
                  <span>
                    <strong className="text-brand-lime font-extrabold text-xs">{effectiveOrgName}</strong>
                    {effectiveOrgShortLocation && <span className="text-slate-400 font-normal text-xs"> — {effectiveOrgShortLocation}</span>}
                  </span>
                </div>
              ) : isSuperAdmin ? (
                <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-brand-emerald/10 border border-brand-emerald/30 text-xs text-slate-200 shadow-sm animate-fade-in">
                  <Shield className="w-4 h-4 text-brand-emerald flex-shrink-0" />
                  <span>
                    Role: <strong className="text-brand-emerald font-extrabold text-xs">Super Admin (All Organizations)</strong>
                  </span>
                </div>
              ) : !isSuperAdmin ? (
                <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-yellow-500/10 border border-yellow-500/30 text-xs text-yellow-300 shadow-sm animate-fade-in">
                  <Building2 className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                  <span>
                    Organization: <strong className="text-yellow-400 font-extrabold text-xs">Pending Organization Assignment</strong>
                  </span>
                </div>
              ) : null
            )}
          </div>

          {/* SUBSCRIPTION EXPIRED LOCKOUT BANNER */}
          {!isSuperAdmin && (isSubscriptionExpired(currentCompany) || isSubscriptionExpired(user as any)) && (
            <div className="mb-8 p-5 rounded-2xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs sm:text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xl animate-fade-in">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-rose-400 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-black text-white text-sm">Facility Subscription / Trial Access Expired</h4>
                  <p className="text-xs text-rose-300 mt-0.5 leading-relaxed">
                    Your platform access for <strong>{effectiveOrgName || 'Facility'}</strong> has expired. Administrative write actions are currently locked until your licensing plan is renewed. Contact the Super Admin to extend your trial or upgrade to a full license.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSupportModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-extrabold text-xs transition-all flex items-center gap-1.5 cursor-pointer flex-shrink-0 shadow-lg shadow-rose-500/20"
              >
                <MailPlus className="w-4 h-4" />
                <span>Contact Super Admin</span>
              </button>
            </div>
          )}

          {/* Subcomponents Rendering */}
          {activeTab === 'dashboard' && (
            <AdminDashboardTab
              bookings={effectiveAdminBookings}
              courts={effectiveAdminCourts}
              users={effectiveAdminUsers}
              openPlayEvents={effectiveAdminOpenPlayEvents}
              onNavigateTab={(tab) => setActiveTab(tab as AdminTab)}
              userPermissions={getUserEffectivePermissions(user as any)}
            />
          )}

          {activeTab === 'bookings' && (
            <AdminBookingsTab
              key={bookingsResetKey}
              bookingsSubTab={bookingsSubTab}
              setBookingsSubTab={setBookingsSubTab}
              bookings={effectiveAdminBookings}
              filteredBookings={effectiveFilteredBookings}
              totalRevenue={effectiveTotalRevenue}
              pendingBookings={effectivePendingBookings}
              bookingSearch={searchQuery}
              setBookingSearch={setSearchQuery}
              bookingStatusFilter={statusFilter}
              setBookingStatusFilter={setStatusFilter}
              actionLoading={actionLoading}
              onApproveBooking={(id) => {
                if (isSuperAdmin) {
                  alert('Super Admins have view-only monitoring access and cannot approve reservations.');
                  return;
                }
                handleUpdateStatus(id, 'approved');
              }}
              onOpenCancelModal={(b) => {
                if (isSuperAdmin) {
                  alert('Super Admins have view-only monitoring access and cannot cancel reservations.');
                  return;
                }
                handlePromptCancelBooking(b);
              }}
              onViewReceipt={(b) => setReceiptLightboxImage(b.receiptImageUrl || null)}
              onDeleteBooking={(id) => {
                if (isSuperAdmin) {
                  alert('Super Admins have view-only monitoring access and cannot delete reservations.');
                  return;
                }
                const b = bookings.find(x => x.id === id);
                if (b) handleOpenDeleteBooking(b);
              }}
              courts={effectiveAdminCourts}
              myCompany={targetSuperAdminComp || myCompany}
              companies={companies}
              openPlayEvents={effectiveAdminOpenPlayEvents}
              users={users}
              userPermissions={getUserEffectivePermissions(user as any)}
              isSuperAdmin={isSuperAdmin}
              selectedCompanyFilter={selectedSuperAdminCompanyId}
              onSelectCompanyFilter={setSelectedSuperAdminCompanyId}
              currentAdminEmail={user?.email || currentUserEmail}
              currentAdminName={user?.name || adminDisplayName || 'Admin'}
              onOpenManualBookingModal={isSuperAdmin ? undefined : handleOpenManualBookingWithParams}
              onUpdateManualBooking={isSuperAdmin ? undefined : handleUpdateManualBookingDetails}
              onRefundBooking={(booking) => {
                if (isSuperAdmin) {
                  alert('Super Admins have view-only monitoring access and cannot refund reservations.');
                  return;
                }
                setRefundModalBooking(booking);
                setCancellationResolutionMode(booking.refundRequested ? 'voucher' : 'refund');
                setRefundAmountInput(booking.totalCost.toString());
                setRefundReasonInput(booking.refundRequestReason ? `Player Requested: ${booking.refundRequestReason}` : '');
                setRefundReceiptFile(null);
                setRefundReceiptBase64('');
                setRefundReceiptName('');
                setRefundError(null);
              }}
            />
          )}

          {activeTab === 'courts' && (
            <AdminCourtsTab
              key={courtsResetKey}
              courts={effectiveAdminCourts}
              bookings={effectiveAdminBookings}
              openPlayEvents={effectiveAdminOpenPlayEvents}
              myCompany={targetSuperAdminComp || currentCompany}
              companies={companies}
              users={users}
              isSuperAdmin={isSuperAdmin}
              selectedCompanyFilter={selectedSuperAdminCompanyId}
              onSelectCompanyFilter={setSelectedSuperAdminCompanyId}
              courtsSubTab={courtsSubTab}
              manualBookingInitialParams={manualBookingInitialParams}
              onSaveManualBooking={handleCreateManualBooking}
              isSubmittingManualBooking={isSubmittingManualBooking}
              onOpenCreateCourtModal={handleOpenCreateCourt}
              onOpenEditCourtModal={isSuperAdmin ? undefined : handleOpenEditCourt}
              onDeleteCourt={isSuperAdmin ? undefined : ((id) => { const c = courts.find(x => x.id === id); if (c) handleOpenDeleteCourt(c); })}
              onTogglePublishCourt={isSuperAdmin ? undefined : ((courtId) => { const c = courts.find(x => x.id === courtId); if (c) handleTogglePublishCourt(c); })}
              onOpenManualBookingModal={isSuperAdmin ? undefined : () => handleOpenManualBookingWithParams()}
              gcashAccounts={personalAccounts}
              userPermissions={getUserEffectivePermissions(user as any)}
            />
          )}

          {activeTab === 'companies' && isSuperAdmin && (
            <AdminCompaniesTab
              key={companiesResetKey}
              companies={validAdminCompanies}
              courts={courts}
              users={users}
              companiesSubTab={companiesSubTab}
              onOpenInviteModal={(comp: any) => {
                setInviteModalOpen(true);
                if (comp) {
                  setSelectedInviteLeadId(comp.id || comp.leadId || null);
                  setInviteEmailInput(comp.clientAdminEmail || comp.email || '');
                  setInviteNameInput(comp.fullName || comp.contactPerson || '');
                  setInviteCompanyNameInput(comp.facilityName || comp.name || '');
                } else {
                  setSelectedInviteLeadId(null);
                }
              }}
              onApproveCompany={(id) => handleQuickUpdateCompanyStatus(id, 'active')}
              onRejectCompany={(id) => handleQuickUpdateCompanyStatus(id, 'inactive')}
              onDeleteCompany={(id) => handleDeleteCompany(id)}
              onUpdateCompanySubscription={handleUpdateCompanySubscription}
            />
          )}

          {activeTab === 'checkouts' && (
            <AdminCheckoutsTab
              key={checkoutsResetKey}
              users={users}
              courts={effectiveAdminCourts}
              companies={companies}
              isSuperAdmin={isSuperAdmin}
              openPlayEvents={effectiveAdminOpenPlayEvents}
              checkouts={effectiveAdminCheckouts}
              filteredCheckouts={effectiveAdminFilteredCheckouts}
              checkoutCategoryFilter={checkoutCategoryFilter}
              setCheckoutCategoryFilter={setCheckoutCategoryFilter}
              checkoutStatusFilter={checkoutStatusFilter}
              setCheckoutStatusFilter={setCheckoutStatusFilter}
              actionLoading={actionLoading}
              userPermissions={getUserEffectivePermissions(user as any)}
              currentAdminEmail={user?.email || currentUserEmail}
              currentAdminName={user?.name || adminDisplayName || 'Admin'}
              onUpdateManualBooking={isSuperAdmin ? undefined : handleUpdateManualBookingDetails}
              onApproveBooking={(booking) => {
                if (isSuperAdmin) {
                  alert('Super Admins have view-only monitoring access and cannot approve checkouts.');
                  return;
                }
                setApproveCheckoutModalBooking(booking);
                setApproveGcashRef(booking.gcashReferenceNumber || '');
                setApproveReceiptBase64(booking.receiptImageUrl || (booking as any).receiptUrl || (booking as any).paymentReceiptUrl || '');
                setApprovePaymentNotes('');
                setApproveError(null);
              }}
              onRejectBooking={(booking) => {
                if (isSuperAdmin) {
                  alert('Super Admins have view-only monitoring access and cannot reject checkouts.');
                  return;
                }
                setRejectCheckoutModalBooking(booking);
                setRejectReasonOption('invalid_ref');
                setRejectCustomReason('');
                setRejectSendEmail(true);
              }}
              onRefundBooking={(booking, initialMode) => {
                if (isSuperAdmin) {
                  alert('Super Admins have view-only monitoring access and cannot refund checkouts.');
                  return;
                }
                setRefundModalBooking(booking);
                setCancellationResolutionMode(initialMode || (booking.refundRequested ? 'voucher' : 'refund'));
                setRefundAmountInput(booking.totalCost.toString());
                setRefundReasonInput(booking.refundRequestReason ? `Player Requested: ${booking.refundRequestReason}` : '');
                setRefundReceiptFile(null);
                setRefundReceiptBase64('');
                setRefundReceiptName('');
                setRefundError(null);
              }}
              onViewReceipt={(receiptUrl) => setReceiptLightboxImage(receiptUrl)}
              onNavigateToBookings={() => setActiveTab('bookings')}
              personalAccounts={personalAccounts}
              globalGcashName={globalGcashNameSetting}
              globalGcashNumber={globalGcashNumberSetting}
              globalGcashQr={globalGcashQrSetting}
              onOpenGcashModal={handleOpenSettingsModal}
              onDeleteGcashAccount={(id: string) => handleDeleteCheckoutSettings('my', id)}
              formatEventDateLong={formatEventDateLong}
              formatDateLabel={formatDateLabel}
              formatTime12h={formatTime12h}
              formatTimestamp={formatTimestamp}
            />
          )}

          {activeTab === 'openplay' && (openPlayFormOpen ? (
            <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 w-full text-left shadow-2xl bg-dark-bg animate-fade-in">
              {/* DEDICATED PAGE HEADER */}
              <div className="pb-4 border-b border-dark-border mb-6">
                <button
                  type="button"
                  onClick={handleCloseOpenPlayForm}
                  className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-brand-lime transition-colors mb-3 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{openPlayFormReturnToDetails ? 'Back to Event Details' : 'Back to Open Play Sessions'}</span>
                </button>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2 truncate">
                      <Trophy className="w-5 h-5 text-brand-lime shrink-0" />
                      <span className="truncate">{editingOpenPlay ? 'Edit Open Play Event' : 'Create Open Play Registration'}</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Configure event details, category, poster image, and choose payment GCash account.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {/* Draft vs Live Switch Toggle */}
                    <div
                      onClick={() => setOpenPlayStatusSetting(prev => prev === 'draft' ? 'active' : 'draft')}
                      className="flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-2xl shadow-inner cursor-pointer select-none hover:border-slate-700 transition-all"
                      title={openPlayStatusSetting === 'draft' ? 'Click to Publish Event Live' : 'Click to Save as Draft (Hidden)'}
                    >
                      <span className={`text-[10px] font-black uppercase tracking-wider ${openPlayStatusSetting === 'draft' ? 'text-amber-400' : 'text-slate-400'}`}>Draft</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setOpenPlayStatusSetting(prev => prev === 'draft' ? 'active' : 'draft'); }}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-all cursor-pointer border ${openPlayStatusSetting === 'active' ? 'bg-brand-lime border-brand-lime shadow-[0_0_10px_rgba(181,245,41,0.3)]' : 'bg-slate-950 border-slate-700'}`}
                      >
                        <span className={`inline-block h-4 w-4 transform rounded-full transition-transform ${openPlayStatusSetting === 'active' ? 'translate-x-6 bg-dark-bg' : 'translate-x-1 bg-amber-400'}`} />
                      </button>
                      <span className={`text-[10px] font-black uppercase tracking-wider ${openPlayStatusSetting === 'active' ? 'text-brand-lime' : 'text-slate-400'}`}>Live</span>
                    </div>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveOpenPlayEvent} className="space-y-5 flex flex-col">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {/* Event Title */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Event Title *</label>
                  <input
                    type="text"
                    required
                    value={openPlayTitle}
                    onChange={(e) => setOpenPlayTitle(e.target.value)}
                    placeholder="e.g. Friday Night Social Open Play"
                    className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-4 py-3 focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* Event Location */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Venue Location / Address</label>
                  <input
                    type="text"
                    value={openPlayLocation}
                    onChange={(e) => setOpenPlayLocation(e.target.value)}
                    placeholder="e.g. 123 Sports Complex, Makati City"
                    className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-4 py-3 focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* DUPR RATING SPECIFICATION RADIO TOGGLE */}
                <div className="space-y-2 md:col-span-2 p-3 sm:p-4 rounded-2xl bg-slate-900/90 border border-dark-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <div>
                      <label className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-brand-lime" /> DUPR Rating Session Status *
                      </label>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Specify whether this Open Play session is registered and rated under DUPR.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 pt-2">
                    {/* Radio Option 1: Regular Open Play */}
                    <div
                      onClick={() => setIsDuprOpenPlay(false)}
                      className={`p-3 sm:p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between select-none ${
                        !isDuprOpenPlay
                          ? 'bg-slate-800/80 border-slate-600 text-white shadow-md'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            🎾 Regular Open Play
                          </span>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${
                            !isDuprOpenPlay ? 'bg-slate-400 border-slate-400 text-slate-950' : 'border-slate-700 bg-slate-900'
                          }`}>
                            {!isDuprOpenPlay && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Casual / Social Open Play. Match scores are played for fun and are not submitted to DUPR.
                        </p>
                      </div>
                    </div>

                    {/* Radio Option 2: DUPR Open Play */}
                    <div
                      onClick={() => setIsDuprOpenPlay(true)}
                      className={`p-3 sm:p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between select-none ${
                        isDuprOpenPlay
                          ? 'bg-amber-500/10 border-amber-500 text-white shadow-lg shadow-amber-500/10'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                            ⚡ DUPR Rated Open Play
                          </span>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${
                            isDuprOpenPlay ? 'bg-amber-500 border-amber-500 text-slate-950' : 'border-slate-700 bg-slate-900'
                          }`}>
                            {isDuprOpenPlay && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Official DUPR session. Matches played will be recorded and submitted to DUPR for player rating calculation.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Court Selection Section (Select 1, Multiple, or All Courts) */}
                <div className="space-y-2 md:col-span-2 p-3 sm:p-4 rounded-2xl bg-slate-900/90 border border-dark-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                    <div>
                      <label className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-brand-lime" /> Assigned Venue Courts *
                      </label>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Select 1 or more courts reserved for this Open Play session (e.g. 2 courts, 3 courts, or all courts).
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                      <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                        openPlayCourtIds.length > 0
                          ? 'bg-brand-lime/10 border-brand-lime/30 text-brand-lime'
                          : 'bg-red-500/10 border-red-500/30 text-red-400'
                      }`}>
                        {openPlayCourtIds.length} of {availableAdminCourts.length} Selected
                      </span>

                      <button
                        type="button"
                        onClick={handleSelectAllOpenPlayCourts}
                        className="text-[11px] text-brand-lime hover:underline font-bold transition-all cursor-pointer"
                      >
                        Select All
                      </button>
                      <span className="text-slate-600 text-xs">|</span>
                      <button
                        type="button"
                        onClick={handleDeselectAllOpenPlayCourts}
                        className="text-[11px] text-slate-400 hover:text-white font-bold transition-all cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {/* Court Selection Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5 pt-1.5">
                    {availableAdminCourts.map((court) => {
                      const isSelected = openPlayCourtIds.includes(court.id);
                      return (
                        <div
                          key={court.id}
                          onClick={() => handleToggleOpenPlayCourt(court.id)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 select-none ${
                            isSelected
                              ? 'bg-brand-lime/10 border-brand-lime text-white shadow-sm shadow-brand-lime/5'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors flex-shrink-0 ${
                              isSelected ? 'bg-brand-lime border-brand-lime text-dark-bg' : 'border-slate-700 bg-slate-900'
                            }`}>
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                            <div className="truncate">
                              <span className={`text-xs font-bold block truncate ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                                {court.name}
                              </span>
                              <span className="text-[10px] text-slate-500 block truncate">
                                {court.type}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {openPlayCourtIds.length === 0 && (
                    <p className="text-[11px] text-red-400 font-bold pt-1">
                      ⚠️ Please select at least 1 court for this Open Play event.
                    </p>
                  )}
                </div>

                {/* Event Date */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Event Date *</label>
                  <input
                    type="date"
                    required
                    value={openPlayDate}
                    onChange={(e) => setOpenPlayDate(e.target.value)}
                    className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-4 py-3 focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* Category */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Category</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpenPlayCategoryOpen(!isOpenPlayCategoryOpen);
                        setIsOpenPlaySkillOpen(false);
                        setIsOpenPlayGcashOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer"
                    >
                      <span className="truncate">
                        {openPlayCategory || 'Open to All'}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isOpenPlayCategoryOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                    </button>

                    {isOpenPlayCategoryOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsOpenPlayCategoryOpen(false)} />
                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                          {['Open to All', 'Beginner', 'Intermediate', 'Advanced', 'Doubles', 'Singles'].map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setOpenPlayCategory(cat as any);
                                setIsOpenPlayCategoryOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all ${
                                openPlayCategory === cat ? 'bg-brand-lime/10 text-brand-lime font-black' : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{cat}</span>
                              {openPlayCategory === cat && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Skill Level */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Skill Level Rating</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpenPlaySkillOpen(!isOpenPlaySkillOpen);
                        setIsOpenPlayCategoryOpen(false);
                        setIsOpenPlayGcashOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer"
                    >
                      <span className="truncate">
                        {openPlaySkillLevel || 'All Skill Levels'}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isOpenPlaySkillOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                    </button>

                    {isOpenPlaySkillOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsOpenPlaySkillOpen(false)} />
                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                          {[
                            'All Skill Levels',
                            '2.0 - 2.5 (Beginner)',
                            '3.0 - 3.5 (Intermediate)',
                            '3.5 - 4.0 (Advanced)',
                            '4.0+ (Competitive / DUPR)'
                          ].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => {
                                setOpenPlaySkillLevel(lvl);
                                setIsOpenPlaySkillOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all ${
                                openPlaySkillLevel === lvl ? 'bg-brand-lime/10 text-brand-lime font-black' : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{lvl}</span>
                              {openPlaySkillLevel === lvl && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Host Contact Phone Number */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                    <span>Host / Organizer Contact Phone Number</span>
                    <span className="text-[10px] text-brand-lime font-normal">Pre-filled from Venue Profile</span>
                  </label>
                  <input
                    type="tel"
                    value={openPlayHostPhone}
                    onChange={(e) => setOpenPlayHostPhone(e.target.value)}
                    placeholder="e.g. +63 917 123 4567"
                    className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-4 py-3 focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* Time Slots */}
                <div className="md:col-span-2 grid grid-cols-2 gap-2.5 sm:gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Start Time</label>
                    <input
                      type="time"
                      value={openPlayStartTime}
                      onChange={(e) => setOpenPlayStartTime(e.target.value)}
                      className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-3.5 sm:px-4 py-2.5 sm:py-3 focus:outline-none focus:border-brand-lime transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">End Time</label>
                    <input
                      type="time"
                      value={openPlayEndTime}
                      onChange={(e) => setOpenPlayEndTime(e.target.value)}
                      className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-3.5 sm:px-4 py-2.5 sm:py-3 focus:outline-none focus:border-brand-lime transition-all"
                    />
                  </div>
                </div>

                {/* 3 COURT ROTATION & PLAY FORMAT RULE OPTIONS */}
                <div className="space-y-2 md:col-span-2 p-3 sm:p-4 rounded-2xl bg-slate-900/90 border border-dark-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <div>
                      <label className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Repeat className="w-3.5 h-3.5 text-brand-lime" /> Paddle Rotation & Court Rules (3 Options) *
                      </label>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Select the court rotation rule for players after each completed match.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-1 lg:grid-cols-3 gap-2.5 sm:gap-3 pt-2">
                    {/* Option 1: Winners Stay */}
                    <div
                      onClick={() => setOpenPlayRotationRule('winners_stay')}
                      className={`p-3 sm:p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between select-none ${
                        openPlayRotationRule === 'winners_stay'
                          ? 'bg-brand-lime/10 border-brand-lime text-white shadow-lg shadow-brand-lime/5'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            👑 Winners Stay (King of Court)
                          </span>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${
                            openPlayRotationRule === 'winners_stay' ? 'bg-brand-lime border-brand-lime text-dark-bg' : 'border-slate-700 bg-slate-900'
                          }`}>
                            {openPlayRotationRule === 'winners_stay' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Winning team stays on court (max 2 consecutive games cap). Losers rotate off into the waiting paddle stack.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-brand-lime uppercase tracking-wider mt-3 block">
                        • Standard Open Play
                      </span>
                    </div>

                    {/* Option 2: All 4 Rotate */}
                    <div
                      onClick={() => setOpenPlayRotationRule('all_4_rotate')}
                      className={`p-3 sm:p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between select-none ${
                        openPlayRotationRule === 'all_4_rotate'
                          ? 'bg-blue-500/10 border-blue-500 text-white shadow-lg shadow-blue-500/5'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            🔄 All 4 Players Rotate Off
                          </span>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${
                            openPlayRotationRule === 'all_4_rotate' ? 'bg-blue-500 border-blue-500 text-white' : 'border-slate-700 bg-slate-900'
                          }`}>
                            {openPlayRotationRule === 'all_4_rotate' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          All 4 players (winners and losers) leave the court after each game, replacing the entire court with the next 4 players in queue.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider mt-3 block">
                        • Full Court Rotation
                      </span>
                    </div>

                    {/* Option 3: Split Winners & Rotate */}
                    <div
                      onClick={() => setOpenPlayRotationRule('split_winners')}
                      className={`p-3 sm:p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between select-none ${
                        openPlayRotationRule === 'split_winners'
                          ? 'bg-purple-500/10 border-purple-500 text-white shadow-lg shadow-purple-500/5'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            🔀 Split Winners & Mix Partners
                          </span>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 ${
                            openPlayRotationRule === 'split_winners' ? 'bg-purple-500 border-purple-500 text-white' : 'border-slate-700 bg-slate-900'
                          }`}>
                            {openPlayRotationRule === 'split_winners' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Winners split up and play as opponents in the next match with incoming new partners from the queue.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider mt-3 block">
                        • Social Mix & Match
                      </span>
                    </div>
                  </div>
                </div>

                {/* RECURRING / LOOPING EVENT SCHEDULE */}
                {!editingOpenPlay && (
                  <div className="md:col-span-2 p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Repeat className="w-4 h-4 text-brand-lime" />
                        <div>
                          <label className="text-xs font-bold text-white uppercase tracking-wider block">
                            Repeat this Event (Recurring Weekly Loop)
                          </label>
                          <span className="text-[10px] text-slate-400">
                            Automatically create scheduled sessions every week (e.g. Every Tuesday, Saturday, or custom days).
                          </span>
                        </div>
                      </div>

                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isRecurringEnabled}
                          onChange={(e) => setIsRecurringEnabled(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-450 after:border-slate-350 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-lime peer-checked:after:bg-dark-bg peer-checked:after:border-brand-lime"></div>
                      </label>
                    </div>

                    {isRecurringEnabled && (
                      <div className="pt-2 border-t border-slate-800/80 space-y-3 animate-fade-in">
                        {/* Days of Week Selector */}
                        <div>
                          <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                            Select Repeat Day(s) of the Week:
                          </label>
                          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                            {[
                              { id: 'monday', label: 'Mon' },
                              { id: 'tuesday', label: 'Tue' },
                              { id: 'wednesday', label: 'Wed' },
                              { id: 'thursday', label: 'Thu' },
                              { id: 'friday', label: 'Fri' },
                              { id: 'saturday', label: 'Sat' },
                              { id: 'sunday', label: 'Sun' },
                            ].map(day => {
                              const isDaySelected = recurringDays.includes(day.id);
                              return (
                                <button
                                  key={day.id}
                                  type="button"
                                  onClick={() => handleToggleRecurringDay(day.id)}
                                  className={`py-2 px-0.5 sm:px-2 text-[10px] sm:text-xs font-black uppercase rounded-lg sm:rounded-xl transition-all cursor-pointer border ${
                                    isDaySelected
                                      ? 'bg-brand-lime text-dark-bg border-brand-lime shadow-sm'
                                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-white'
                                  }`}
                                >
                                  {day.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Recurrence Duration (Weeks) */}
                        <div>
                          <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                            Recurrence Duration:
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              { weeks: 2, label: '2 Weeks' },
                              { weeks: 4, label: '4 Weeks (1 Mo)' },
                              { weeks: 8, label: '8 Weeks (2 Mo)' },
                              { weeks: 12, label: '12 Weeks (3 Mo)' },
                            ].map(preset => (
                              <button
                                key={preset.weeks}
                                type="button"
                                onClick={() => setRecurringWeeksCount(preset.weeks)}
                                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                                  recurringWeeksCount === preset.weeks
                                    ? 'bg-brand-lime/15 border-brand-lime text-brand-lime font-black'
                                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Dynamic Live Preview Box */}
                        {(() => {
                          const previewDates = calculateRecurringDates(openPlayDate, recurringDays, recurringWeeksCount);
                          return (
                            <div className="p-3 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime text-xs font-medium flex items-center gap-2">
                              <CalendarCheck className="w-4 h-4 flex-shrink-0" />
                              <span>
                                <strong>Will generate {previewDates.length} scheduled sessions</strong> ({previewDates.slice(0, 3).join(', ')}{previewDates.length > 3 ? ` + ${previewDates.length - 3} more` : ''})
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* Registration Fee & Capacity (Compact Side-by-Side 2-Cols on Mobile & Desktop) */}
                <div className="md:col-span-2 grid grid-cols-2 gap-2.5 sm:gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider truncate block">Fee (₱ PHP)</label>
                    <input
                      type="number"
                      min={0}
                      value={openPlayFee}
                      onChange={(e) => setOpenPlayFee(Number(e.target.value))}
                      placeholder="250"
                      className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 focus:outline-none focus:border-brand-lime transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider truncate block">Capacity (Max)</label>
                    <input
                      type="number"
                      min={1}
                      value={openPlayMaxParticipants}
                      onChange={(e) => setOpenPlayMaxParticipants(Number(e.target.value))}
                      placeholder="16"
                      className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 focus:outline-none focus:border-brand-lime transition-all"
                    />
                  </div>
                </div>

                {/* PAYMENT METHOD SELECTOR (GCash Account Selection) */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                    <span>Payment Method / Recipient GCash Account *</span>
                    <span className="text-[10px] text-brand-lime normal-case">Loaded from Checkout Settings</span>
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpenPlayGcashOpen(!isOpenPlayGcashOpen);
                        setIsOpenPlayCategoryOpen(false);
                        setIsOpenPlaySkillOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer"
                    >
                      <span className="truncate">
                        {(() => {
                          if (openPlayGcashAccountId === 'global') {
                            return `${globalGcashNameSetting || 'Global Account'} — (${globalGcashNumberSetting}) [Global Fallback]`;
                          }
                          const found = personalAccounts.find(acc => acc.id === openPlayGcashAccountId);
                          if (found) {
                            return `${found.paymentName ? `${found.paymentName} — ` : ''}${found.gcashName} (${found.gcashNumber})`;
                          }
                          if (personalAccounts.length > 0) {
                            const first = personalAccounts[0];
                            return `${first.paymentName ? `${first.paymentName} — ` : ''}${first.gcashName} (${first.gcashNumber})`;
                          }
                          return 'Select GCash Payment Destination';
                        })()}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isOpenPlayGcashOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                    </button>

                    {isOpenPlayGcashOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsOpenPlayGcashOpen(false)} />
                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                          {personalAccounts.map((acc) => {
                            const labelText = `${acc.paymentName ? `${acc.paymentName} — ` : ''}${acc.gcashName} (${acc.gcashNumber})`;
                            const isSelected = openPlayGcashAccountId === acc.id || (!openPlayGcashAccountId && personalAccounts[0]?.id === acc.id);
                            return (
                              <button
                                key={acc.id}
                                type="button"
                                onClick={() => {
                                  setOpenPlayGcashAccountId(acc.id);
                                  setIsOpenPlayGcashOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all ${
                                  isSelected ? 'bg-brand-lime/10 text-brand-lime font-black' : 'text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <span className="truncate">{labelText}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                              </button>
                            );
                          })}
                          {(globalGcashNameSetting || globalGcashNumberSetting) && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenPlayGcashAccountId('global');
                                setIsOpenPlayGcashOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all ${
                                openPlayGcashAccountId === 'global' ? 'bg-brand-lime/10 text-brand-lime font-black' : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{globalGcashNameSetting || 'Global Account'} — ({globalGcashNumberSetting}) [Global Fallback]</span>
                              {openPlayGcashAccountId === 'global' && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Poster Image Upload (Matching Court Photos Upload Style 1:1) */}
                <div className="space-y-3 md:col-span-2 text-left">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <label className="text-xs font-extrabold text-white uppercase tracking-wider">
                      Poster Image Upload <span className="text-slate-500 font-normal">(Optional)</span>
                    </label>
                    {openPlayPosterUrl && (
                      <span className="text-[10px] font-bold text-brand-lime uppercase tracking-widest bg-brand-lime/10 px-2 py-0.5 rounded border border-brand-lime/30">
                        Poster Attached
                      </span>
                    )}
                  </div>

                  {/* Drag and Drop Zone */}
                  <div
                    onDragEnter={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setPosterDragActive(true);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setPosterDragActive(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setPosterDragActive(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setPosterDragActive(false);
                      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                        processOpenPlayPosterFile(e.dataTransfer.files[0]);
                      }
                    }}
                    className={`w-full flex flex-col items-center justify-center border-2 border-dashed rounded-xl py-6 px-4 cursor-pointer transition-all relative ${
                      posterDragActive 
                        ? 'border-brand-lime bg-brand-lime/10' 
                        : 'border-dark-border hover:border-brand-lime hover:bg-slate-900/30'
                    }`}
                  >
                    <svg className="w-8 h-8 text-slate-400 mb-2 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span className="text-xs font-bold text-slate-300 text-center">Drag & Drop Event Poster image here</span>
                    <span className="text-[11px] text-slate-500 mt-0.5 mb-2.5">Or choose an image file from your device</span>
                    
                    <label className="px-4 py-2 bg-slate-800 border border-slate-700 text-white rounded-lg text-xs font-bold hover:bg-slate-750 transition-all cursor-pointer flex items-center gap-1.5 shadow-sm">
                      <Upload className="w-3.5 h-3.5 text-brand-lime" />
                      <span>{openPlayPosterUrl ? 'Change Poster File' : 'Browse Poster File'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => e.target.files?.[0] && processOpenPlayPosterFile(e.target.files[0])}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Poster Preview Card */}
                  {openPlayPosterUrl && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Active Event Poster Preview</span>
                      <div className="relative group rounded-xl overflow-hidden border border-brand-lime ring-2 ring-brand-lime/25 shadow-lg max-w-sm aspect-video bg-slate-950 flex items-center justify-center transition-all">
                        <img src={openPlayPosterUrl} alt="Event Poster Preview" className="w-full h-full object-cover select-none" />
                        
                        {/* Hover Overlay (Desktop) */}
                        <div className="hidden sm:flex absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex-col justify-between p-2.5">
                          <div className="flex justify-between items-center w-full">
                            <span className="text-[10px] font-extrabold uppercase bg-brand-lime text-dark-bg px-2 py-0.5 rounded">
                              Event Banner
                            </span>
                            <button
                              type="button"
                              onClick={() => setOpenPlayPosterUrl('')}
                              className="p-1 rounded bg-red-950/85 border border-red-900/30 text-red-400 hover:bg-red-600 hover:text-white cursor-pointer transition-all ml-auto"
                              title="Remove Poster"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          
                          <div className="mt-auto">
                            <label className="w-full py-1.5 px-3 bg-slate-900/90 border border-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5">
                              <Upload className="w-3 h-3 text-brand-lime" />
                              <span>Upload Different Poster</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => e.target.files?.[0] && processOpenPlayPosterFile(e.target.files[0])}
                                className="hidden"
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Visible Mobile/Tablet Touch Actions (No hover required) */}
                      <div className="flex sm:hidden items-center gap-2 max-w-sm pt-1">
                        <label className="flex-1 py-1.5 px-3 bg-slate-900 border border-slate-700 text-slate-200 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                          <Upload className="w-3 h-3 text-brand-lime" />
                          <span>Change</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => e.target.files?.[0] && processOpenPlayPosterFile(e.target.files[0])}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setOpenPlayPosterUrl('')}
                          className="py-1.5 px-3 rounded-lg bg-red-950/80 border border-red-900/40 text-red-400 text-[11px] font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Rules & Guidelines Posters (Up to 3) */}
                <div className="md:col-span-2">
                  <OpenPlayRulesPostersManager
                    posters={openPlayRulesPosters}
                    onChange={setOpenPlayRulesPosters}
                    maxPosters={3}
                  />
                </div>

                {/* Description & Venue Rules */}
                <div className="space-y-2 md:col-span-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-brand-lime" /> Description, Play Format & Venue House Rules
                    </label>
                    
                    {/* Quick Rules Auto-Fill Presets */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const openPlayTemplate = `🎾 PLAY FORMAT & ROTATION:
• Paddle Stack System: Winner stays 2 games max, then rotates back into paddle rack.
• Game Scoring: First to 11 points (win by 2) or 12-minute time cap per match.
• All skill levels welcome - games arranged by ladder rotation.

👟 VENUE HOUSE RULES:
• Footwear: Non-marking court shoes mandatory on pickleball surfaces.
• Arrive 10-15 minutes prior to session start for court assignment.
• Hydration: Water refill stations available on-site. Bring a reusable bottle.

🎒 EQUIPMENT & GEAR:
• Tournament balls provided by venue.
• Demo paddles available for rent at reception desk.`;

                          setOpenPlayDescription(prev => prev.trim() ? `${prev}\n\n${openPlayTemplate}` : openPlayTemplate);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-brand-lime/10 border border-brand-lime/30 text-brand-lime hover:bg-brand-lime hover:text-dark-bg text-[11px] font-extrabold transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" /> Auto-Fill Standard Open Play Rules
                      </button>

                      {policyRules && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenPlayDescription(prev => prev.trim() ? `${prev}\n\n📋 VENUE HOUSE RULES:\n${policyRules}` : `📋 VENUE HOUSE RULES:\n${policyRules}`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:border-brand-lime text-[11px] font-extrabold transition-all flex items-center gap-1 cursor-pointer"
                        >
                          📋 Import Saved Court Rules
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    rows={5}
                    value={openPlayDescription}
                    onChange={(e) => setOpenPlayDescription(e.target.value)}
                    placeholder="Provide full details about play format (e.g., King of the Court, round-robin, paddle stack rotation), skill level expectations, venue house rules, footwear, and equipment guidelines..."
                    className="w-full bg-slate-900 border border-dark-border text-white text-xs font-medium rounded-xl px-4 py-3 focus:outline-none focus:border-brand-lime transition-all resize-y min-h-[120px] leading-relaxed"
                  ></textarea>
                </div>
              </div>

              {/* PAGE FOOTER */}
                <div className="pt-4 border-t border-dark-border flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleCloseOpenPlayForm}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-all cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingOpenPlay || actionLoading !== null}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-lime/10 active:scale-95 disabled:opacity-50"
                  >
                    {isSubmittingOpenPlay || actionLoading ? <Loader2 className="w-4 h-4 animate-spin text-dark-bg" /> : <Check className="w-4 h-4" />}
                    <span>{editingOpenPlay ? 'Save Changes' : 'Create Session'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <AdminOpenPlayTab
              key={openPlayResetKey}
              events={effectiveAdminOpenPlayEvents}
              openPlayRegistrations={effectiveAdminOpenPlayRegistrations}
              selectedEventForRegs={selectedEventForRegs}
              setSelectedEventForRegs={handleSetSelectedEventForRegs}
              onOpenCreateModal={handleOpenCreateOpenPlay}
              onOpenEditModal={handleOpenEditOpenPlay}
              onDeleteEvent={(id) => {
                if (isSuperAdmin) {
                  showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Open Play events and cannot delete sessions.', 'warning');
                  return;
                }
                const ev = openPlayEvents.find(x => x.id === id);
                if (ev) setDeletingOpenPlayEvent(ev);
              }}
              onCopyShareLink={handleCopyShareableLink}
              onDuplicateEvent={handleDuplicateOpenPlayEvent}
              onToggleStatus={handleToggleEventStatus}
              onExportRoster={handleExportOpenPlayRoster}
              onViewReceipt={(receiptUrl) => setReceiptLightboxImage(receiptUrl)}
              onOpenManualBookingModal={(ev) => setManualOpenPlayModalState({ isOpen: true, event: ev })}
              onUpdateEventRulesPosters={handleUpdateOpenPlayRulesPosters}
              onRefreshEvents={fetchData}
              formatEventDateLong={formatEventDateLong}
              formatTime12h={formatTime12h}
              userPermissions={getUserEffectivePermissions(user as any)}
              isSuperAdmin={isSuperAdmin}
              companies={companies}
            />
          ))}

          {activeTab === 'tournaments' && (tournamentFormOpen ? (
            <AdminTournamentFormPage
              editingTournament={editingTournament}
              duplicateFrom={duplicateTournamentTemplate}
              courts={availableAdminCourts}
              personalAccounts={personalAccounts}
              globalGcashName={globalGcashNameSetting}
              globalGcashNumber={globalGcashNumberSetting}
              defaultLocation={availableAdminCourts[0]?.location || myCompany?.address || myCompany?.name || ''}
              isSubmitting={isSubmittingTournament}
              onBack={() => {
                setTournamentFormOpen(false);
                setEditingTournament(null);
                setDuplicateTournamentTemplate(null);
              }}
              onSave={handleSaveTournament}
            />
          ) : (
            <AdminTournamentsTab
              tournaments={effectiveAdminTournaments}
              registrations={effectiveAdminTournamentRegistrations}
              selectedTournament={selectedTournamentForDetails}
              onSelectTournament={setSelectedTournamentForDetails}
              onOpenCreatePage={handleOpenCreateTournament}
              onOpenEditPage={handleOpenEditTournament}
              onDuplicateTournament={handleDuplicateTournament}
              onCancelTournament={handleCancelTournament}
              onDeleteTournament={(tournament) => {
                if (isSuperAdmin) {
                  showModalAlert('Access Restricted', 'Super Administrators have read-only monitoring access to Tournaments and cannot delete events.', 'warning');
                  return;
                }
                setDeletingTournament(tournament);
              }}
              onToggleStatus={handleToggleTournamentStatus}
              onCopyShareLink={handleCopyTournamentShareLink}
              onViewReceipt={(receiptUrl) => setReceiptLightboxImage(receiptUrl)}
              onUpdateRegistration={handleUpdateTournamentRosterEntry}
              onDeleteRegistration={handleDeleteTournamentRosterEntry}
              onAddRegistration={handleCreateTournamentRosterEntry}
              onCreateMatchMatrix={(tournament) => {
                setPreselectedMatchMatrixTournamentId(tournament.id);
                setSelectedTournamentForDetails(null);
                setActiveTab('match_matrix');
              }}
              verifiedUsers={filteredUsers.filter((u) => u.status !== 'deleted' && u.status !== 'inactive')}
              onNavigateToCheckouts={() => {
                setSelectedTournamentForDetails(null);
                setCheckoutCategoryFilter('tournament');
                setCheckoutStatusFilter('pending');
                setActiveTab('checkouts');
              }}
              formatEventDateLong={formatEventDateLong}
              formatTime12h={formatTime12h}
              userPermissions={getUserEffectivePermissions(user as any)}
              isSuperAdmin={isSuperAdmin}
            />
          ))}

          {activeTab === 'match_matrix' && (
            <AdminMatchMatrixTab
              key={matchMatrixResetKey}
              courts={effectiveAdminCourts}
              openPlayEvents={effectiveAdminMatrixEvents}
              openPlayRegistrations={effectiveAdminOpenPlayRegistrations}
              tournaments={effectiveAdminTournaments}
              tournamentRegistrations={effectiveAdminTournamentRegistrations}
              preselectedTournamentId={preselectedMatchMatrixTournamentId}
              onClearPreselectedTournament={() => setPreselectedMatchMatrixTournamentId(null)}
              onRefreshEvents={fetchData}
              userPermissions={getUserEffectivePermissions(user as any)}
              currentAdminEmail={user?.email || currentUserEmail}
              currentAdminName={user?.name || adminDisplayName || 'Admin'}
              myCompany={targetSuperAdminComp || currentCompany}
              isSuperAdmin={isSuperAdmin}
              companies={companies}
            />
          )}

          {activeTab === 'vouchers' && (
            <AdminVouchersTab
              key={vouchersResetKey}
              vouchers={effectiveAdminVouchers}
              onOpenCreateVoucherModal={handleOpenCreateVoucher}
              onDeleteVoucher={handleRevokeVoucher}
              onCopyVoucherCode={(code) => { navigator.clipboard.writeText(code); }}
              companies={companies}
              isSuperAdmin={isSuperAdmin}
              myCompany={targetSuperAdminComp || currentCompany || myCompany}
              onBulkCreateVouchers={handleBulkCreateVouchers}
            />
          )}

          {activeTab === 'shortener' && (
            <AdminShortenerTab
              key={shortenerResetKey}
              shortLinks={effectiveAdminShortLinks}
              loading={loading}
              myCompany={targetSuperAdminComp || myCompany}
              companies={companies}
              isSuperAdmin={isSuperAdmin}
              onCreateShortLink={async (data) => {
                const baseAppUrl = import.meta.env.VITE_APP_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'https://bookpicklecourt.com');
                const cleanBaseUrl = baseAppUrl.replace(/\/+$/, '');
                const activeComp = targetSuperAdminComp || currentCompany || myCompany;
                const compSlug = data.companySlug || activeComp?.subdomain || (activeComp?.name ? activeComp.name.toLowerCase().replace(/[^a-z0-9-]/g, '') : 'picklepoint');
                const slugToUse = data.shortSlug || Math.random().toString(36).substring(2, 8);
                const shortUrl = `${cleanBaseUrl}/s/${compSlug}/${slugToUse}`;

                const newLink: ShortLink = {
                  id: `sl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                  title: data.title,
                  shortSlug: slugToUse,
                  companySlug: compSlug,
                  shortUrl,
                  originalUrl: data.originalUrl,
                  companyId: activeComp?.id || undefined,
                  companyName: activeComp?.name || undefined,
                  companyLogoUrl: activeComp?.logoUrl || undefined,
                  createdByEmail: user?.email || '',
                  createdAt: new Date().toISOString(),
                  clickCount: 0,
                  isActive: data.isActive !== undefined ? data.isActive : true,
                  expiresAt: data.expiresAt || null,
                };

                if (isFirebaseConfigured && db) {
                  try {
                    await setDoc(doc(db, 'short_links', newLink.id), newLink);
                  } catch (err) {
                    console.error('Error saving short link to Firestore:', err);
                  }
                }

                const existingStr = localStorage.getItem('picklepoint_short_links');
                const existingList: ShortLink[] = existingStr ? JSON.parse(existingStr) : [];
                const updatedList = [newLink, ...existingList];
                localStorage.setItem('picklepoint_short_links', JSON.stringify(updatedList));

                setShortLinks((prev) => [newLink, ...prev]);
              }}
              onUpdateShortLink={async (id, updateData) => {
                const cleanBaseUrl = (import.meta.env.VITE_APP_BASE_URL || window.location.origin).replace(/\/+$/, '');
                const activeComp = targetSuperAdminComp || currentCompany || myCompany;
                const defaultCompSlug = activeComp?.subdomain || (activeComp?.name ? activeComp.name.toLowerCase().replace(/[^a-z0-9-]/g, '') : 'picklepoint');

                setShortLinks((prev) =>
                  prev.map((l) => {
                    if (l.id !== id) return l;
                    const updatedCompSlug = updateData.companySlug || l.companySlug || defaultCompSlug;
                    const updatedSlug = updateData.shortSlug || l.shortSlug;
                    const updatedShortUrl = `${cleanBaseUrl}/s/${updatedCompSlug}/${updatedSlug}`;
                    const updatedItem: ShortLink = {
                      ...l,
                      ...updateData,
                      companySlug: updatedCompSlug,
                      shortSlug: updatedSlug,
                      shortUrl: updatedShortUrl,
                    };

                    if (isFirebaseConfigured && db) {
                      updateDoc(doc(db, 'short_links', id), updatedItem as any).catch((err) =>
                        console.error('Error updating short link in Firestore:', err)
                      );
                    }

                    return updatedItem;
                  })
                );

                const existingStr = localStorage.getItem('picklepoint_short_links');
                if (existingStr) {
                  try {
                    const existingList: ShortLink[] = JSON.parse(existingStr);
                    const updatedList = existingList.map((l) => {
                      if (l.id !== id) return l;
                      const updatedCompSlug = updateData.companySlug || l.companySlug || defaultCompSlug;
                      const updatedSlug = updateData.shortSlug || l.shortSlug;
                      return {
                        ...l,
                        ...updateData,
                        companySlug: updatedCompSlug,
                        shortSlug: updatedSlug,
                        shortUrl: `${cleanBaseUrl}/s/${updatedCompSlug}/${updatedSlug}`,
                      };
                    });
                    localStorage.setItem('picklepoint_short_links', JSON.stringify(updatedList));
                  } catch (e) {}
                }
              }}
              onDeleteShortLink={async (id) => {
                if (isFirebaseConfigured && db) {
                  try {
                    await deleteDoc(doc(db, 'short_links', id));
                  } catch (err) {
                    console.error('Error deleting short link from Firestore:', err);
                  }
                }

                const existingStr = localStorage.getItem('picklepoint_short_links');
                if (existingStr) {
                  const existingList: ShortLink[] = JSON.parse(existingStr);
                  const updatedList = existingList.filter((l) => l.id !== id);
                  localStorage.setItem('picklepoint_short_links', JSON.stringify(updatedList));
                }

                setShortLinks((prev) => prev.filter((l) => l.id !== id));
              }}
              defaultVenueUrl={`${(import.meta.env.VITE_APP_BASE_URL || window.location.origin).replace(/\/+$/, '')}/venue/${orgSubdomain || myCompany?.id || 'picklezone1'}`}
            />
          )}

          {activeTab === 'policies' && (
            <AdminPoliciesTab
              policies={{
                cancellationPolicy: policyCancellation,
                rulesPolicy: policyRules,
                weatherPolicy: policyWeather,
                equipmentPolicy: policyEquipment,
              }}
              onSavePolicies={async (newP) => {
                setPolicyCancellation(newP.cancellationPolicy || '');
                setPolicyRules(newP.rulesPolicy || '');
                setPolicyWeather(newP.weatherPolicy || '');
                setPolicyEquipment(newP.equipmentPolicy || '');
                await handleSavePolicies();
              }}
            />
          )}

          {activeTab === 'support' && (
            <AdminSupportTicketsTab
              user={user}
              isSuperAdmin={isSuperAdmin}
            />
          )}

          {activeTab === 'users' && (
            <AdminUsersTab
              key={usersResetKey}
              users={effectiveAdminUsers}
              isSuperAdmin={isSuperAdmin}
              onEditUser={(u) => handleOpenEditUser(u)}
              onToggleStatus={(uid, currentStatus) => handleQuickToggleUserStatus(uid, currentStatus)}
              onDeleteUser={(u) => {
                const target = typeof u === 'string' ? users.find(x => x.uid === u || x.email === u) : u;
                if (target) handlePromptDeleteUser(target);
              }}
              onOpenInviteModal={handleOpenInviteClientAdmin}
            />
          )}

          {(activeTab === 'settings' || activeTab === 'team') && (
            <AdminSettingsTab
              user={user}
              settingsSubTab={activeTab === 'team' ? 'team' : settingsSubTab}
              setSettingsSubTab={activeTab === 'team' ? () => {} : setSettingsSubTab}
              adminDisplayName={adminDisplayName}
              setAdminDisplayName={setAdminDisplayName}
              adminPhone={adminPhone}
              setAdminPhone={setAdminPhone}
              onSaveAdminProfile={handleSaveAdminPersonalProfile}
              companyProfile={targetSuperAdminComp || currentCompany}
              onUpdateCompanySubscription={handleUpdateCompanySubscription}
              orgProfileName={orgProfileName}
              setOrgProfileName={setOrgProfileName}
              orgProfilePhone={orgProfilePhone}
              setOrgProfilePhone={setOrgProfilePhone}
              orgAddressLine1={orgAddressLine1}
              setOrgAddressLine1={setOrgAddressLine1}
              orgAddressLine2={orgAddressLine2}
              setOrgAddressLine2={setOrgAddressLine2}
              orgPostalCode={orgPostalCode}
              setOrgPostalCode={setOrgPostalCode}
              orgCountry={orgCountry}
              setOrgCountry={setOrgCountry}
              orgSelectedRegion={orgSelectedRegion}
              orgSelectedProvince={orgSelectedProvince}
              orgSelectedCity={orgSelectedCity}
              orgSelectedBarangay={orgSelectedBarangay}
              orgProvinces={orgProvinces}
              orgCities={orgCities}
              orgBarangays={orgBarangays}
              handleOrgRegionChange={handleOrgRegionChange}
              handleOrgProvinceChange={handleOrgProvinceChange}
              handleOrgCityChange={handleOrgCityChange}
              handleOrgBarangayChange={handleOrgBarangayChange}
              orgProfileWebsite={orgProfileWebsite}
              setOrgProfileWebsite={setOrgProfileWebsite}
              orgProfileFacebook={orgProfileFacebook}
              setOrgProfileFacebook={setOrgProfileFacebook}
              orgProfileInstagram={orgProfileInstagram}
              setOrgProfileInstagram={setOrgProfileInstagram}
              orgProfileLogoUrl={orgProfileLogoUrl}
              setOrgProfileLogoUrl={setOrgProfileLogoUrl}
              orgSubdomain={orgSubdomain}
              setOrgSubdomain={setOrgSubdomain}
              processOrgLogoFile={processOrgLogoFile}
              orgOperatingHours={orgOperatingHours}
              setOrgOperatingHours={setOrgOperatingHours}
              handleToggleDayOff={handleToggleDayOff}
              handleDayTimeChange={handleDayTimeChange}
              handleApplyMonToAll={handleApplyMonToAll}
              onSaveOrgProfile={handleSaveOrgProfile}
              personalAccounts={personalAccounts}
              globalGcashName={globalGcashNameSetting}
              globalGcashNumber={globalGcashNumberSetting}
              globalGcashQr={globalGcashQrSetting}
              onOpenGcashModal={handleOpenSettingsModal}
              onDeleteGcashAccount={(id) => handleDeleteCheckoutSettings('my', id)}
              paymentReminderSettings={paymentReminderSettings}
              setPaymentReminderSettings={setPaymentReminderSettings}
              onSavePaymentReminderSettings={handleSavePaymentReminderSettings}
              onRequestNotificationPermission={requestNotificationPermission}
              onTestReminderAlert={handleTestReminderAlert}
              onTestReminderEmail={handleTestReminderEmail}
              bookingLeadTimeMinutes={bookingLeadTimeMinutes}
              onSaveLeadTime={async (min) => { setBookingLeadTimeMinutes(min); await handleSaveLeadTimeSettings(); }}
              globalServiceFee={globalServiceFeeSetting}
              globalServiceFeeEnabled={globalServiceFeeEnabled}
              onSaveServiceFee={async (fee, enabled) => {
                await handleSaveServiceFee(fee, enabled);
              }}
              onOpenInviteManagerModal={() => {
                setInviteRoleInput('manager');
                setInviteCompanyNameInput(effectiveOrgName || myCompany?.name || '');
                setInviteEmailInput('');
                setInviteNameInput('');
                setInviteCustomMessage('');
                setInviteSuccessInfo(null);
                setInviteModalOpen(true);
              }}
              teamMembers={users.filter(isStaffMemberInTargetCompany)}
              onSaveManager={handleSaveManager}
              onDeleteManager={handleDeleteManager}
              policies={{
                cancellationPolicy: policyCancellation,
                rulesPolicy: policyRules,
                weatherPolicy: policyWeather,
                equipmentPolicy: policyEquipment,
              }}
              onSavePolicies={async (newP: CourtPolicies) => {
                setPolicyCancellation(newP.cancellationPolicy || '');
                setPolicyRules(newP.rulesPolicy || '');
                setPolicyWeather(newP.weatherPolicy || '');
                setPolicyEquipment(newP.equipmentPolicy || '');
                await handleSavePolicies();
              }}
              integrationsSubTab={integrationsSubTab}
              setIntegrationsSubTab={setIntegrationsSubTab}
              isSuperAdmin={isSuperAdmin}
              companies={validAdminCompanies}
            />
          )}

          {activeTab === 'service_fee' && isSuperAdmin && (
            <AdminServiceFeeTab
              globalServiceFee={globalServiceFeeSetting}
              globalServiceFeeEnabled={globalServiceFeeEnabled}
              onSaveServiceFee={async (fee, enabled) => {
                await handleSaveServiceFee(fee, enabled);
              }}
              bookings={bookings}
              companies={companies}
              formatEventDateLong={formatEventDateLong}
            />
          )}
          {activeTab === 'image_converter' && (
            <AdminImageConverterTab />
          )}
          {activeTab === 'integrations' && (
            <AdminIntegrationsTab
              user={user}
              subTab={integrationsSubTab}
              setSubTab={setIntegrationsSubTab}
            />
          )}
        </div>
      </div>

      {/* RECEIPT ZOOM LIGHTBOX OVERLAY */}
      {receiptLightboxImage && (
        <div 
          onClick={() => setReceiptLightboxImage(null)}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md overflow-y-auto animate-fade-in cursor-zoom-out select-none"
        >
          {/* Prominent Fixed Top-Right Close Button */}
          <button
            type="button"
            onClick={() => setReceiptLightboxImage(null)}
            className="fixed top-4 right-4 z-[110] flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900/95 hover:bg-slate-800 text-white font-extrabold text-xs border border-slate-700 shadow-2xl backdrop-blur-md cursor-pointer transition-all active:scale-95"
            title="Close Preview (Esc)"
          >
            <X className="w-4 h-4 text-emerald-400" />
            <span>Close</span>
          </button>

          <div 
            className="relative max-w-lg w-full flex flex-col items-center justify-center animate-scale-up cursor-default my-auto" 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between w-full mb-3 px-1">
              <span className="text-xs font-bold text-slate-300">Payment Receipt Preview</span>
              <button
                type="button"
                onClick={() => setReceiptLightboxImage(null)}
                className="p-1.5 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img 
              src={receiptLightboxImage} 
              alt="Payment Receipt Zoom" 
              className="max-w-full max-h-[65dvh] sm:max-h-[70vh] object-contain rounded-2xl border border-slate-800 shadow-2xl bg-slate-950 p-2" 
            />
            <div className="mt-4 flex flex-col items-center gap-2 w-full">
              <button
                type="button"
                onClick={() => setReceiptLightboxImage(null)}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 shadow-lg cursor-pointer transition-all flex items-center justify-center gap-2"
              >
                <X className="w-4 h-4 text-emerald-400" />
                <span>Close Preview</span>
              </button>
              <span className="text-[11px] text-slate-400 text-center">
                Tap anywhere outside or press Esc to close
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ISSUE REFUND MODAL */}
      {refundModalBooking && (
        <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
          <div className="glass-panel border border-purple-500/30 rounded-3xl max-w-lg w-full shadow-2xl relative animate-scale-up text-left flex flex-col max-h-[90vh] overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-dark-border flex items-center justify-between flex-shrink-0 bg-slate-950/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Cancellation Resolution Manager</h3>
                  <p className="text-xs text-slate-400">Choose resolution: Monetary Refund, Rebooking Credit Voucher, or Cancel Without Refund</p>
                </div>
              </div>
              <button
                onClick={() => setRefundModalBooking(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
              {/* PLAYER CANCELLATION REQUEST & VALIDITY ASSESSMENT CARD */}
              {(refundModalBooking.refundRequested || refundModalBooking.refundRequestReason) && (() => {
                // Compute advance notice hours between request (or now) and scheduled booking slot
                let noticeHours: number | null = null;
                try {
                  if (refundModalBooking.date) {
                    const firstSlotStr = refundModalBooking.slots?.[0] || '08:00 AM';
                    const slotObj = SLOTS.find((s) => s.time === firstSlotStr);
                    const startHr = slotObj ? slotObj.startHour : 8;
                    const matchTime = new Date(`${refundModalBooking.date}T00:00:00`);
                    matchTime.setHours(startHr, 0, 0, 0);
                    const reqTime = refundModalBooking.refundRequestedAt
                      ? new Date(refundModalBooking.refundRequestedAt)
                      : new Date();
                    noticeHours = Math.round((matchTime.getTime() - reqTime.getTime()) / (1000 * 60 * 60));
                  }
                } catch {}

                // Check player past booking & open play history at this facility
                const pEmail = (refundModalBooking.user?.email || refundModalBooking.userEmail || '').trim().toLowerCase();
                const pastBookingsCount = pEmail
                  ? bookings.filter(
                      (b) =>
                        b.id !== refundModalBooking.id &&
                        (b.user?.email || b.userEmail || '').trim().toLowerCase() === pEmail
                    ).length
                  : 0;

                return (
                  <div className="p-4 rounded-2xl bg-purple-950/30 border border-purple-500/40 space-y-3 text-xs shadow-inner">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/50 text-purple-200 text-[10px] font-black uppercase tracking-wider">
                        <AlertCircle className="w-3.5 h-3.5 text-brand-lime" />
                        Player Cancellation Request Review
                      </span>
                      {noticeHours !== null && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            noticeHours >= 24
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : noticeHours >= 12
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {noticeHours >= 0
                            ? `${noticeHours}h Advance Notice`
                            : 'Requested After Match Time'}
                        </span>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-purple-300 block">
                        Submitted Reason from Player:
                      </span>
                      <p className="text-sm font-bold text-white leading-relaxed">
                        &ldquo;{refundModalBooking.refundRequestReason || 'Player requested cancellation without additional notes.'}&rdquo;
                      </p>
                      {refundModalBooking.refundRequestedAt && (
                        <span className="text-[10px] font-mono text-slate-400 block pt-1">
                          Submitted: {formatTimestamp(refundModalBooking.refundRequestedAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-300 pt-0.5">
                      <span>
                        Customer History:{' '}
                        <strong className="text-brand-lime">
                          {pastBookingsCount > 0
                            ? `${pastBookingsCount} other reservation(s) on record`
                            : 'First reservation on record'}
                        </strong>
                      </span>
                      <span className="text-slate-400 italic">
                        Valid reason? Select <strong className="text-brand-lime">🎟️ Rebooking Voucher</strong> below.
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Mode Selector Pills (Responsive for Mobile & Tablet) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setCancellationResolutionMode('voucher')}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                    cancellationResolutionMode === 'voucher'
                      ? 'bg-brand-lime text-dark-bg border-brand-lime shadow-lg font-black'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>🎟️ Rebooking Voucher</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCancellationResolutionMode('refund')}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                    cancellationResolutionMode === 'refund'
                      ? 'bg-purple-600 border-purple-400 text-white shadow-lg font-black'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>💸 Monetary Refund</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCancellationResolutionMode('no_refund')}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                    cancellationResolutionMode === 'no_refund'
                      ? 'bg-red-600 border-red-400 text-white shadow-lg font-black'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span>❌ Reject / No Refund</span>
                </button>
              </div>

              {refundError && (
                <div className="p-3 rounded-xl bg-red-950/40 border border-red-900/50 text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{refundError}</span>
                </div>
              )}

              {/* Booking Summary Box */}
              <div className="p-4 rounded-2xl bg-slate-900/50 border border-dark-border space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Booking Ref:</span>
                  <span className="font-mono font-bold text-white">{refundModalBooking.bookingReference || refundModalBooking.id}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Customer:</span>
                  <span className="font-bold text-white">{refundModalBooking.user?.name || 'Customer'} ({refundModalBooking.user?.email || 'N/A'})</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Original Total Paid:</span>
                  <span className="font-extrabold text-brand-lime">₱{refundModalBooking.totalCost}</span>
                </div>
              </div>

              {/* Conditional Form Content by Mode */}
              <div className="space-y-4">
                {/* MODE 1: MONETARY REFUND */}
                {cancellationResolutionMode === 'refund' && (
                  <>
                    {/* Quick Percentage Refund Selector */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between">
                        <span>Quick Refund Percentage</span>
                        <span className="text-[10px] text-purple-400 font-normal normal-case">Or enter custom amount below</span>
                      </label>
                      <div className="grid grid-cols-4 gap-2 mb-2">
                        {[20, 50, 80, 100].map((pct) => {
                          const calculatedVal = (refundModalBooking.totalCost * (pct / 100));
                          const calculatedStr = Number.isInteger(calculatedVal) ? calculatedVal.toString() : calculatedVal.toFixed(2);
                          const isSelected = parseFloat(refundAmountInput || '0') === parseFloat(calculatedStr);

                          return (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => setRefundAmountInput(calculatedStr)}
                              className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer flex flex-col items-center justify-center ${
                                isSelected
                                  ? 'bg-purple-600/30 border-purple-400 text-white shadow-lg shadow-purple-500/20 scale-[1.02]'
                                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-purple-500/50 hover:text-purple-300'
                              }`}
                            >
                              <span className="text-xs font-black">{pct === 100 ? '100% Full' : `${pct}%`}</span>
                              <span className="text-[10px] font-mono font-bold text-purple-300/80 mt-0.5">₱{calculatedStr}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Refund Amount (₱) <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={refundAmountInput}
                        onChange={(e) => setRefundAmountInput(e.target.value)}
                        className="w-full bg-slate-900/80 border border-dark-border rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-purple-500"
                        placeholder="Enter amount"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Refund Reason / Notes
                      </label>
                      <textarea
                        rows={2}
                        value={refundReasonInput}
                        onChange={(e) => setRefundReasonInput(e.target.value)}
                        className="w-full bg-slate-900/80 border border-dark-border rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                        placeholder="e.g. GCash transfer sent, Customer requested cancellation..."
                      />
                    </div>

                    {/* Receipt File Upload */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Upload Refund Receipt Proof <span className="text-red-400">*</span>
                      </label>
                      
                      {refundReceiptBase64 ? (
                        <div className="relative rounded-2xl border border-purple-500/40 bg-slate-950 p-3 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <img src={refundReceiptBase64} alt="Refund Receipt Preview" className="w-16 h-16 object-cover rounded-xl border border-slate-800" />
                            <div className="overflow-hidden">
                              <p className="text-xs font-bold text-white truncate max-w-[200px]">{refundReceiptName || 'Refund Receipt'}</p>
                              <p className="text-[10px] text-purple-400 font-semibold mt-0.5">✓ Ready for upload</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setRefundReceiptFile(null);
                              setRefundReceiptBase64('');
                              setRefundReceiptName('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-red-950/40 border border-red-900/50 text-red-400 hover:bg-red-900 hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-700 hover:border-purple-500/60 rounded-2xl cursor-pointer bg-slate-900/40 hover:bg-slate-900/80 transition-all text-center group">
                          <Upload className="w-7 h-7 text-slate-500 group-hover:text-purple-400 transition-colors mb-2" />
                          <span className="text-xs font-bold text-slate-300 group-hover:text-white">Click to upload refund receipt screenshot</span>
                          <span className="text-[10px] text-slate-500 mt-1">PNG, JPG, WEBP formats accepted</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleRefundReceiptChange}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </>
                )}

                {/* MODE 2: REBOOKING VOUCHER */}
                {cancellationResolutionMode === 'voucher' && (
                  <>
                    <div className="p-3.5 bg-brand-lime/10 border border-brand-lime/30 rounded-2xl flex items-start gap-3">
                      <Tag className="w-5 h-5 text-brand-lime shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-300">
                        <p className="font-bold text-white mb-0.5">Automated Digital Credit Voucher</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          A unique single-use voucher code (e.g. <span className="font-mono text-brand-lime font-bold">CREDIT-XXXX-XXX</span>) will be automatically generated and emailed to <strong className="text-white">{refundModalBooking.user?.email || 'the player'}</strong>. No receipt upload is required.
                        </p>
                      </div>
                    </div>

                    {/* Quick Percentage Voucher Value Selector */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between flex-wrap gap-1">
                        <span>Voucher Credit Percentage</span>
                        <span className="text-[10px] text-brand-lime font-normal normal-case">Or enter custom value below</span>
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                        {[20, 50, 80, 100].map((pct) => {
                          const calculatedVal = (refundModalBooking.totalCost * (pct / 100));
                          const calculatedStr = Number.isInteger(calculatedVal) ? calculatedVal.toString() : calculatedVal.toFixed(2);
                          const isSelected = parseFloat(refundAmountInput || '0') === parseFloat(calculatedStr);

                          return (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => setRefundAmountInput(calculatedStr)}
                              className={`min-h-[44px] py-2 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer flex flex-col items-center justify-center ${
                                isSelected
                                  ? 'bg-brand-lime/20 border-brand-lime text-brand-lime shadow-lg scale-[1.02]'
                                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-brand-lime/50 hover:text-brand-lime'
                              }`}
                            >
                              <span className="text-xs font-black">{pct === 100 ? '100% Full' : `${pct}%`}</span>
                              <span className="text-[10px] font-mono font-bold text-brand-lime/80 mt-0.5">₱{calculatedStr}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Voucher Credit Value (₱) <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={refundAmountInput}
                        onChange={(e) => setRefundAmountInput(e.target.value)}
                        className="w-full bg-slate-900/80 border border-dark-border rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-brand-lime"
                        placeholder="Enter voucher amount"
                      />
                    </div>

                    {/* Expiration Duration & Validity Selector */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-brand-lime" /> Validity Period / Expiration Date
                        </span>
                        <span className="text-[10px] text-brand-lime font-mono font-bold">
                          Valid until: {(() => {
                            const d = new Date();
                            d.setDate(d.getDate() + (Number(refundVoucherExpiryDays) || 30));
                            return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                          })()}
                        </span>
                      </label>

                      <div className="grid grid-cols-4 gap-2">
                        {[
                          { days: 15, label: '15 Days' },
                          { days: 30, label: '1 Month', badge: 'Default' },
                          { days: 60, label: '2 Months' },
                          { days: 90, label: '3 Months' },
                        ].map((preset) => {
                          const isSelected = refundVoucherExpiryDays === preset.days;
                          return (
                            <button
                              key={preset.days}
                              type="button"
                              onClick={() => setRefundVoucherExpiryDays(preset.days)}
                              className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer flex flex-col items-center justify-center ${
                                isSelected
                                  ? 'bg-brand-lime/20 border-brand-lime text-brand-lime shadow-lg scale-[1.02]'
                                  : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-brand-lime/50 hover:text-brand-lime'
                              }`}
                            >
                              <span className="text-xs font-black">{preset.label}</span>
                              {preset.badge && (
                                <span className="text-[9px] font-mono text-brand-lime/80 mt-0.5">({preset.badge})</span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-[11px] text-slate-400">Custom Duration:</span>
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={refundVoucherExpiryDays}
                          onChange={(e) => setRefundVoucherExpiryDays(Math.max(1, Number(e.target.value)))}
                          className="w-24 bg-slate-900/80 border border-dark-border rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-brand-lime text-center"
                        />
                        <span className="text-[11px] text-slate-500">days from today</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Voucher Issue Reason / Notes
                      </label>
                      <textarea
                        rows={2}
                        value={refundReasonInput}
                        onChange={(e) => setRefundReasonInput(e.target.value)}
                        className="w-full bg-slate-900/80 border border-dark-border rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-brand-lime"
                        placeholder="e.g. Rebooking credit for customer rescheduling..."
                      />
                    </div>
                  </>
                )}

                {/* MODE 3: CANCEL WITHOUT REFUND */}
                {cancellationResolutionMode === 'no_refund' && (
                  <>
                    <div className="p-3.5 bg-red-950/30 border border-red-900/40 rounded-2xl flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-300">
                        <p className="font-bold text-red-300 mb-0.5">Non-Refundable Cancellation</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          This reservation will be marked as <strong className="text-red-400">Cancelled</strong> with no monetary refund or credit voucher issued per facility terms (e.g. late cancellation within policy window or customer no-show).
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Cancellation Reason / Policy Note
                      </label>
                      <textarea
                        rows={3}
                        value={refundReasonInput}
                        onChange={(e) => setRefundReasonInput(e.target.value)}
                        className="w-full bg-slate-900/80 border border-dark-border rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-red-500"
                        placeholder="e.g. Late cancellation within 12h policy window, Player no-show..."
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="flex items-center justify-end gap-3 p-5 sm:p-6 border-t border-dark-border flex-shrink-0 bg-slate-950/60">
              <button
                type="button"
                onClick={() => setRefundModalBooking(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 border border-dark-border text-slate-400 hover:text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refundSubmitting}
                onClick={handleProcessRefund}
                className={`px-5 py-2.5 rounded-xl font-extrabold text-xs uppercase tracking-wider transition-all shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                  cancellationResolutionMode === 'refund'
                    ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-purple-600/20'
                    : cancellationResolutionMode === 'voucher'
                    ? 'bg-brand-lime hover:bg-lime-400 text-dark-bg shadow-brand-lime/20'
                    : 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/20'
                }`}
              >
                {refundSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </>
                ) : cancellationResolutionMode === 'refund' ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Confirm Monetary Refund
                  </>
                ) : cancellationResolutionMode === 'voucher' ? (
                  <>
                    <Tag className="w-4 h-4" />
                    Issue Rebooking Voucher
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" />
                    Confirm Cancellation (No Refund)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* APPROVE CHECKOUT PAYMENT MODAL OVERLAY */}
      {approveCheckoutModalBooking && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-md animate-fade-in p-3 sm:p-4 flex items-center justify-center">
          <div className="glass-panel border border-brand-lime/40 rounded-2xl sm:rounded-3xl max-w-lg w-full text-left shadow-2xl relative animate-scale-up flex flex-col max-h-[90vh] sm:max-h-[85vh] bg-dark-bg/95 overflow-hidden">
            {/* Header */}
            <div className="flex justify-between items-start p-4 sm:p-5 border-b border-slate-800 bg-slate-950/60 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-brand-lime/10 border border-brand-lime/30 flex items-center justify-center text-brand-lime shrink-0 shadow-sm">
                  <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6 text-brand-lime" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white tracking-tight leading-snug">
                    Approve Payment & Confirm Reservation
                  </h3>
                  <p className="text-[11px] sm:text-xs text-brand-lime/90 font-semibold mt-0.5 font-mono">
                    Booking #{approveCheckoutModalBooking.bookingReference || approveCheckoutModalBooking.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApproveCheckoutModalBooking(null)}
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-slate-800/60 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content with min-h-0 for proper touch scrolling */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4 overscroll-contain">
              {/* Error Alert */}
              {approveError && (
                <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-900/50 text-red-300 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{approveError}</span>
                </div>
              )}

              {/* Reservation Summary Details Box */}
              <div className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/90 border border-slate-800/80 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-1 border-b border-slate-800/60 gap-0.5 sm:gap-2">
                  <span className="text-slate-400 font-medium">Court / Venue:</span>
                  <span className="font-bold text-white text-left sm:text-right truncate max-w-full sm:max-w-[260px]">
                    {approveCheckoutModalBooking.courtName}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-1 border-b border-slate-800/60 gap-0.5 sm:gap-2">
                  <span className="text-slate-400 font-medium">Customer:</span>
                  <span className="font-bold text-slate-200 text-left sm:text-right break-all sm:break-normal">
                    {approveCheckoutModalBooking.user?.name || approveCheckoutModalBooking.userName || 'Valued Player'}{' '}
                    <span className="text-slate-400 font-normal text-[11px]">
                      ({approveCheckoutModalBooking.user?.email || approveCheckoutModalBooking.userEmail || 'N/A'})
                    </span>
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-1 border-b border-slate-800/60 gap-0.5 sm:gap-2">
                  <span className="text-slate-400 font-medium">Schedule:</span>
                  <span className="font-semibold text-slate-300 text-left sm:text-right">
                    {approveCheckoutModalBooking.date} &bull; {approveCheckoutModalBooking.slots?.join(', ')}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-400 font-medium">Total Amount Due:</span>
                  <span className="font-black text-brand-lime text-sm sm:text-base">
                    ₱{approveCheckoutModalBooking.totalCost?.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Approval Inputs */}
              <div className="space-y-4 text-xs">
                {/* Reference Number Field */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
                    <label className="text-slate-300 font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-brand-lime" />
                      <span>GCash / Bank Reference Number</span>
                    </label>
                    {approveCheckoutModalBooking.gcashReferenceNumber && approveGcashRef !== approveCheckoutModalBooking.gcashReferenceNumber && (
                      <button
                        type="button"
                        onClick={() => setApproveGcashRef(approveCheckoutModalBooking.gcashReferenceNumber || '')}
                        className="text-[10px] font-bold text-brand-lime hover:underline cursor-pointer"
                      >
                        Auto-fill #{approveCheckoutModalBooking.gcashReferenceNumber}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={approveGcashRef}
                    onChange={(e) => setApproveGcashRef(e.target.value)}
                    placeholder="e.g. 10023456789 (From receipt screenshot)"
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-mono font-bold rounded-xl px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* Upload Proof of Payment Screenshot */}
                <div>
                  <label className="block text-slate-300 font-extrabold uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-brand-lime" />
                    <span>Proof of Payment Receipt Screenshot</span>
                  </label>

                  {approveReceiptBase64 ? (
                    <div className="relative rounded-2xl overflow-hidden border border-slate-700 bg-slate-900/90 p-3 space-y-2.5">
                      <div className="relative group max-h-48 w-full flex items-center justify-center bg-black/50 rounded-xl overflow-hidden border border-slate-800">
                        <img
                          src={approveReceiptBase64}
                          alt="Proof of Payment"
                          className="max-h-48 w-full object-contain rounded-xl"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setReceiptLightboxImage(approveReceiptBase64)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-brand-lime/10 hover:bg-brand-lime/20 border border-brand-lime/30 text-brand-lime font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Full Image</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setApproveReceiptBase64('')}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 hover:text-rose-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>Remove / Replace Image</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="min-h-[96px] flex flex-col items-center justify-center p-4 sm:p-5 border-2 border-dashed border-slate-700 hover:border-brand-lime/60 rounded-2xl cursor-pointer bg-slate-900/40 hover:bg-slate-900/80 transition-all text-center group">
                      <Upload className="w-6 h-6 text-slate-500 group-hover:text-brand-lime transition-colors mb-1.5" />
                      <span className="text-xs font-bold text-slate-300 group-hover:text-white">Tap to upload receipt screenshot</span>
                      <span className="text-[10px] text-slate-500 mt-0.5">PNG, JPG, WEBP formats accepted</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleApproveReceiptChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* Internal Staff Approval Notes */}
                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Internal Approval Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={approvePaymentNotes}
                    onChange={(e) => setApprovePaymentNotes(e.target.value)}
                    placeholder="e.g. Verified payment received by reception staff"
                    className="w-full min-h-[60px] bg-slate-900 border border-slate-800 text-white rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-brand-lime transition-all resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Pinned Action Buttons Footer */}
            <div className="p-4 sm:p-5 pt-3 sm:pt-3.5 border-t border-slate-800 bg-slate-950/90 shrink-0 flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setApproveCheckoutModalBooking(null)}
                disabled={approveSubmitting}
                className="w-full sm:flex-1 min-h-[44px] sm:min-h-[48px] py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs transition-all cursor-pointer border border-slate-800 flex items-center justify-center"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={approveSubmitting}
                onClick={handleConfirmApproveCheckout}
                className="w-full sm:flex-1 min-h-[44px] sm:min-h-[48px] py-3 rounded-xl bg-brand-lime text-dark-bg font-black text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {approveSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-dark-bg" />
                    <span>Approving...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Confirm & Mark Paid</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT CHECKOUT PAYMENT CONFIRMATION MODAL ALERT */}
      {rejectCheckoutModalBooking && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-md animate-fade-in p-3 sm:p-4 flex items-center justify-center">
          <div className="glass-panel border border-red-900/50 rounded-2xl sm:rounded-3xl max-w-lg w-full text-left shadow-2xl relative animate-scale-up flex flex-col max-h-[90vh] sm:max-h-[85vh] bg-dark-bg/95 overflow-hidden">
            {/* Header */}
            <div className="flex justify-between items-start p-4 sm:p-5 border-b border-slate-800 bg-slate-950/60 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                  <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white tracking-tight leading-snug">
                    Reject Checkout Payment
                  </h3>
                  <p className="text-[11px] sm:text-xs text-red-400/90 font-semibold mt-0.5 font-mono">
                    Cancel booking #{rejectCheckoutModalBooking.bookingReference || rejectCheckoutModalBooking.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectCheckoutModalBooking(null)}
                className="min-h-[44px] min-w-[44px] p-2 rounded-xl bg-slate-800/60 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content with min-h-0 for proper touch scrolling */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4 overscroll-contain">
              {/* Summary Details Box */}
              <div className="p-3.5 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/90 border border-slate-800/80 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-1 border-b border-slate-800/60 gap-0.5 sm:gap-2">
                  <span className="text-slate-400 font-medium">Court / Venue:</span>
                  <span className="font-bold text-white text-left sm:text-right truncate max-w-full sm:max-w-[260px]">
                    {rejectCheckoutModalBooking.ownerCompanyName && rejectCheckoutModalBooking.ownerCompanyName !== rejectCheckoutModalBooking.courtName
                      ? `${rejectCheckoutModalBooking.ownerCompanyName} — ${rejectCheckoutModalBooking.courtName}`
                      : rejectCheckoutModalBooking.courtName}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-1 border-b border-slate-800/60 gap-0.5 sm:gap-2">
                  <span className="text-slate-400 font-medium">Customer:</span>
                  <span className="font-bold text-slate-200 text-left sm:text-right break-all sm:break-normal">
                    {rejectCheckoutModalBooking.user?.name || 'Valued Player'}{' '}
                    <span className="text-slate-400 font-normal text-[11px]">
                      ({rejectCheckoutModalBooking.user?.email || 'N/A'})
                    </span>
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-1 border-b border-slate-800/60 gap-0.5 sm:gap-2">
                  <span className="text-slate-400 font-medium">Schedule:</span>
                  <span className="font-semibold text-slate-300 text-left sm:text-right">
                    {rejectCheckoutModalBooking.date} &bull; {rejectCheckoutModalBooking.slots?.join(', ')}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center py-1 border-b border-slate-800/60 gap-0.5 sm:gap-2">
                  <span className="text-slate-400 font-medium">GCash Ref Number:</span>
                  <span className="font-mono font-bold text-brand-lime text-left sm:text-right">
                    {rejectCheckoutModalBooking.gcashReferenceNumber || 'Not Provided'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-400 font-medium">Total Amount:</span>
                  <span className="font-extrabold text-white text-sm sm:text-base">
                    ₱{rejectCheckoutModalBooking.totalCost?.toLocaleString()}
                  </span>
                </div>

                {/* Receipt Preview Trigger if available */}
                {rejectCheckoutModalBooking.receiptImageUrl && (
                  <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Uploaded Receipt:</span>
                    <button
                      type="button"
                      onClick={() => setReceiptLightboxImage(rejectCheckoutModalBooking.receiptImageUrl || null)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 text-xs text-brand-lime hover:underline font-bold cursor-pointer"
                    >
                      <span>View Uploaded Proof</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Rejection Reason Selector */}
              <div className="space-y-2 text-xs">
                <label className="block text-slate-300 font-extrabold uppercase tracking-wider">
                  Select Reason for Rejection:
                </label>

                <div className="space-y-1.5">
                  {[
                    { id: 'invalid_ref', label: 'GCash Reference Number not found or invalid' },
                    { id: 'unclear_receipt', label: 'Uploaded screenshot is blurry, cut off, or illegible' },
                    { id: 'amount_mismatch', label: 'Transferred amount does not match required fee' },
                    { id: 'payment_not_received', label: 'Payment was not credited to venue GCash account' },
                    { id: 'custom', label: 'Other / Custom explanation' },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`min-h-[44px] flex items-center gap-2.5 p-2.5 sm:p-3 rounded-xl border cursor-pointer transition-all ${
                        rejectReasonOption === opt.id
                          ? 'bg-red-950/30 border-red-500/50 text-white'
                          : 'bg-slate-900/40 border-slate-800/80 text-slate-400 hover:text-slate-300 hover:bg-slate-900'
                      }`}
                    >
                      <input
                        type="radio"
                        name="rejectReason"
                        checked={rejectReasonOption === opt.id}
                        onChange={() => setRejectReasonOption(opt.id)}
                        className="accent-red-500 cursor-pointer min-w-[16px] min-h-[16px]"
                      />
                      <span className="font-semibold text-xs leading-snug">{opt.label}</span>
                    </label>
                  ))}
                </div>

                {rejectReasonOption === 'custom' && (
                  <div className="pt-2 animate-fade-in">
                    <textarea
                      rows={3}
                      required
                      placeholder="Enter specific explanation for rejecting this transaction proof..."
                      value={rejectCustomReason}
                      onChange={(e) => setRejectCustomReason(e.target.value)}
                      className="w-full min-h-[72px] bg-slate-900 border border-slate-800 text-white rounded-xl p-3 text-xs focus:outline-none focus:border-red-500 transition-all resize-none"
                    />
                  </div>
                )}
              </div>

              {/* Email Notification Option */}
              <label className="min-h-[44px] flex items-center gap-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rejectSendEmail}
                  onChange={(e) => setRejectSendEmail(e.target.checked)}
                  className="accent-brand-lime rounded cursor-pointer min-w-[16px] min-h-[16px]"
                />
                <span className="text-xs text-slate-300 font-medium">
                  Send automated cancellation notice to <strong className="text-white">{rejectCheckoutModalBooking.user?.email || 'player'}</strong>
                </span>
              </label>
            </div>

            {/* Pinned Action Buttons Footer */}
            <div className="p-4 sm:p-5 pt-3 sm:pt-3.5 border-t border-slate-800 bg-slate-950/90 shrink-0 flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setRejectCheckoutModalBooking(null)}
                disabled={rejectCheckoutSubmitting}
                className="w-full sm:flex-1 min-h-[44px] sm:min-h-[48px] py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs transition-all cursor-pointer border border-slate-800 flex items-center justify-center"
              >
                Cancel / Keep Booking
              </button>
              <button
                type="button"
                disabled={rejectCheckoutSubmitting}
                onClick={handleConfirmRejectCheckout}
                className="w-full sm:flex-1 min-h-[44px] sm:min-h-[48px] py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-lg shadow-red-600/30 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {rejectCheckoutSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Rejecting...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" />
                    <span>Confirm Rejection</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT CHECKOUT SUCCESS MODAL ALERT */}
      {rejectSuccessAlert && (
        <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass-panel border border-red-500/30 rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-5 shadow-2xl relative animate-scale-up bg-slate-950">
            <div className="w-14 h-14 rounded-full bg-red-500/10 border-2 border-red-500/40 text-red-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-extrabold text-white">
                Payment Proof Rejected
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed font-medium bg-slate-900/60 p-3.5 rounded-2xl border border-slate-800">
                {rejectSuccessAlert}
              </p>
            </div>

            <button
              onClick={() => setRejectSuccessAlert(null)}
              className="w-full py-3.5 rounded-2xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/20"
            >
              Okay, Got It
            </button>
          </div>
        </div>
      )}

      {/* SETTINGS SAVE SUCCESS MODAL */}
      {showSettingsSuccessModal && (
        <div className="fixed inset-0 z-55 flex items-center justify-center px-4 bg-black/75 backdrop-blur-sm transition-all">
          <div className="w-full max-w-sm glass-panel rounded-3xl p-6 border border-slate-800 shadow-2xl text-center relative animate-scale-up">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-brand-lime/10 border border-brand-lime/30 text-brand-lime mb-4">
              <Check className="w-6 h-6" />
            </div>
            
            <h3 className="text-base font-semibold text-white">Settings Saved!</h3>
            <p className="text-slate-400 text-xs mt-2">
              Centralized GCash configuration credentials and QR screenshot have been updated successfully.
            </p>
            
            <button
              onClick={() => setShowSettingsSuccessModal(false)}
              className="w-full mt-6 py-2.5 rounded-xl text-xs font-bold text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer font-sans shadow-md shadow-brand-lime/10"
            >
              Okay, Got it
            </button>
          </div>
        </div>
      )}

      {/* POLICIES SAVE SUCCESS MODAL */}
      {showPoliciesSuccessModal && (
        <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass-panel border border-brand-lime/30 rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-5 shadow-2xl relative animate-scale-up">
            <button
              onClick={() => setShowPoliciesSuccessModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors cursor-pointer p-1.5 rounded-full bg-slate-900/60 border border-slate-800"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-14 h-14 rounded-full bg-brand-lime/10 border-2 border-brand-lime/40 text-brand-lime flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-extrabold text-white">
                Venue Policies Saved!
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Your cancellation, court rules, weather, and rental policies have been updated and are live on the public court details page.
              </p>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setShowPoliciesSuccessModal(false)}
                className="w-full py-3.5 rounded-2xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/20"
              >
                Okay, Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SERVICE FEE SAVED SUCCESS MODAL OVERLAY */}
      {serviceFeeSuccessModalMessage && (
        <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass-panel border border-brand-lime/30 rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-5 shadow-2xl relative animate-scale-up">
            <button
              onClick={() => setServiceFeeSuccessModalMessage(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors cursor-pointer p-1.5 rounded-full bg-slate-900/60 border border-slate-800"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-14 h-14 rounded-full bg-brand-lime/10 border-2 border-brand-lime/40 text-brand-lime flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-extrabold text-white">
                Service Fee Updated!
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed font-medium bg-slate-900/60 p-3.5 rounded-2xl border border-slate-800">
                {serviceFeeSuccessModalMessage}
              </p>
            </div>

            <button
              onClick={() => setServiceFeeSuccessModalMessage(null)}
              className="w-full py-3.5 rounded-2xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg shadow-brand-lime/20"
            >
              Okay, Got It
            </button>
          </div>
        </div>
      )}

      {/* SETTINGS VALIDATION ERROR MODAL */}
      {settingsValidationError && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-4 bg-black/80 backdrop-blur-sm transition-all animate-fade-in">
          <div className="w-full max-w-sm glass-panel rounded-3xl p-6 border border-red-900/35 shadow-2xl text-center relative animate-scale-up">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 mb-4">
              <AlertCircle className="w-6 h-6" />
            </div>
            
            <h3 className="text-base font-semibold text-white">Validation Error</h3>
            <p className="text-slate-400 text-xs mt-2 leading-relaxed">
              {settingsValidationError}
            </p>
            
            <button
              onClick={() => setSettingsValidationError(null)}
              className="w-full mt-6 py-2.5 rounded-xl text-xs font-bold text-white bg-red-950 border border-red-800/40 hover:bg-red-900 transition-all cursor-pointer font-sans"
            >
              Go Back
            </button>
          </div>
        </div>
      )}

      {/* CANCEL BOOKING POLICY MODAL */}
      {cancelBookingModalOpen && bookingToCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass-panel border border-slate-800 rounded-3xl p-6 max-w-md w-full text-left space-y-5 shadow-2xl relative animate-scale-up">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <X className="w-5 h-5 text-red-400" /> Cancel Reservation
              </h3>
              <button onClick={() => setCancelBookingModalOpen(false)} className="text-slate-400 hover:text-white transition-colors cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Match Date:</span>
                <span className="font-bold text-white">{bookingToCancel.date}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Player:</span>
                <span className="font-bold text-brand-lime">{bookingToCancel.user?.name} ({bookingToCancel.user?.email})</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Total Paid:</span>
                <span className="font-bold text-white">₱{bookingToCancel.totalCost}</span>
              </div>
            </div>

            {/* Policy Engine Calculation Alert */}
            <div className="p-4 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 space-y-1.5">
              <div className="text-xs font-bold text-brand-lime flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> Policy Engine Assessment:
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {hoursUntilMatch >= 24
                  ? '✅ Match is more than 24h away. Player is eligible for 100% Full Cash/GCash Refund.'
                  : hoursUntilMatch >= 12
                  ? '🎟️ Cancellation requested between 12–24h prior. System will issue a 50% Credit Voucher.'
                  : '⚠️ Cancellation is within 12h of match start. Match is Non-Refundable per policy.'}
              </p>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setCancelBookingModalOpen(false)}
                className="flex-1 py-3 rounded-xl bg-slate-900 text-slate-300 font-bold text-xs hover:bg-slate-800 transition-all cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={handleConfirmCancelWithVoucher}
                className="flex-1 py-3 rounded-xl bg-red-600 text-white font-extrabold text-xs uppercase tracking-wider hover:bg-red-500 transition-all cursor-pointer shadow-lg shadow-red-600/20"
              >
                {cancellationVoucherPercent > 0 ? `Cancel & Issue ${cancellationVoucherPercent}% Voucher` : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WEATHER STOPPAGE RAINOUT MODAL */}
      {weatherModalOpen && weatherBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass-panel border border-blue-500/30 rounded-3xl p-6 max-w-md w-full text-left space-y-5 shadow-2xl relative animate-scale-up">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <CloudRain className="w-5 h-5 text-blue-400" /> Report Weather Stoppage / Rainout
              </h3>
              <button onClick={() => setWeatherModalOpen(false)} className="text-slate-400 hover:text-white transition-colors cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Venue Court:</span>
                <span className="font-bold text-white">{weatherBooking.courtName}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Player:</span>
                <span className="font-bold text-brand-lime">{weatherBooking.user?.name} ({weatherBooking.user?.email})</span>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Select Stoppage Duration:
              </label>

              <div className="space-y-2">
                <label className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  stoppageDuration === 'under_30' ? 'bg-blue-500/10 border-blue-500 text-white' : 'bg-slate-900/60 border-slate-800 text-slate-400'
                }`}>
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="stoppage"
                      checked={stoppageDuration === 'under_30'}
                      onChange={() => setStoppageDuration('under_30')}
                      className="accent-brand-lime cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold block">Interrupted &lt; 30 mins played</span>
                      <span className="text-[11px] text-slate-400">Eligible for 100% Rebooking Voucher</span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-brand-lime">100% OFF</span>
                </label>

                <label className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  stoppageDuration === 'over_30' ? 'bg-blue-500/10 border-blue-500 text-white' : 'bg-slate-900/60 border-slate-800 text-slate-400'
                }`}>
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="stoppage"
                      checked={stoppageDuration === 'over_30'}
                      onChange={() => setStoppageDuration('over_30')}
                      className="accent-brand-lime cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold block">Interrupted &gt; 30 mins played</span>
                      <span className="text-[11px] text-slate-400">Eligible for 50% Pro-Rated Credit Voucher</span>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-brand-lime">50% OFF</span>
                </label>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setWeatherModalOpen(false)}
                className="flex-1 py-3 rounded-xl bg-slate-900 text-slate-300 font-bold text-xs hover:bg-slate-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmWeatherStoppage}
                className="flex-1 py-3 rounded-xl bg-blue-600 text-white font-extrabold text-xs uppercase tracking-wider hover:bg-blue-500 transition-all cursor-pointer shadow-lg shadow-blue-600/20"
              >
                Issue Voucher & Email Player
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE VOUCHER MODAL */}
      {voucherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="glass-panel border border-slate-800 rounded-3xl p-5 sm:p-6 max-w-lg w-full text-left space-y-5 shadow-2xl relative animate-scale-up my-4 sm:my-8 max-h-[92vh] overflow-y-auto custom-scrollbar">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <Tag className="w-5 h-5 text-brand-lime" /> Issue New Credit Voucher / Promo
              </h3>
              <button
                onClick={() => setVoucherModalOpen(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVoucher} className="space-y-4 text-xs">
              {/* Super Admin Facility Selector */}
              {isSuperAdmin && companies.length > 0 && (
                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Facility / Club Ownership
                  </label>
                  <select
                    value={voucherCompanyIdInput}
                    onChange={(e) => setVoucherCompanyIdInput(e.target.value)}
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-bold rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime cursor-pointer"
                  >
                    <option value="">PicklePoint Platform Default (All Venues)</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                  Voucher Code
                </label>
                <input
                  type="text"
                  value={voucherCodeInput}
                  onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. SUMMER50"
                  className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-brand-lime font-mono font-bold text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime uppercase"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Discount Type
                  </label>
                  <select
                    value={voucherDiscountType}
                    onChange={(e) => setVoucherDiscountType(e.target.value as any)}
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-bold rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime cursor-pointer"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed_amount">Fixed Amount (₱)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Discount Value
                  </label>
                  <input
                    type="number"
                    value={voucherDiscountValue}
                    onChange={(e) => setVoucherDiscountValue(Number(e.target.value))}
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-bold rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>

              {/* SEARCHABLE RECIPIENT PLAYER WITH VENUE HISTORY VALIDATION */}
              <div className="space-y-2 relative">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-slate-400 font-bold uppercase tracking-wider">
                    Recipient Player Email (Optional - Lock to player)
                  </label>
                  <span className="text-[10px] font-bold text-brand-lime bg-brand-lime/10 border border-brand-lime/30 px-2 py-0.5 rounded-full">
                    {eligibleVoucherPlayers.length} Verified Club {eligibleVoucherPlayers.length === 1 ? 'Player' : 'Players'}
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={voucherRecipientEmail}
                    onFocus={() => setIsVoucherPlayerDropdownOpen(true)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setVoucherRecipientEmail(val);
                      setVoucherPlayerSearchQuery(val);
                      setIsVoucherPlayerDropdownOpen(true);
                      const exactMatch = eligibleVoucherPlayers.find(
                        (p) => p.email === val.trim().toLowerCase()
                      );
                      setVoucherRecipientName(exactMatch ? exactMatch.name : '');
                    }}
                    placeholder={`Search by name or email (${activeVoucherCompany?.name || 'All Venues'})...`}
                    className={`w-full min-h-[44px] bg-slate-900 border rounded-xl pl-10 pr-20 py-2.5 text-white focus:outline-none transition-all ${
                      matchedEligibleVoucherPlayer
                        ? 'border-emerald-500/60 focus:border-emerald-400'
                        : isVoucherRecipientUnverified
                        ? 'border-rose-500/60 focus:border-rose-400'
                        : 'border-slate-800 focus:border-brand-lime'
                    }`}
                  />

                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {voucherRecipientEmail && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoucherRecipientEmail('');
                          setVoucherRecipientName('');
                          setVoucherPlayerSearchQuery('');
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        title="Clear recipient player"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsVoucherPlayerDropdownOpen((prev) => !prev)}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                    >
                      {isVoucherPlayerDropdownOpen ? 'Hide' : 'Browse'}
                    </button>
                  </div>
                </div>

                {/* Searchable Dropdown List of Eligible Players (Mobile & Tablet Responsive) */}
                {isVoucherPlayerDropdownOpen && (() => {
                  const q = (voucherPlayerSearchQuery || voucherRecipientEmail).trim().toLowerCase();
                  const matchingEligible = eligibleVoucherPlayers.filter(
                    (p) => !q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)
                  );
                  const matchingIneligibleUsers = q
                    ? users
                        .filter((u) => {
                          const uEmail = (u.email || '').trim().toLowerCase();
                          if (!uEmail || eligibleVoucherPlayers.some((ep) => ep.email === uEmail)) return false;
                          return (
                            (u.name && u.name.toLowerCase().includes(q)) ||
                            uEmail.includes(q)
                          );
                        })
                        .slice(0, 5)
                    : [];

                  return (
                    <div className="rounded-2xl bg-slate-950 border border-slate-700/80 shadow-2xl overflow-hidden max-h-56 overflow-y-auto divide-y divide-slate-800/70 z-30">
                      <div className="px-3 py-2 bg-slate-900/90 flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                        <span>
                          Verified Players ({activeVoucherCompany?.name || 'All Venues'})
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsVoucherPlayerDropdownOpen(false)}
                          className="text-slate-400 hover:text-white cursor-pointer"
                        >
                          Close
                        </button>
                      </div>

                      {matchingEligible.length === 0 && matchingIneligibleUsers.length === 0 ? (
                        <div className="p-4 text-center text-slate-400 text-xs">
                          No players found matching &ldquo;{voucherRecipientEmail}&rdquo; with court reservations or Open Play history at {activeVoucherCompany?.name || 'this club'}.
                        </div>
                      ) : (
                        <>
                          {matchingEligible.slice(0, 25).map((player) => {
                            const isSelected = cleanVoucherRecipientEmail === player.email;
                            return (
                              <button
                                key={player.email}
                                type="button"
                                onClick={() => {
                                  setVoucherRecipientEmail(player.email);
                                  setVoucherRecipientName(player.name);
                                  setVoucherPlayerSearchQuery('');
                                  setIsVoucherPlayerDropdownOpen(false);
                                }}
                                className={`w-full min-h-[48px] px-3.5 py-2.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 hover:bg-slate-900 transition-colors cursor-pointer ${
                                  isSelected ? 'bg-brand-lime/10' : ''
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-white text-xs truncate flex items-center gap-1.5">
                                    <span>{player.name}</span>
                                    {isSelected && <CheckCircle className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-400 truncate">{player.email}</div>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                  {player.courtBookingsCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[10px] font-bold">
                                      🎾 {player.courtBookingsCount} {player.courtBookingsCount === 1 ? 'Court' : 'Courts'}
                                    </span>
                                  )}
                                  {player.openPlayCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-brand-lime/15 border border-brand-lime/30 text-brand-lime text-[10px] font-bold">
                                      🏓 {player.openPlayCount} Open Play
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}

                          {matchingIneligibleUsers.map((u) => (
                            <button
                              key={u.email}
                              type="button"
                              onClick={() => {
                                setVoucherRecipientEmail(u.email);
                                setVoucherRecipientName(u.name || '');
                                setIsVoucherPlayerDropdownOpen(false);
                              }}
                              className="w-full min-h-[48px] px-3.5 py-2.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 bg-rose-950/15 hover:bg-rose-950/30 transition-colors cursor-pointer opacity-80"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-300 text-xs truncate">{u.name || 'Registered User'}</div>
                                <div className="text-[11px] font-mono text-slate-500 truncate">{u.email}</div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-bold shrink-0">
                                No history at this club
                              </span>
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Verified Customer Confirmation Banner */}
                {matchedEligibleVoucherPlayer && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-emerald-300 truncate">
                          Verified Customer: {matchedEligibleVoucherPlayer.name}
                        </div>
                        <div className="text-[10px] text-slate-300">
                          {matchedEligibleVoucherPlayer.courtBookingsCount} Court Reservation(s) •{' '}
                          {matchedEligibleVoucherPlayer.openPlayCount} Open Play Registration(s) at{' '}
                          {activeVoucherCompany?.name || 'Partner Venues'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Unverified Customer Warning Banner */}
                {isVoucherRecipientUnverified && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-rose-300">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 text-[11px] leading-relaxed">
                      <div className="font-extrabold text-rose-300">
                        Unverified Club Customer
                      </div>
                      <p className="text-slate-300">
                        <strong className="text-white font-mono">{voucherRecipientEmail.trim()}</strong> has not previously reserved a court or joined an Open Play session at{' '}
                        <strong className="text-white">{activeVoucherCompany?.name || 'this facility'}</strong>. Please select a verified player above or clear this field to issue an unlocked voucher.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Max Redemption Uses
                  </label>
                  <input
                    type="number"
                    value={voucherMaxUses}
                    onChange={(e) => setVoucherMaxUses(Number(e.target.value))}
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-bold rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Valid For (Days)
                  </label>
                  <input
                    type="number"
                    value={voucherExpiryDays}
                    onChange={(e) => setVoucherExpiryDays(Number(e.target.value))}
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-bold rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>

              {/* Minimum Requirements */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Min Booking Spend (₱)
                  </label>
                  <input
                    type="number"
                    value={voucherMinSpendInput}
                    onChange={(e) => setVoucherMinSpendInput(e.target.value)}
                    placeholder="Optional (e.g. 800)"
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-bold rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 font-bold uppercase tracking-wider mb-1.5">
                    Min Booking Hours
                  </label>
                  <input
                    type="number"
                    value={voucherMinSlotsInput}
                    onChange={(e) => setVoucherMinSlotsInput(e.target.value)}
                    placeholder="Optional (e.g. 2)"
                    className="w-full min-h-[44px] bg-slate-900 border border-slate-800 text-white font-bold rounded-xl px-4 py-2.5 focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setVoucherModalOpen(false)}
                  className="flex-1 min-h-[44px] py-3 rounded-xl bg-slate-900 text-slate-300 font-bold text-xs hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isVoucherRecipientUnverified}
                  className="flex-1 min-h-[44px] py-3 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-lg shadow-brand-lime/20"
                >
                  Save & Issue Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {gcashModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/75 backdrop-blur-sm transition-all overflow-y-auto">
          <div className="w-full max-w-lg glass-panel rounded-3xl p-6 border border-slate-800 shadow-2xl relative animate-scale-up text-left my-8">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            <div className="flex justify-between items-center pb-4 border-b border-dark-border mb-5">
              <div>
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <Shield className="w-4.5 h-4.5 text-brand-lime" />
                  {(settingsModalType === 'global' ? globalGcashNameSetting : editingAccountId) ? 'Edit GCash Payment Details' : 'Add GCash Payment Details'}
                </h3>
                <span className="text-xs font-black uppercase tracking-wider text-slate-500 block mt-1">
                  {settingsModalType === 'global' ? 'System Fallback Credentials' : 'Your Personal Credentials'}
                </span>
              </div>
              <button
                onClick={() => setGcashModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5">
              {settingsValidationError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-300 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{settingsValidationError}</span>
                </div>
              )}

              {/* Payment Label / Purpose Name */}
              {settingsModalType === 'my' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                    Payment / Account Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Court Booking GCash, Open Play Entry Account, Tournament Account"
                    value={paymentNameSetting}
                    onChange={(e) => setPaymentNameSetting(e.target.value)}
                    className="w-full bg-slate-900/60 border border-dark-border text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all"
                  />
                  <p className="text-[10px] text-slate-500">
                    Descriptive label to help identify this GCash account (e.g., Court Reservations, Open Play).
                  </p>
                </div>
              )}

              {/* Account Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  GCash Account Name
                </label>
                <input
                  type="text"
                  placeholder="Juan Dela Cruz"
                  value={gcashNameSetting}
                  onChange={(e) => setGcashNameSetting(e.target.value)}
                  className="w-full bg-slate-900/60 border border-dark-border text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all"
                />
              </div>

              {/* Mobile Number */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  GCash Mobile Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. 0917 123 4567"
                  value={gcashNumberSetting}
                  onChange={(e) => setGcashNumberSetting(e.target.value)}
                  className="w-full bg-slate-900/60 border border-dark-border text-slate-200 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all"
                />
              </div>

              {/* QR Upload Screenshot */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  GCash QR Code Screenshot
                </label>
                
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="w-28 h-28 rounded-xl bg-slate-955 border border-slate-800 flex items-center justify-center overflow-hidden flex-shrink-0 select-none shadow">
                    {gcashQrCodeSetting ? (
                      <img src={gcashQrCodeSetting} alt="GCash QR Preview" className="w-full h-full object-contain" />
                    ) : (
                      <div className="text-center text-slate-500 p-2">
                        <span className="text-xl block mb-1">📲</span>
                        <span className="text-xs font-bold">No Image</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-2 w-full">
                    <div className="relative group rounded-xl border border-dashed border-slate-800 hover:border-slate-700 bg-slate-900/20 p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleGcashQrUpload}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                      />
                      <Plus className="w-4 h-4 text-slate-500 mb-1 group-hover:text-brand-lime transition-colors" />
                      <span className="text-xs text-slate-350 font-bold block">Upload QR Screenshot</span>
                      <span className="text-[8.5px] text-slate-500 block">PNG, JPG format</span>
                    </div>

                    {gcashQrCodeSetting && (
                      <button
                        type="button"
                        onClick={() => setGcashQrCodeSetting('')}
                        className="py-1.5 px-2.5 border border-red-955 bg-red-955/10 text-red-400 hover:bg-red-900 hover:text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                      >
                        Remove Image
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-5 border-t border-dark-border mt-6">
              <button
                type="button"
                onClick={() => setGcashModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-800 text-slate-400 hover:text-white transition-all font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCheckoutSettings}
                disabled={settingsSaveLoading}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-dark-bg bg-brand-lime hover:bg-[#a6e224] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-brand-lime/10 cursor-pointer"
              >
                {settingsSaveLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                  </>
                ) : (
                  'Save Settings'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT RESERVATION DETAILS MODAL */}
      {editingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md transition-all animate-fade-in overflow-y-auto">
          <div className="w-full max-w-3xl glass-panel rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-2xl relative animate-scale-up text-left my-8 max-h-[90vh] flex flex-col justify-between">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            <div>
              <div className="flex justify-between items-center pb-4 border-b border-dark-border mb-6">
                <div>
                  <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                    <Edit2 className="w-5 h-5 text-brand-lime" /> Edit Reservation Details
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Modify reservation date, court schedule slots, and booking status for this customer.
                  </p>
                </div>
                <button
                  onClick={() => setEditingBooking(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-6">
                {/* Top Settings Controls Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Client Summary */}
                  <div className="bg-dark-bg/60 border border-dark-border p-3.5 rounded-2xl flex flex-col justify-center">
                    <div className="text-[10px] uppercase font-extrabold tracking-wider text-slate-500 mb-1">Reservation Client</div>
                    <div className="font-bold text-white text-xs truncate">{editingBooking.user?.name || 'Anonymous'}</div>
                    <div className="text-slate-400 text-[11px] truncate mt-0.5">{editingBooking.user?.email || 'N/A'}</div>
                  </div>

                  {/* 1. Date Picker */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-brand-lime" /> Booking Date
                    </label>
                    <input
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full bg-dark-bg border border-dark-border text-slate-300 rounded-2xl px-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all cursor-pointer font-medium"
                      style={{ colorScheme: 'dark' }}
                    />
                  </div>

                  {/* 2. Status Select */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Filter className="w-3.5 h-3.5 text-brand-lime" /> Booking Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as 'pending' | 'approved' | 'cancelled')}
                      className="w-full bg-dark-bg border border-dark-border text-slate-300 rounded-2xl px-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all cursor-pointer font-medium"
                    >
                      <option value="pending">Pending Approval</option>
                      <option value="approved">Approved</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>

                {/* 3. Time Slots Toggle Grid */}
                <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                      <Clock className="w-3.5 h-3.5 text-brand-lime" /> Court Schedule Slots ({editSlots.length} hours reserved)
                    </label>
                    <span className="text-xs text-slate-400 font-medium">
                      Date: <strong className="text-brand-lime">{editDate}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[280px] overflow-y-auto pr-1">
                    {(() => {
                      const otherBookedSlots = bookings
                        .filter(
                          (b) =>
                            b.id !== editingBooking.id &&
                            b.bookingId !== editingBooking.id &&
                            b.courtId === editingBooking.courtId &&
                            b.date === editDate &&
                            b.status !== 'cancelled'
                        )
                        .flatMap((b) => b.slots || []);

                      return SLOTS.map((slot, idx) => {
                        const bCourt = courts.find(c => c.id === editingBooking.courtId);
                        const dayPrice = bCourt ? bCourt.dayPrice : 100;
                        const nightPrice = bCourt ? bCourt.nightPrice : 150;
                        const price = getSlotPrice(slot.startHour, dayPrice, nightPrice);
                        const isSelected = editSlots.includes(slot.time);
                        const isBookedByOther = otherBookedSlots.includes(slot.time);

                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={isBookedByOther}
                            onClick={() => handleToggleEditSlot(slot.time)}
                            className={`py-2.5 px-3 rounded-xl border text-left text-xs transition-all relative flex justify-between items-center ${
                              isBookedByOther
                                ? 'bg-slate-950/80 border-slate-850 text-slate-600 cursor-not-allowed opacity-65'
                                : isSelected
                                ? 'bg-brand-lime text-dark-bg border-brand-lime font-bold shadow-md'
                                : 'bg-dark-bg/60 border-dark-border text-slate-300 hover:bg-dark-hover cursor-pointer'
                            }`}
                          >
                            <span className="truncate pr-1">{slot.time.split(' - ')[0]}</span>
                            {isBookedByOther ? (
                              <span className="text-[10px] font-extrabold text-red-400/90 uppercase tracking-wider bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded">
                                Booked
                              </span>
                            ) : (
                              <span className={`text-xs font-extrabold ${isSelected ? 'text-dark-bg/85 font-sans' : 'text-brand-lime'}`}>
                                ₱{price}
                              </span>
                            )}
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Modal Actions */}
            <div className="flex gap-3 mt-8 pt-5 border-t border-dark-border">
              <button
                onClick={() => setEditingBooking(null)}
                className="flex-1 py-3.5 rounded-2xl text-xs font-extrabold text-slate-400 border border-dark-border hover:bg-slate-900 transition-all cursor-pointer uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={actionLoading !== null}
                className="flex-1 py-3.5 rounded-2xl text-xs font-extrabold text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer flex justify-center items-center gap-2 shadow-lg shadow-brand-lime/20 uppercase tracking-wider"
              >
                {actionLoading !== null ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-dark-bg" /> Updating...
                  </>
                ) : (
                  'Save Reservation Changes'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* COURT CREATE/EDIT MODAL */}
      {courtModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/75 backdrop-blur-sm transition-all animate-fade-in">
          <div className="w-full max-w-4xl bg-dark-bg border border-slate-800 rounded-3xl p-6 md:p-8 overflow-hidden shadow-2xl shadow-black/90 z-10 animate-scale-up text-left">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            <div className="flex flex-wrap justify-between items-center pb-4 border-b border-dark-border mb-5 gap-3">
              <h3 className="text-lg font-normal text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-brand-lime" />
                {editingCourt ? 'Edit Court Details' : 'Create New Court'}
              </h3>

              <div className="flex items-center gap-4">
                {/* Publish Court Toggle (Bigger & Prominent) */}
                <label className={`inline-flex items-center gap-3 cursor-pointer select-none px-4 py-2 rounded-xl transition-all border ${
                  courtPublished 
                    ? 'bg-brand-lime/15 border-brand-lime/40 text-brand-lime shadow-sm shadow-brand-lime/10' 
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}>
                  <span className="text-sm font-normal tracking-wide">
                    {courtPublished ? 'Published' : 'Draft'}
                  </span>
                  <div className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={courtPublished}
                      onChange={(e) => setCourtPublished(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-450 after:border-slate-350 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-lime peer-checked:after:bg-dark-bg peer-checked:after:border-brand-lime"></div>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => setCourtModalOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {courtFormError && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-2.5 rounded-xl text-xs font-normal mb-4 text-left animate-shake">
                {courtFormError}
              </div>
            )}

            <div className="space-y-6 max-h-[62vh] overflow-y-auto pr-2">
              
              {/* CARD 1: BASIC INFORMATION */}
              <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-4">
                <h4 className="text-sm font-normal text-white uppercase tracking-wider border-b border-slate-800/50 pb-2">
                  Basic Information
                </h4>
                
                {/* Court Name */}
                <div className="space-y-1.5 text-left">
                  <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">
                    Court Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={courtName}
                    onChange={(e) => setCourtName(e.target.value)}
                    placeholder="e.g., Championship Court A"
                    className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-sm font-normal focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* Surface Type Dropdown */}
                <div className="space-y-1.5 text-left">
                  <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">
                    Surface Type <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCourtTypeOpen(!isCourtTypeOpen);
                        setIsCourtGcashOpen(false);
                        setIsCourtRegionOpen(false);
                        setIsCourtProvinceOpen(false);
                        setIsCourtCityOpen(false);
                        setIsCourtBarangayOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-sm font-normal text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer"
                    >
                      <span className="truncate">
                        {courtType || 'Select Surface Type...'}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isCourtTypeOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                    </button>

                    {isCourtTypeOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsCourtTypeOpen(false)} />
                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                          {[
                            "Premium Indoor Plexicushion",
                            "Cushioned Acrylic (Outdoor)",
                            "Hard Acrylic / SportMaster",
                            "Interlocking Modular Polymer Tiles",
                            "Polyurethane Rubber Court (Indoor)",
                            "Polished Concrete (Indoor)",
                            "Painted Asphalt / Concrete (Outdoor)",
                            "Synthetic Turf / Short Pile Grass"
                          ].map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => {
                                setCourtType(st);
                                setIsCourtTypeOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                courtType === st ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{st}</span>
                              {courtType === st && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 font-normal">Select the court surface material and playing condition.</p>
                </div>

                {/* Assign GCash Account */}
                <div className="space-y-1.5 text-left">
                  <label className="text-sm font-normal text-slate-300 uppercase tracking-wider flex items-center justify-between">
                    <span>Assign GCash Payment Destination</span>
                    {courtGcashAccountId && (
                      <span className="text-xs font-normal text-brand-lime uppercase">Custom Destination Active</span>
                    )}
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCourtGcashOpen(!isCourtGcashOpen);
                        setIsCourtTypeOpen(false);
                        setIsCourtRegionOpen(false);
                        setIsCourtProvinceOpen(false);
                        setIsCourtCityOpen(false);
                        setIsCourtBarangayOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-sm font-normal text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer"
                    >
                      <span className="truncate">
                        {(() => {
                          const found = personalAccounts.find((a) => a.id === courtGcashAccountId);
                          if (found) {
                            return `${found.paymentName ? `${found.paymentName} — ` : ''}${found.gcashName} (${found.gcashNumber})`;
                          }
                          return '-- Use Default Choice --';
                        })()}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isCourtGcashOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                    </button>

                    {isCourtGcashOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsCourtGcashOpen(false)} />
                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                          <button
                            type="button"
                            onClick={() => {
                              setCourtGcashAccountId('');
                              setIsCourtGcashOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                              !courtGcashAccountId ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            <span>-- Use Default Choice --</span>
                            {!courtGcashAccountId && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                          </button>
                          {personalAccounts.map((a) => {
                            const labelText = `${a.paymentName ? `${a.paymentName} — ` : ''}${a.gcashName} (${a.gcashNumber})`;
                            const isSelected = courtGcashAccountId === a.id;
                            return (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => {
                                  setCourtGcashAccountId(a.id);
                                  setIsCourtGcashOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                  isSelected ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <span className="truncate">{labelText}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 font-normal">
                    Select which configured GCash account receives reservation payments for this court. If none is assigned, the client owner's primary account details (or fallback) are shown.
                  </p>
                </div>
              </div>

              {/* CARD 2: PRICING */}
              <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-4">
                <h4 className="text-sm font-normal text-white uppercase tracking-wider border-b border-slate-800/50 pb-2">
                  Pricing Rates
                </h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                  {/* Day Price */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">
                      Day Rate (5:00 AM – 6:00 PM)
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-normal text-sm">
                        ₱ PHP
                      </span>
                      <input
                        type="number"
                        required
                        value={courtDayPrice}
                        onChange={(e) => setCourtDayPrice(Number(e.target.value))}
                        placeholder="100"
                        className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl pl-18 pr-4 py-3 text-sm focus:outline-none focus:border-brand-lime transition-all font-normal"
                      />
                    </div>
                  </div>

                  {/* Night Price */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">
                      Night Rate (6:00 PM – 10:00 PM)
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-normal text-sm">
                        ₱ PHP
                      </span>
                      <input
                        type="number"
                        required
                        value={courtNightPrice}
                        onChange={(e) => setCourtNightPrice(Number(e.target.value))}
                        placeholder="150"
                        className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl pl-18 pr-4 py-3 text-sm focus:outline-none focus:border-brand-lime transition-all font-normal"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-400 font-normal leading-relaxed italic bg-slate-950/20 p-3 rounded-xl border border-slate-800/40">
                  These rates are automatically applied based on the customer's selected booking time.
                </p>
              </div>

              {/* CARD 3: COURT ADDRESS */}
              <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-4 text-left">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2 flex-wrap gap-2">
                  <h4 className="text-sm font-normal text-white uppercase tracking-wider">
                    Court Address
                  </h4>
                  {myCompany && (myCompany.address || myCompany.addressLine1) && (
                    <button
                      type="button"
                      onClick={handleAutofillFromCompanyAddress}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-normal transition-all cursor-pointer shadow-sm hover:scale-[1.02] ${
                        autofillAddressSuccess
                          ? 'bg-brand-emerald/20 border border-brand-emerald text-brand-emerald'
                          : 'bg-brand-lime/10 border border-brand-lime/30 text-brand-lime hover:bg-brand-lime hover:text-dark-bg'
                      }`}
                    >
                      {autofillAddressSuccess ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Address Applied!</span>
                        </>
                      ) : (
                        <>
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Use Facility Address</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Region select */}
                <div className="space-y-1.5">
                  <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Region <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCourtRegionOpen(!isCourtRegionOpen);
                        setIsCourtProvinceOpen(false);
                        setIsCourtCityOpen(false);
                        setIsCourtBarangayOpen(false);
                        setIsCourtTypeOpen(false);
                        setIsCourtGcashOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-sm font-normal text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer"
                    >
                      <span className="truncate">
                        {regions.find((r) => r.code === selectedRegion)?.name || regionName || 'Select Region'}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isCourtRegionOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                    </button>

                    {isCourtRegionOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsCourtRegionOpen(false)} />
                        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                          <button
                            type="button"
                            onClick={() => {
                              handleRegionChange('');
                              setIsCourtRegionOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                              !selectedRegion ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            <span>Select Region</span>
                            {!selectedRegion && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                          </button>
                          {regions.map((r) => (
                            <button
                              key={r.code}
                              type="button"
                              onClick={() => {
                                handleRegionChange(r.code);
                                setIsCourtRegionOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                selectedRegion === r.code ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{r.name}</span>
                              {selectedRegion === r.code && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Province select (only if provinces exist for the region) */}
                {selectedRegion && provinces.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Province</label>
                    <div className="relative">
                      <button
                        type="button"
                        disabled={!selectedRegion}
                        onClick={() => {
                          setIsCourtProvinceOpen(!isCourtProvinceOpen);
                          setIsCourtRegionOpen(false);
                          setIsCourtCityOpen(false);
                          setIsCourtBarangayOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-sm font-normal text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <span className="truncate">
                          {provinces.find((p) => p.code === selectedProvince)?.name || provinceName || 'Select Province'}
                        </span>
                        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isCourtProvinceOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                      </button>

                      {isCourtProvinceOpen && selectedRegion && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setIsCourtProvinceOpen(false)} />
                          <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                            <button
                              type="button"
                              onClick={() => {
                                handleProvinceChange('');
                                setIsCourtProvinceOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                !selectedProvince ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span>Select Province</span>
                              {!selectedProvince && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                            </button>
                            {provinces.map((p) => (
                              <button
                                key={p.code}
                                type="button"
                                onClick={() => {
                                  handleProvinceChange(p.code);
                                  setIsCourtProvinceOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                  selectedProvince === p.code ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <span className="truncate">{p.name}</span>
                                {selectedProvince === p.code && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Municipality & Barangay dropdowns */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Municipality / City <span className="text-red-500">*</span></label>
                    {selectedRegion && cities.length > 0 ? (
                      <div className="relative">
                        <button
                          type="button"
                          disabled={!selectedRegion}
                          onClick={() => {
                            setIsCourtCityOpen(!isCourtCityOpen);
                            setIsCourtRegionOpen(false);
                            setIsCourtProvinceOpen(false);
                            setIsCourtBarangayOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-sm font-normal text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <span className="truncate">
                            {cities.find((c) => c.code === selectedCity)?.name || cityName || 'Select Municipality/City'}
                          </span>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isCourtCityOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                        </button>

                        {isCourtCityOpen && selectedRegion && (
                          <>
                            <div className="fixed inset-0 z-40" onClick={() => setIsCourtCityOpen(false)} />
                            <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                              <button
                                type="button"
                                onClick={() => {
                                  handleCityChange('');
                                  setIsCourtCityOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                  !selectedCity ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <span>Select Municipality/City</span>
                                {!selectedCity && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                              </button>
                              {cities.map((c) => (
                                <button
                                  key={c.code}
                                  type="button"
                                  onClick={() => {
                                    handleCityChange(c.code);
                                    setIsCourtCityOpen(false);
                                  }}
                                  className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                    selectedCity === c.code ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="truncate">{c.name}</span>
                                  {selectedCity === c.code && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={cityName}
                        onChange={(e) => setCityName(e.target.value)}
                        placeholder="Enter City / Municipality"
                        className="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-brand-lime transition-all font-normal shadow-inner"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Barangay <span className="text-red-500">*</span></label>
                    {selectedCity && barangays.length > 0 ? (
                      <div className="relative">
                        <button
                          type="button"
                          disabled={!selectedCity}
                          onClick={() => {
                            setIsCourtBarangayOpen(!isCourtBarangayOpen);
                            setIsCourtRegionOpen(false);
                            setIsCourtProvinceOpen(false);
                            setIsCourtCityOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-2 bg-[#050711] border border-slate-800 rounded-xl p-3 text-sm font-normal text-white focus:outline-none hover:border-brand-lime/50 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <span className="truncate">
                            {barangays.find((b) => b.code === selectedBarangay)?.name || barangayName || 'Select Barangay'}
                          </span>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform shrink-0 ${isCourtBarangayOpen ? 'rotate-180 text-brand-lime' : ''}`} />
                        </button>

                        {isCourtBarangayOpen && selectedCity && (
                          <>
                            <div className="fixed inset-0 z-40" onClick={() => setIsCourtBarangayOpen(false)} />
                            <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                              <button
                                type="button"
                                onClick={() => {
                                  handleBarangayChange('');
                                  setIsCourtBarangayOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                  !selectedBarangay ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <span>Select Barangay</span>
                                {!selectedBarangay && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                              </button>
                              {barangays.map((b) => (
                                <button
                                  key={b.code}
                                  type="button"
                                  onClick={() => {
                                    handleBarangayChange(b.code);
                                    setIsCourtBarangayOpen(false);
                                  }}
                                  className={`w-full text-left px-3 py-2 rounded-xl text-sm font-normal flex items-center justify-between cursor-pointer transition-all ${
                                    selectedBarangay === b.code ? 'bg-brand-lime/10 text-brand-lime' : 'text-slate-300 hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="truncate">{b.name}</span>
                                  {selectedBarangay === b.code && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={barangayName}
                        onChange={(e) => setBarangayName(e.target.value)}
                        placeholder="Enter Barangay"
                        className="w-full bg-slate-950 border border-slate-700 text-white rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-brand-lime transition-all font-normal shadow-inner"
                      />
                    )}
                  </div>
                </div>

                {/* Address Line 1 */}
                <div className="space-y-1.5">
                  <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Street Address (Address 1) <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={courtAddressLine1}
                    onChange={(e) => setCourtAddressLine1(e.target.value)}
                    placeholder="e.g., 123 Pickleball Lane"
                    className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-sm font-normal focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* Address Line 2 */}
                <div className="space-y-1.5">
                  <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Apt, Suite, Unit, etc. (Address 2 - Optional)</label>
                  <input
                    type="text"
                    value={courtAddressLine2}
                    onChange={(e) => setCourtAddressLine2(e.target.value)}
                    placeholder="e.g., Phase 2, Court B"
                    className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-sm font-normal focus:outline-none focus:border-brand-lime transition-all"
                  />
                </div>

                {/* Postal Code & Country */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Postal Code <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      required
                      value={courtPostalCode}
                      onChange={(e) => setCourtPostalCode(e.target.value)}
                      placeholder="e.g., 1600"
                      className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-sm font-normal focus:outline-none focus:border-brand-lime transition-all"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-normal text-slate-300 uppercase tracking-wider">Country</label>
                    <input
                      type="text"
                      required
                      value={courtCountry}
                      onChange={(e) => setCourtCountry(e.target.value)}
                      placeholder="e.g., Philippines"
                      className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all"
                    />
                  </div>
                </div>

                {/* Interactive Map Pinning & Google Maps Link */}
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-lime" />
                        Pin Exact Court Location <span className="text-red-500">*</span>
                      </span>
                      <span className="text-[10px] text-brand-lime font-medium">Click map to drop / drag pin</span>
                    </label>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Search any landmark or city, click on the map, or drag the green pin marker to pinpoint your court's exact spot.
                    </p>
                  </div>

                  {/* In-Page Interactive Map Picker */}
                  <InteractiveMapPicker
                    latitude={courtLatitude}
                    longitude={courtLongitude}
                    courtAddress={courtConstructedFallbackAddress}
                    mapUrl={courtMapUrl}
                    onChange={(lat, lng, url) => {
                      setCourtLatitude(lat);
                      setCourtLongitude(lng);
                      setCourtMapUrl(url);
                    }}
                  />

                  {/* Manual Link / Coordinates Input */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-800/60">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Google Maps URL / Coordinates (Auto-generated from Pin)
                      </label>
                      {courtMapUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setCourtMapUrl('');
                            setCourtLatitude(null);
                            setCourtLongitude(null);
                          }}
                          className="text-[10px] font-bold text-slate-400 hover:text-red-400 transition-colors flex items-center gap-1"
                        >
                          <X className="w-3 h-3" />
                          Reset Pin
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={courtMapUrl}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCourtMapUrl(val);
                          const parsed = parseGoogleMapsUrl(val, courtConstructedFallbackAddress);
                          if (parsed.coordinates) {
                            setCourtLatitude(parsed.coordinates.lat);
                            setCourtLongitude(parsed.coordinates.lng);
                          }
                        }}
                        placeholder="Auto-generated from map pin or paste Google Maps URL/iframe"
                        className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-2.5 pr-10 text-xs focus:outline-none focus:border-brand-lime transition-all"
                      />
                      {courtMapUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setCourtMapUrl('');
                            setCourtLatitude(null);
                            setCourtLongitude(null);
                          }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-all p-1"
                          title="Clear link"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      💡 <strong>Tip:</strong> You can also paste an existing Google Maps URL or raw coordinates (e.g., <code>13.6218, 123.1948</code>) to automatically move the interactive map pin above.
                    </p>
                  </div>
                </div>
              </div>

              {/* CARD 4: COURT PHOTOS */}
              <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-4 text-left">
                <h4 className="text-sm font-normal text-white uppercase tracking-wider border-b border-slate-800/50 pb-2">
                  Court Photos
                </h4>
                
                {/* Drag and Drop Zone */}
                <div
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  className={`w-full flex flex-col items-center justify-center border-2 border-dashed rounded-xl py-8 px-4 cursor-pointer transition-all relative ${
                    dragActive 
                      ? 'border-brand-lime bg-brand-lime/10' 
                      : 'border-dark-border hover:border-brand-lime hover:bg-slate-900/30'
                  }`}
                >
                  <svg className="w-8 h-8 text-slate-400 mb-3 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span className="text-sm font-normal text-slate-300 text-center">Drag & Drop Court Photos here</span>
                  <span className="text-xs text-slate-400 mt-1 mb-3 font-normal">
                    JPG, PNG, WEBP supported • Convert DNG/RAW photos to JPG before uploading
                  </span>
                  
                  <label className="px-4 py-2 bg-slate-800 border border-slate-700 text-white rounded-lg text-sm font-normal hover:bg-slate-750 transition-all cursor-pointer">
                    Browse Files
                    <input
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Preview Grid with Reorder / Cover actions */}
                {courtImages.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-normal text-slate-400 uppercase tracking-widest block">Uploaded Images ({courtImages.length})</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {courtImages.map((src, index) => {
                        const isCover = index === 0;
                        return (
                          <div
                            key={index}
                            draggable
                            onDragStart={(e) => e.dataTransfer.setData('text/plain', index.toString())}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              const draggedIdx = Number(e.dataTransfer.getData('text/plain'));
                              handleImagesDropped(draggedIdx, index);
                            }}
                            className={`relative group rounded-xl overflow-hidden border aspect-video bg-slate-950 flex items-center justify-center transition-all cursor-move ${
                              isCover ? 'border-brand-lime ring-2 ring-brand-lime/25 shadow-lg' : 'border-slate-800'
                            }`}
                          >
                            <img src={src} alt={`Preview ${index + 1}`} className="w-full h-full object-cover select-none" />
                            
                            {/* Hover overlay panel */}
                            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                              {/* Top row actions */}
                              <div className="flex justify-between items-center w-full">
                                {isCover ? (
                                  <span className="text-xs font-normal uppercase bg-brand-lime text-dark-bg px-2 py-0.5 rounded">
                                    Cover
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleSetCoverImage(index)}
                                    title="Make Cover Image"
                                    className="p-1 rounded bg-slate-900/80 border border-slate-700 text-slate-400 hover:text-brand-lime hover:border-brand-lime cursor-pointer transition-all"
                                  >
                                    <Star className="w-3 h-3" />
                                  </button>
                                )}
                                
                                <button
                                  type="button"
                                  onClick={() => setCourtImages(prev => prev.filter((_, i) => i !== index))}
                                  className="p-1 rounded bg-red-950/85 border border-red-900/30 text-red-400 hover:bg-red-650 hover:text-white cursor-pointer transition-all ml-auto"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>

                              {/* Bottom row: Move actions */}
                              <div className="flex gap-1 justify-center w-full mt-auto">
                                <button
                                  type="button"
                                  disabled={index === 0}
                                  onClick={() => handleMoveImage(index, index - 1)}
                                  className="p-1 rounded bg-slate-900/90 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === courtImages.length - 1}
                                  onClick={() => handleMoveImage(index, index + 1)}
                                  className="p-1 rounded bg-slate-900/90 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Cover visual badge in static mode */}
                            {isCover && (
                              <div className="absolute top-1.5 left-1.5 bg-brand-lime text-dark-bg text-xs font-normal px-2 py-0.5 rounded shadow pointer-events-none z-10 uppercase">
                                Cover
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* CARD 5: EQUIPMENT RENTALS & ADD-ONS */}
              <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-4 text-left">
                <div className="flex justify-between items-center border-b border-slate-800/50 pb-2">
                  <h4 className="text-sm font-normal text-white uppercase tracking-wider">
                    Equipment Rentals & Add-ons
                  </h4>
                  <button
                    type="button"
                    onClick={handleOpenCreateRental}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-normal text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer shadow"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Rental Item
                  </button>
                </div>

                <p className="text-xs text-slate-400 font-normal">Offer optional items (like paddles, ball sets, and locker services) for users to book alongside the court.</p>

                {courtRentals.length === 0 ? (
                  <div className="py-8 text-center border border-dashed border-slate-850 rounded-xl bg-slate-955/10 text-slate-400 text-xs font-normal">
                    No rental items added yet. Click "+ Add Rental Item" to configure.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {courtRentals.map((item) => (
                      <div
                        key={item.id}
                        className={`p-4 rounded-xl border flex gap-3.5 transition-all ${
                          item.enabled 
                            ? 'bg-slate-950/30 border-slate-800 hover:border-slate-700/80' 
                            : 'bg-slate-955/10 border-slate-900 opacity-60'
                        }`}
                      >
                        {/* Rental thumbnail */}
                        <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-xl select-none flex-shrink-0 shadow-inner overflow-hidden">
                          {item.images && item.images.length > 0
                            ? <img src={item.images[0]} alt={item.name} className="w-full h-full object-cover" />
                            : '🏓'}
                        </div>

                        {/* Rental specs */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 justify-between">
                            <span className="font-normal text-white text-sm truncate block">{item.name}</span>
                            
                            {/* Toggle checkbox */}
                            <label className="relative inline-flex items-center cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={item.enabled}
                                onChange={() => handleToggleRentalEnabled(item.id)}
                                className="sr-only peer"
                              />
                              <div className="w-7 h-4 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-450 after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-brand-lime peer-checked:after:bg-dark-bg peer-checked:after:border-brand-lime"></div>
                            </label>
                          </div>

                          <p className="text-xs text-slate-400 font-normal line-clamp-1 mt-0.5">{item.description || 'No description provided.'}</p>
                          
                          <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-900/60 text-xs">
                            <span className="text-brand-lime font-normal font-sans">
                              ₱{item.price} <span className="text-slate-400 font-normal text-xs">/ {item.pricingType.replace('_', ' ')}</span>
                            </span>
                            <span className="text-slate-300 font-normal font-sans">Qty: {item.quantity}</span>
                          </div>

                          {/* Edit / Delete actions */}
                          <div className="flex gap-2 justify-end mt-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditRental(item)}
                              className="text-xs font-normal text-slate-400 hover:text-brand-lime cursor-pointer transition-colors"
                            >
                              Edit
                            </button>
                            <span className="text-slate-800">|</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteRental(item.id)}
                              className="text-xs font-normal text-red-400 hover:text-red-500 cursor-pointer transition-colors"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-end gap-3 mt-6 pt-5 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCourtModalOpen(false)}
                className="px-5 py-2.5 rounded-xl text-sm font-normal text-slate-300 border border-slate-800 hover:bg-slate-900 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCourt}
                disabled={loading}
                className="px-6 py-2.5 rounded-xl text-sm font-normal text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer flex items-center justify-center gap-2 shadow"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Court'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD/EDIT RENTAL ITEM MODAL */}
      {rentalModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-4 bg-black/85 backdrop-blur-sm transition-all animate-fade-in">
          <div className="w-full max-w-md bg-dark-bg border border-slate-800 rounded-3xl p-6 shadow-2xl relative animate-scale-up text-left">
            <div className="absolute inset-0 court-lines opacity-5 pointer-events-none rounded-3xl"></div>
            
            <div className="flex justify-between items-center pb-4 border-b border-slate-800 mb-5">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-brand-lime" />
                {editingRental ? 'Edit Rental Item' : 'Add Rental Item'}
              </h3>
              <button
                onClick={() => setRentalModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto max-h-[62vh] pr-1">
              {/* ── SECTION: Basic Information ── */}
              <div className="space-y-1 pb-1">
                <p className="text-xs font-extrabold text-brand-lime uppercase tracking-widest">Basic Information</p>
              </div>


              {/* Item Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={rentalName}
                  onChange={(e) => setRentalName(e.target.value)}
                  placeholder="e.g., Pickleball Paddle, Ball Set"
                  className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all"
                />
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Description</label>
                <textarea
                  rows={2}
                  value={rentalDescription}
                  onChange={(e) => setRentalDescription(e.target.value)}
                  placeholder="e.g., Professional grade graphite paddle, lightweight."
                  className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all resize-none font-medium"
                />
              </div>

              {/* ── SECTION: Pricing ── */}
              <div className="space-y-1 pt-1 pb-1 border-t border-slate-800/60">
                <p className="text-xs font-extrabold text-brand-lime uppercase tracking-widest pt-2">Pricing</p>
              </div>

              {/* Price & Pricing Type Grid */}
              <div className="grid grid-cols-2 gap-4">
                {/* Price */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Rental Price (PHP)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xs font-bold font-sans">₱</span>
                    <input
                      type="number"
                      value={rentalPrice}
                      onChange={(e) => setRentalPrice(Number(e.target.value))}
                      placeholder="80"
                      className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl pl-7 pr-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all font-sans font-bold"
                    />
                  </div>
                </div>

                {/* Pricing Type */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pricing Type</label>
                  <select
                    value={rentalPricingType}
                    onChange={(e) => setRentalPricingType(e.target.value as 'per_booking' | 'per_hour' | 'per_session')}
                    className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all cursor-pointer font-medium"
                  >
                    <option value="per_booking">Per Booking</option>
                    <option value="per_hour">Per Hour</option>
                    <option value="per_session">Per Session</option>
                  </select>
                </div>
              </div>

              {/* ── SECTION: Inventory ── */}
              <div className="space-y-1 pt-1 pb-1 border-t border-slate-800/60">
                <p className="text-xs font-extrabold text-brand-lime uppercase tracking-widest pt-2">Inventory</p>
              </div>

              {/* Available Quantity */}
              <div className="space-y-1.5 max-w-[180px]">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Available Quantity</label>
                <input
                  type="number"
                  value={rentalQuantity}
                  onChange={(e) => setRentalQuantity(Number(e.target.value))}
                  placeholder="20"
                  className="w-full bg-dark-bg/60 border border-dark-border text-slate-200 rounded-xl px-3.5 py-3 text-xs focus:outline-none focus:border-brand-lime transition-all font-sans font-bold"
                />
              </div>

              {/* ── SECTION: Images ── */}
              <div className="space-y-1 pt-1 pb-1 border-t border-slate-800/60">
                <p className="text-xs font-extrabold text-brand-lime uppercase tracking-widest pt-2">Images</p>
                <p className="text-xs text-slate-500">First image is used as the cover thumbnail. Accepts JPG, PNG, WEBP.</p>
              </div>

              {/* Drag & Drop Zone */}
              <div
                onDragEnter={handleRentalDrag}
                onDragLeave={handleRentalDrag}
                onDragOver={handleRentalDrag}
                onDrop={handleRentalDrop}
                className={`relative border-2 border-dashed rounded-2xl flex flex-col items-center justify-center py-5 gap-2 transition-all cursor-pointer ${
                  rentalDragActive
                    ? 'border-brand-lime bg-brand-lime/10 scale-[1.01]'
                    : 'border-slate-700 hover:border-brand-lime/50 bg-dark-bg/30 hover:bg-brand-lime/5'
                }`}
                onClick={() => document.getElementById('rental-image-file-input')?.click()}
              >
                <input
                  id="rental-image-file-input"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  multiple
                  className="hidden"
                  onChange={handleRentalImageUpload}
                />
                <div className="w-8 h-8 rounded-full bg-brand-lime/10 border border-brand-lime/20 flex items-center justify-center">
                  <svg className="w-4 h-4 text-brand-lime" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                </div>
                <div className="text-center">
                  <p className="text-xs font-bold text-slate-300">
                    {rentalDragActive ? 'Drop images here' : 'Drag & Drop or Browse'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">JPG, PNG, WEBP • Multiple supported</p>
                </div>
                {rentalImages.length > 0 && (
                  <span className="absolute top-2 right-2 text-xs font-bold text-brand-lime bg-brand-lime/10 border border-brand-lime/20 rounded-full px-2 py-0.5">
                    {rentalImages.length} image{rentalImages.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {/* Image Preview Grid */}
              {rentalImages.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {rentalImages.map((img, idx) => (
                    <div
                      key={idx}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('rentalImgIdx', String(idx))}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const from = Number(e.dataTransfer.getData('rentalImgIdx'));
                        handleRentalImagesDropped(from, idx);
                      }}
                      className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-grab group transition-all ${
                        idx === 0 ? 'border-brand-lime' : 'border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <img src={img} alt={`Rental ${idx + 1}`} className="w-full h-full object-cover" />

                      {/* Cover badge */}
                      {idx === 0 && (
                        <div className="absolute top-1 left-1 bg-brand-lime text-dark-bg text-[8px] font-extrabold px-1.5 py-0.5 rounded-full">
                          Cover
                        </div>
                      )}

                      {/* Hover overlay */}
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5">
                        {idx !== 0 && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleRentalSetCover(idx); }}
                            title="Set as Cover"
                            className="text-xs font-bold text-dark-bg bg-brand-lime rounded-full px-2 py-0.5 hover:bg-[#a6e224] transition-colors"
                          >
                            ★ Set Cover
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setRentalImages(prev => prev.filter((_, i) => i !== idx)); }}
                          title="Remove image"
                          className="text-xs font-bold text-white bg-red-500/80 rounded-full px-2 py-0.5 hover:bg-red-600 transition-colors"
                        >
                          ✕ Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ── SECTION: Availability ── */}
              <div className="space-y-1 pt-1 pb-1 border-t border-slate-800/60">
                <p className="text-xs font-extrabold text-brand-lime uppercase tracking-widest pt-2">Availability</p>
              </div>

              {/* Enabled toggle */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRentalEnabled(prev => !prev)}
                  className={`relative w-10 h-5 rounded-full transition-colors duration-200 cursor-pointer flex-shrink-0 ${rentalEnabled ? 'bg-brand-lime' : 'bg-slate-700'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${rentalEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
                <span className="text-xs font-semibold text-slate-300 select-none">
                  {rentalEnabled ? 'Enabled — visible to customers' : 'Disabled — hidden from customers'}
                </span>
              </div>
            </div>

            {/* Bottom Rental Modal Actions */}
            <div className="flex gap-3 mt-6 pt-5 border-t border-slate-800">
              <button
                onClick={() => setRentalModalOpen(false)}
                className="flex-1 py-3 rounded-xl text-xs font-bold text-slate-400 border border-slate-800 hover:bg-slate-900 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveRental}
                className="flex-1 py-3 rounded-xl text-xs font-bold text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer"
              >
                Save Rental Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT COMPANY MODAL */}
      {/* ONBOARD SUCCESS FLOATING TOAST NOTIFICATION */}
      {inviteSuccessToastInfo && (
        <div className="fixed top-5 right-5 z-[9999] max-w-lg w-[calc(100vw-2.5rem)] animate-fade-in shadow-2xl">
          <div className="p-4 rounded-2xl bg-slate-900/95 border border-brand-lime/60 backdrop-blur-xl shadow-2xl text-left space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-brand-lime shrink-0" />
                <span className="text-xs font-bold text-white">
                  Company Onboarded & Invite Dispatched!
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInviteSuccessToastInfo(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Successfully registered <strong className="text-white">{inviteSuccessToastInfo.companyName}</strong> and dispatched Client Admin credentials to <span className="text-brand-lime font-mono">{inviteSuccessToastInfo.email}</span>.
            </p>
            <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950 border border-slate-800">
              <input
                type="text"
                readOnly
                value={inviteSuccessToastInfo.link}
                className="bg-transparent text-[11px] font-mono text-slate-300 w-full outline-none select-all"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(inviteSuccessToastInfo.link);
                  setHasCopiedToastInvite(true);
                  setTimeout(() => setHasCopiedToastInvite(false), 3000);
                }}
                className="px-3 py-1.5 rounded-lg bg-brand-lime text-slate-950 text-xs font-black shrink-0 hover:bg-[#a6e224] transition-all flex items-center gap-1 cursor-pointer"
              >
                {hasCopiedToastInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{hasCopiedToastInvite ? 'Copied!' : 'Copy Link'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SEND CUSTOM EMAIL MODAL */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-panel border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative text-left">
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Mail className="w-5 h-5 text-brand-lime" />
                Send Email Notification
              </h3>
              <button
                onClick={() => setEmailModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleDispatchEmail} className="space-y-4">
              {/* Recipient Email */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Recipient Email
                </label>
                <input
                  type="email"
                  required
                  value={emailToAddress}
                  onChange={(e) => setEmailToAddress(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-dark-border text-white rounded-xl text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20"
                />
              </div>

              {/* Template Quick Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Pre-made Template
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { id: 'custom', label: 'Custom' },
                    { id: 'approval', label: 'Approved' },
                    { id: 'cancellation', label: 'Cancelled' },
                    { id: 'reminder', label: 'Reminder' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleTemplateChange(t.id as any)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        emailTemplateType === t.id
                          ? 'bg-brand-lime text-dark-bg font-extrabold'
                          : 'bg-slate-900 border border-dark-border text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Email Subject
                </label>
                <input
                  type="text"
                  required
                  value={emailSubjectInput}
                  onChange={(e) => setEmailSubjectInput(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-dark-border text-white rounded-xl text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20"
                />
              </div>

              {/* Message Body */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Message Body
                </label>
                <textarea
                  required
                  rows={5}
                  value={emailMessageInput}
                  onChange={(e) => setEmailMessageInput(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-dark-border text-white rounded-xl text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20 resize-none font-sans"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-slate-400 border border-slate-800 hover:bg-slate-900 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailSendLoading}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-brand-lime/10"
                >
                  {emailSendLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Mail className="w-4 h-4" />
                      Send Email
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE USER CONFIRMATION MODAL */}
      {deleteUserModalOpen && userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-panel border border-red-900/40 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative text-left">
            <div className="flex justify-between items-center mb-5 pb-4 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-red-500" />
                Confirm User Deletion
              </h3>
              <button
                onClick={() => { setDeleteUserModalOpen(false); setUserToDelete(null); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to permanently delete the user account for{' '}
                <strong className="text-white font-bold">{userToDelete.name}</strong> (
                <span className="text-brand-lime font-mono">{userToDelete.email}</span>)?
              </p>
              
              <div className="bg-red-950/30 border border-red-900/40 rounded-xl p-3 text-[11px] text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <span>This action cannot be undone. All account access for this user will be revoked immediately.</span>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => { setDeleteUserModalOpen(false); setUserToDelete(null); }}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-slate-400 border border-slate-800 hover:bg-slate-900 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actionLoading === userToDelete.email}
                  onClick={handleConfirmDeleteUser}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-red-600/20"
                >
                  {actionLoading === userToDelete.email ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'Delete User'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE BOOKING CONFIRMATION MODAL */}
      {deleteBookingModalOpen && bookingToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-panel border border-red-900/40 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative text-left">
            <div className="flex justify-between items-center mb-5 pb-4 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                Confirm Reservation Deletion
              </h3>
              <button
                type="button"
                onClick={() => { setDeleteBookingModalOpen(false); setBookingToDelete(null); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Reservation card summary */}
              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <span className="font-mono text-xs text-brand-lime font-bold">
                    {bookingToDelete.bookingReference || bookingToDelete.id}
                  </span>
                  <span className="text-xs font-bold text-white">
                    ₱{bookingToDelete.totalCost?.toLocaleString() || 0}
                  </span>
                </div>
                <div className="text-xs text-slate-300 space-y-1">
                  <div className="font-semibold text-white truncate">{bookingToDelete.courtName}</div>
                  <div className="text-slate-400 text-[11px]">
                    {bookingToDelete.date} • {bookingToDelete.slots?.length || 0} {bookingToDelete.slots?.length === 1 ? 'Slot' : 'Slots'} ({bookingToDelete.slots?.join(', ')})
                  </div>
                  <div className="text-slate-400 text-[11px] truncate">
                    Customer: <span className="text-slate-200">{bookingToDelete.user?.name || bookingToDelete.userName || 'Guest'}</span> ({bookingToDelete.user?.email || bookingToDelete.userEmail || 'N/A'})
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed font-medium">
                Are you sure you want to permanently delete this reservation?
              </p>
              
              <div className="bg-red-950/30 border border-red-900/40 rounded-xl p-3 text-[11px] text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <span>This reservation record will be permanently deleted from the database. This action cannot be undone.</span>
              </div>

              {bookingDeleteError && (
                <div className="bg-red-950/40 border border-red-800/50 rounded-xl p-3 text-[11px] text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                  <span>{bookingDeleteError}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => { setDeleteBookingModalOpen(false); setBookingToDelete(null); }}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-slate-400 border border-slate-800 hover:bg-slate-900 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={bookingDeleteLoading}
                  onClick={handleConfirmDeleteBooking}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-red-600/20"
                >
                  {bookingDeleteLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Reservation
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {deleteCourtModalOpen && courtToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-panel border border-red-900/40 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative text-left">
            <div className="flex justify-between items-center mb-5 pb-4 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                Confirm Court Deletion
              </h3>
              <button
                type="button"
                onClick={() => { setDeleteCourtModalOpen(false); setCourtToDelete(null); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center gap-3">
                {courtToDelete.images && courtToDelete.images.length > 0 ? (
                  <img
                    src={courtToDelete.images[0]}
                    alt={courtToDelete.name}
                    className="w-12 h-12 rounded-xl object-cover border border-slate-700/80 flex-shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-500 flex-shrink-0">
                    <Building2 className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-white truncate">{courtToDelete.name}</h4>
                  <p className="text-xs text-slate-400 truncate">{courtToDelete.type} • ₱{courtToDelete.dayPrice}-₱{courtToDelete.nightPrice}/hr</p>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to permanently delete this court? It will no longer be available for public booking or displayed in search results.
              </p>
              
              <div className="bg-emerald-950/20 border border-emerald-800/30 rounded-xl p-3 text-[11px] text-emerald-300 flex items-start gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                <span>All historical customer reservations, payment receipts, and checkout transaction records associated with this court will remain safely preserved.</span>
              </div>

              {courtDeleteError && (
                <div className="bg-red-950/40 border border-red-800/50 rounded-xl p-3 text-[11px] text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                  <span>{courtDeleteError}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => { setDeleteCourtModalOpen(false); setCourtToDelete(null); }}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-slate-400 border border-slate-800 hover:bg-slate-900 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={courtDeleteLoading}
                  onClick={handleConfirmDeleteCourt}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-red-600/20"
                >
                  {courtDeleteLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Court
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT USER PROFILE MODAL */}
      {userModalOpen && editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-panel border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative">
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-brand-lime" />
                Edit User Profile
              </h3>
              <button
                onClick={() => { setUserModalOpen(false); setEditingUser(null); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditUser} className="space-y-4">
              {/* Profile Avatar Preview & Photo URL */}
              <div className="flex items-center gap-4 p-3 bg-slate-900/60 border border-slate-800 rounded-2xl">
                <div className="w-12 h-12 rounded-full border border-slate-700/80 bg-slate-900 overflow-hidden flex-shrink-0 shadow-md ring-2 ring-brand-lime/20">
                  <img
                    src={editUserPhotoUrl || `https://robohash.org/${encodeURIComponent(editUserName || editUserEmail || 'User')}?set=set4`}
                    alt={editUserName}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(editUserName || 'User')}&background=b5f529&color=0f172a&bold=true`;
                    }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Profile Avatar URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://example.com/avatar.jpg"
                    value={editUserPhotoUrl}
                    onChange={(e) => setEditUserPhotoUrl(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-950 border border-dark-border text-white rounded-lg text-xs focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>

              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-dark-border text-white rounded-xl text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20"
                />
              </div>

              {/* Email Address */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={editUserEmail}
                  onChange={(e) => setEditUserEmail(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-dark-border text-white rounded-xl text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20"
                />
              </div>

              {/* Role (Super Admin only) */}
              {isSuperAdmin ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Assigned Role
                  </label>
                  <select
                    value={editUserRole}
                    onChange={(e) => setEditUserRole(e.target.value as 'player' | 'client_admin' | 'super_admin')}
                    className="w-full px-4 py-2.5 bg-slate-900 border border-dark-border text-white rounded-xl text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20 cursor-pointer font-bold uppercase tracking-wider"
                  >
                    <option value="player">Standard Player</option>
                    <option value="client_admin">Client Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Assigned Role
                  </label>
                  <input
                    type="text"
                    disabled
                    value="Standard Player"
                    className="w-full px-4 py-2.5 bg-slate-950 border border-dark-border/40 text-slate-400 rounded-xl text-xs cursor-not-allowed font-medium"
                  />
                </div>
              )}

              {/* Account Status */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                  Account Status
                </label>
                <select
                  value={editUserStatus}
                  onChange={(e) => setEditUserStatus(e.target.value as 'active' | 'pending' | 'inactive' | 'deleted')}
                  className="w-full px-4 py-2.5 bg-slate-900 border border-dark-border text-white rounded-xl text-xs focus:outline-none focus:border-brand-lime focus:ring-1 focus:ring-brand-lime/20 cursor-pointer font-bold uppercase tracking-wider"
                >
                  <option value="active">Active (Normal Access)</option>
                  <option value="pending">Pending Invitation</option>
                  <option value="inactive">Inactive / Suspended</option>
                  <option value="deleted">Deleted (Deactivated)</option>
                </select>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => { setUserModalOpen(false); setEditingUser(null); }}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-slate-400 border border-slate-800 hover:bg-slate-900 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === editingUser.email}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold text-dark-bg bg-brand-lime hover:bg-[#a6e224] transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {actionLoading === editingUser.email ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PLAYER ROSTER & PAYMENT VERIFICATION MODAL (Disabled - using Full Page Roster view instead) */}
      {Boolean(false) && registrationsModalOpen && selectedEventForRegs && (() => {
        const selEvt = selectedEventForRegs!;
        const eventRegs = openPlayRegistrations.filter(r => r.eventId === selEvt.id);
        
        interface RosterAttendee {
          id: string;
          registrationId: string;
          type: 'primary' | 'guest';
          name: string;
          email: string;
          phone: string;
          hostName?: string;
          guestIndex?: number;
          paymentStatus: string;
          status: string;
          gcashReferenceNumber?: string;
          receiptImageUrl?: string;
          createdAt?: string;
          regObj: OpenPlayRegistration;
        }

        const allAttendees: RosterAttendee[] = [];
        eventRegs.forEach(reg => {
          const primaryName = reg.playerName || reg.userName || 'Player';
          const primaryEmail = reg.playerEmail || reg.userEmail || '';
          const primaryPhone = reg.playerPhone || reg.userPhone || '';
          const gcashRef = reg.gcashReferenceNumber || '';
          const paymentStatus = reg.paymentStatus || 'pending';
          const status = reg.status || 'pending';

          const isAddGuestOnly = reg.isAddGuestOnly === true || (reg as any).isAddGuestOnly === true;

          // Primary Player (Only if NOT an add-guest-only entry)
          if (!isAddGuestOnly) {
            allAttendees.push({
              id: `${reg.id}-primary`,
              registrationId: reg.id,
              type: 'primary',
              name: primaryName,
              email: primaryEmail,
              phone: primaryPhone,
              paymentStatus,
              status,
              gcashReferenceNumber: gcashRef,
              receiptImageUrl: reg.receiptImageUrl,
              createdAt: reg.createdAt,
              regObj: reg
            });
          }

          // Guests
          const spots = reg.playerCount || 1;
          const numGuests = isAddGuestOnly
            ? Math.max(reg.guests?.length || 0, reg.guestNames?.length || 0, spots || 1)
            : Math.max(reg.guests?.length || 0, reg.guestNames?.length || 0, spots > 1 ? spots - 1 : 0);
          const hostName = reg.primaryPlayerName || (reg as any).primaryPlayerName || primaryName;

          for (let gIdx = 0; gIdx < numGuests; gIdx++) {
            const gName = reg.guests?.[gIdx]?.name || reg.guestNames?.[gIdx] || `Guest #${gIdx + 1} (${hostName})`;
            const gEmail = reg.guests?.[gIdx]?.email || reg.guestEmails?.[gIdx] || `Shared (${reg.primaryPlayerEmail || primaryEmail})`;
            allAttendees.push({
              id: `${reg.id}-guest-${gIdx}`,
              registrationId: reg.id,
              type: 'guest',
              name: gName,
              email: gEmail,
              phone: primaryPhone,
              hostName: hostName,
              guestIndex: gIdx + 1,
              paymentStatus,
              status,
              gcashReferenceNumber: gcashRef,
              receiptImageUrl: reg.receiptImageUrl,
              createdAt: reg.createdAt,
              regObj: reg
            });
          }
        });

        const filteredAttendees = allAttendees.filter(att => {
          if (rosterFilterRole === 'primary' && att.type !== 'primary') return false;
          if (rosterFilterRole === 'guest' && att.type !== 'guest') return false;
          if (!rosterSearchQuery.trim()) return true;
          const q = rosterSearchQuery.toLowerCase();
          return (
            att.name.toLowerCase().includes(q) ||
            att.email.toLowerCase().includes(q) ||
            att.phone.toLowerCase().includes(q) ||
            (att.hostName && att.hostName.toLowerCase().includes(q)) ||
            (att.gcashReferenceNumber && att.gcashReferenceNumber.toLowerCase().includes(q))
          );
        });

        const totalHeadcount = allAttendees.length;
        const primaryCount = allAttendees.filter(a => a.type === 'primary').length;
        const guestCount = allAttendees.filter(a => a.type === 'guest').length;
        const approvedHeadcount = allAttendees.filter(a => a.status === 'approved' || a.paymentStatus === 'paid').length;
        const pendingHeadcount = allAttendees.filter(a => a.paymentStatus === 'pending_verification' || a.status === 'pending').length;

        return (
          <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-6 md:p-8 pt-8 sm:pt-12 pb-12 bg-black/85 backdrop-blur-md overflow-y-auto animate-fade-in">
            <div className="glass-panel border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-5xl w-full text-left relative shadow-2xl bg-dark-bg my-auto sm:my-4 max-h-[90vh] flex flex-col animate-scale-up">
              
              {/* Modal Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-dark-border mb-5 gap-3 flex-shrink-0">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Users className="w-5 h-5 text-brand-lime" /> {selEvt.title} — Player & Guest Roster
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Full headcount breakdown: review registered primary players, guests, verify GCash payments, and track session attendance.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => handleExportOpenPlayRoster(selEvt)}
                    className="py-1.5 px-3 rounded-xl bg-brand-emerald/10 border border-brand-emerald/30 text-brand-emerald hover:bg-brand-emerald hover:text-dark-bg transition-all text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    title="Export complete player & guest CSV"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>

                  <button
                    onClick={() => setRegistrationsModalOpen(false)}
                    className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Headcount Stat Badges */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5 p-3 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-xs flex-shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime font-extrabold flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Total Headcount: {totalHeadcount} / {selEvt.maxParticipants}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold">
                    👤 {primaryCount} Primary Players
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-purple-950/40 border border-purple-800/50 text-purple-300 font-bold">
                    👥 {guestCount} Guests
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-xl bg-brand-emerald/10 border border-brand-emerald/30 text-brand-emerald font-bold">
                    ✓ {approvedHeadcount} Approved
                  </span>
                  {pendingHeadcount > 0 && (
                    <span className="px-2.5 py-1 rounded-xl bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 font-bold">
                      ⏳ {pendingHeadcount} Pending Review
                    </span>
                  )}
                </div>
              </div>

              {/* View Switcher & Search Bar Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-5 flex-shrink-0">
                {/* View Mode Toggle Buttons */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
                  <button
                    onClick={() => setRosterModalViewMode('cards')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      rosterModalViewMode === 'cards'
                        ? 'bg-brand-lime text-dark-bg shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" /> Cards View
                  </button>
                  <button
                    onClick={() => setRosterModalViewMode('list')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      rosterModalViewMode === 'list'
                        ? 'bg-brand-lime text-dark-bg shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" /> Attendance List
                  </button>
                  <button
                    onClick={() => setRosterModalViewMode('table')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      rosterModalViewMode === 'table'
                        ? 'bg-brand-lime text-dark-bg shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" /> Bookings Table
                  </button>
                </div>

                {/* Search Input & Role Filters */}
                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search player, guest, email, GCash ref..."
                      value={rosterSearchQuery}
                      onChange={(e) => setRosterSearchQuery(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand-lime transition-all"
                    />
                  </div>

                  <select
                    value={rosterFilterRole}
                    onChange={(e) => setRosterFilterRole(e.target.value as any)}
                    className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-brand-lime cursor-pointer"
                  >
                    <option value="all">All Roles</option>
                    <option value="primary">Primary Only</option>
                    <option value="guest">Guests Only</option>
                  </select>
                </div>
              </div>

              {/* Content Views */}
              <div className="overflow-y-auto flex-1 pr-1 space-y-4">
                
                {/* VIEW 1: CARDS GRID VIEW */}
                {rosterModalViewMode === 'cards' && (
                  filteredAttendees.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 italic bg-slate-900/30 rounded-2xl border border-slate-800/50">
                      No players or guests match the current search filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                      {filteredAttendees.map((att, idx) => {
                        const isApproved = att.status === 'approved' || att.paymentStatus === 'paid';
                        const isPending = att.paymentStatus === 'pending_verification';

                        return (
                          <div
                            key={att.id}
                            className={`glass-panel border rounded-2xl p-4 flex flex-col justify-between transition-all relative overflow-hidden shadow-md ${
                              att.type === 'guest'
                                ? 'bg-purple-950/20 border-purple-900/40 hover:border-purple-800/60'
                                : 'bg-slate-900/60 border-slate-800/90 hover:border-slate-700'
                            }`}
                          >
                            <div>
                              {/* Attendee Header (Number + Role Badge) */}
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2">
                                  <div className={`w-7 h-7 rounded-full border flex items-center justify-center font-black text-[11px] ${
                                    att.type === 'guest'
                                      ? 'bg-purple-950 border-purple-700 text-purple-300'
                                      : 'bg-slate-800 border-slate-700 text-white'
                                  }`}>
                                    {idx + 1}
                                  </div>

                                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                    att.type === 'guest'
                                      ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                                      : 'bg-brand-lime/10 border-brand-lime/30 text-brand-lime'
                                  }`}>
                                    {att.type === 'guest' ? `Guest #${att.guestIndex}` : 'Primary Player'}
                                  </span>
                                </div>

                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${
                                  isApproved
                                    ? 'bg-brand-emerald/10 border-brand-emerald/30 text-brand-emerald'
                                    : isPending
                                    ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
                                    : 'bg-red-500/10 border-red-500/30 text-red-400'
                                }`}>
                                  {isApproved ? '✓ Paid' : isPending ? '⏳ Pending' : '✗ Rejected'}
                                </span>
                              </div>

                              {/* Name & Contact */}
                              <h4 className="text-sm font-extrabold text-white leading-snug truncate mb-1">
                                {att.name}
                              </h4>

                              {att.type === 'guest' && att.hostName && (
                                <div className="text-[11px] font-semibold text-purple-300 mb-2 flex items-center gap-1">
                                  <span>Host:</span>
                                  <span className="text-white underline">{att.hostName}</span>
                                </div>
                              )}

                              <div className="space-y-1 text-xs text-slate-400 mb-3">
                                {att.email && (
                                  <div className="flex items-center gap-1.5 text-[11px] text-slate-300 truncate">
                                    <Mail className="w-3 h-3 text-slate-500 flex-shrink-0" />
                                    <span className="truncate">{att.email}</span>
                                  </div>
                                )}
                                {att.phone && (
                                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                                    <User className="w-3 h-3 text-slate-500 flex-shrink-0" />
                                    <span>{att.phone}</span>
                                  </div>
                                )}
                                {att.gcashReferenceNumber && (
                                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-brand-lime">
                                    <CreditCard className="w-3 h-3 text-brand-lime flex-shrink-0" />
                                    <span>Ref: {att.gcashReferenceNumber}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Card Footer: Receipt & Verification Action */}
                            <div className="pt-2.5 border-t border-dark-border/40 flex items-center justify-between gap-2 mt-auto text-[11px]">
                              {att.receiptImageUrl ? (
                                <button
                                  onClick={() => setReceiptLightboxImage(att.receiptImageUrl || null)}
                                  className="text-brand-lime hover:underline font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                >
                                  Receipt <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                              ) : (
                                <span className="text-slate-600 text-[10px] italic">No receipt</span>
                              )}

                              {isPending && (
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={async () => {
                                      setActionLoading(att.registrationId);
                                      try {
                                        if (isFirebaseConfigured && db) {
                                          await updateDoc(doc(db, 'openplay_registrations', att.registrationId), { paymentStatus: 'paid', status: 'approved' });
                                        }
                                        const updateLocal = (str: string | null) => {
                                          if (!str) return;
                                          try {
                                            const updated = JSON.parse(str).map((r: any) => r.id === att.registrationId ? { ...r, paymentStatus: 'paid', status: 'approved' } : r);
                                            return JSON.stringify(updated);
                                          } catch { return null; }
                                        };
                                        const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
                                        const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
                                        const updatedLs = updateLocal(lsStr);
                                        const updatedSs = updateLocal(ssStr);
                                        if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
                                        if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);
                                        setOpenPlayRegistrations(prev => prev.map(r => r.id === att.registrationId ? { ...r, paymentStatus: 'paid', status: 'approved' } : r));
                                      } catch (err) {
                                        console.error('Failed to approve registration:', err);
                                      } finally {
                                        setActionLoading(null);
                                      }
                                    }}
                                    className="px-2 py-0.5 rounded-lg bg-brand-lime text-dark-bg font-extrabold text-[10px] uppercase hover:bg-[#a6e224] transition-all cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={async () => {
                                      if (!confirm('Are you sure you want to reject this payment?')) return;
                                      setActionLoading(att.registrationId);
                                      try {
                                        if (isFirebaseConfigured && db) {
                                          await updateDoc(doc(db, 'openplay_registrations', att.registrationId), { paymentStatus: 'failed', status: 'cancelled' });
                                        }
                                        const updateLocal = (str: string | null) => {
                                          if (!str) return;
                                          try {
                                            const updated = JSON.parse(str).map((r: any) => r.id === att.registrationId ? { ...r, paymentStatus: 'failed', status: 'cancelled' } : r);
                                            return JSON.stringify(updated);
                                          } catch { return null; }
                                        };
                                        const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
                                        const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
                                        const updatedLs = updateLocal(lsStr);
                                        const updatedSs = updateLocal(ssStr);
                                        if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
                                        if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);
                                        setOpenPlayRegistrations(prev => prev.map(r => r.id === att.registrationId ? { ...r, paymentStatus: 'failed', status: 'cancelled' } : r));
                                      } catch (err) {
                                        console.error('Failed to reject registration:', err);
                                      } finally {
                                        setActionLoading(null);
                                      }
                                    }}
                                    className="px-2 py-0.5 rounded-lg bg-red-950/40 border border-red-900/50 text-red-400 font-extrabold text-[10px] uppercase hover:bg-red-900 hover:text-white transition-all cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}

                {/* VIEW 2: ATTENDANCE LIST VIEW */}
                {rosterModalViewMode === 'list' && (
                  filteredAttendees.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 italic bg-slate-900/30 rounded-2xl border border-slate-800/50">
                      No players or guests match the current search filter.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredAttendees.map((att, idx) => {
                        const isApproved = att.status === 'approved' || att.paymentStatus === 'paid';
                        const isPending = att.paymentStatus === 'pending_verification';

                        return (
                          <div
                            key={att.id}
                            className="p-3 sm:p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:border-slate-700 transition-all"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-extrabold text-white text-xs flex-shrink-0">
                                {idx + 1}
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-extrabold text-white text-sm truncate">
                                    {att.name}
                                  </span>

                                  <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${
                                    att.type === 'guest'
                                      ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                                      : 'bg-brand-lime/10 border-brand-lime/30 text-brand-lime'
                                  }`}>
                                    {att.type === 'guest' ? `Guest of ${att.hostName}` : 'Primary Player'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                                  {att.email && <span>{att.email}</span>}
                                  {att.phone && <span>• {att.phone}</span>}
                                  {att.gcashReferenceNumber && (
                                    <span className="font-mono text-brand-lime font-bold">• Ref: {att.gcashReferenceNumber}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 flex-shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-800">
                              {att.receiptImageUrl ? (
                                <button
                                  onClick={() => setReceiptLightboxImage(att.receiptImageUrl || null)}
                                  className="text-brand-lime hover:underline font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                >
                                  View Receipt <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                              ) : (
                                <span className="text-slate-600 text-[10px] italic">No receipt</span>
                              )}

                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                                isApproved
                                  ? 'bg-brand-emerald/10 border-brand-emerald/30 text-brand-emerald'
                                  : isPending
                                  ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
                                  : 'bg-red-500/10 border-red-500/30 text-red-400'
                              }`}>
                                {isApproved ? '✓ Confirmed' : isPending ? '⏳ Pending' : '✗ Rejected'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}

                {/* VIEW 3: BOOKINGS TABLE VIEW */}
                {rosterModalViewMode === 'table' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-dark-border/60 bg-slate-900/40 text-slate-400 text-xs font-extrabold uppercase tracking-wider">
                          <th className="py-3.5 px-4">Primary Player & Guests</th>
                          <th className="py-3.5 px-4">Contact</th>
                          <th className="py-3.5 px-4">GCash Reference</th>
                          <th className="py-3.5 px-4">Receipt</th>
                          <th className="py-3.5 px-4 text-center">Status</th>
                          <th className="py-3.5 px-4 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-dark-border/40 text-xs">
                        {eventRegs.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-slate-500 italic">
                              No players have registered for this Open Play session yet.
                            </td>
                          </tr>
                        ) : (
                          eventRegs.map((reg) => (
                            <tr key={reg.id} className="hover:bg-slate-900/20 transition-colors">
                              <td className="py-3.5 px-4 font-bold text-white">
                                <div>{reg.playerName || reg.userName || 'Player'}</div>
                                {((reg.guestCount && reg.guestCount > 0) || (reg.guests && reg.guests.length > 0)) && (
                                  <div className="text-[11px] font-semibold text-brand-lime mt-1 flex flex-col gap-0.5">
                                    <span>
                                      +{reg.guestCount || reg.guests?.length} {reg.guestCount === 1 ? 'Guest' : 'Guests'}:
                                    </span>
                                    <span className="text-slate-300 font-normal">
                                      {reg.guests && reg.guests.length > 0
                                        ? reg.guests.map(g => g.name || g.email).filter(Boolean).join(', ')
                                        : reg.guestNames && reg.guestNames.length > 0
                                        ? reg.guestNames.join(', ')
                                        : 'Guest names on file'}
                                    </span>
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-500 font-normal mt-0.5">
                                  Total Spots: {reg.playerCount || 1}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 text-slate-300">
                                <div>{reg.playerEmail || reg.userEmail}</div>
                                {(reg.playerPhone || reg.userPhone) && <div className="text-[11px] text-slate-500">{reg.playerPhone || reg.userPhone}</div>}
                              </td>

                              <td className="py-3.5 px-4 font-mono font-bold text-brand-lime">
                                {reg.gcashReferenceNumber}
                              </td>

                              <td className="py-3.5 px-4">
                                {reg.receiptImageUrl ? (
                                  <button
                                    onClick={() => setReceiptLightboxImage(reg.receiptImageUrl || null)}
                                    className="text-brand-lime hover:underline font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                                  >
                                    View Receipt <ExternalLink className="w-2.5 h-2.5" />
                                  </button>
                                ) : (
                                  <span className="text-slate-500 italic">No receipt file</span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-center">
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                                  reg.status === 'approved' || reg.paymentStatus === 'paid'
                                    ? 'bg-brand-emerald/10 border-brand-emerald/30 text-brand-emerald'
                                    : reg.status === 'cancelled' || reg.paymentStatus === 'failed'
                                    ? 'bg-red-500/10 border-red-500/30 text-red-400'
                                    : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
                                }`}>
                                  {reg.status === 'approved' || reg.paymentStatus === 'paid'
                                    ? '✓ Approved'
                                    : reg.status === 'cancelled' || reg.paymentStatus === 'failed'
                                    ? '✗ Rejected'
                                    : '⏳ Pending Review'}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  {reg.paymentStatus === 'pending_verification' && (
                                    <>
                                      <button
                                        onClick={async () => {
                                          setActionLoading(reg.id);
                                          try {
                                            if (isFirebaseConfigured && db) {
                                              await updateDoc(doc(db, 'openplay_registrations', reg.id), { paymentStatus: 'paid', status: 'approved' });
                                            }
                                            const updateLocal = (str: string | null) => {
                                              if (!str) return;
                                              try {
                                                const updated = JSON.parse(str).map((r: any) => r.id === reg.id ? { ...r, paymentStatus: 'paid', status: 'approved' } : r);
                                                return JSON.stringify(updated);
                                              } catch { return null; }
                                            };
                                            const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
                                            const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
                                            const updatedLs = updateLocal(lsStr);
                                            const updatedSs = updateLocal(ssStr);
                                            if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
                                            if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);
                                            setOpenPlayRegistrations(prev => prev.map(r => r.id === reg.id ? { ...r, paymentStatus: 'paid', status: 'approved' } : r));
                                          } catch (err) {
                                            console.error('Failed to approve registration:', err);
                                          } finally {
                                            setActionLoading(null);
                                          }
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-brand-lime text-dark-bg font-extrabold text-[10px] uppercase hover:bg-[#a6e224] transition-all cursor-pointer"
                                      >
                                        Approve
                                      </button>
                                      <button
                                        onClick={async () => {
                                          if (!confirm('Are you sure you want to reject this registration payment?')) return;
                                          setActionLoading(reg.id);
                                          try {
                                            if (isFirebaseConfigured && db) {
                                              await updateDoc(doc(db, 'openplay_registrations', reg.id), { paymentStatus: 'failed', status: 'cancelled' });
                                            }
                                            const updateLocal = (str: string | null) => {
                                              if (!str) return;
                                              try {
                                                const updated = JSON.parse(str).map((r: any) => r.id === reg.id ? { ...r, paymentStatus: 'failed', status: 'cancelled' } : r);
                                                return JSON.stringify(updated);
                                              } catch { return null; }
                                            };
                                            const lsStr = localStorage.getItem('picklepoint_openplay_registrations');
                                            const ssStr = sessionStorage.getItem('picklepoint_openplay_registrations');
                                            const updatedLs = updateLocal(lsStr);
                                            const updatedSs = updateLocal(ssStr);
                                            if (updatedLs) localStorage.setItem('picklepoint_openplay_registrations', updatedLs);
                                            if (updatedSs) sessionStorage.setItem('picklepoint_openplay_registrations', updatedSs);
                                            setOpenPlayRegistrations(prev => prev.map(r => r.id === reg.id ? { ...r, paymentStatus: 'failed', status: 'cancelled' } : r));
                                          } catch (err) {
                                            console.error('Failed to reject registration:', err);
                                          } finally {
                                            setActionLoading(null);
                                          }
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-red-950/20 border border-red-900/30 text-red-400 font-extrabold text-[10px] uppercase hover:bg-red-900 hover:text-white transition-all cursor-pointer"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                                  {reg.paymentStatus !== 'pending_verification' && (
                                    <span className={`text-[11px] font-bold uppercase tracking-wider ${
                                      reg.status === 'approved' || reg.paymentStatus === 'paid'
                                        ? 'text-brand-emerald'
                                        : reg.status === 'cancelled'
                                        ? 'text-red-400'
                                        : 'text-slate-500'
                                    }`}>
                                      {reg.status === 'approved' || reg.paymentStatus === 'paid'
                                        ? '✓ Approved'
                                        : reg.status === 'cancelled'
                                        ? '✗ Rejected'
                                        : 'Done'}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

              </div>
            </div>
          </div>
        );
      })()}
      {/* DAILY CALENDAR HOURLY SLOT BREAKDOWN MODAL */}
      {selectedCalendarDate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-hidden animate-fade-in"
          onClick={() => setSelectedCalendarDate(null)}
        >
          <div
            className="glass-panel max-w-4xl w-full max-h-[90vh] rounded-3xl overflow-hidden border border-slate-800 bg-slate-950/95 shadow-2xl flex flex-col animate-scale-in text-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime">
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-white">
                    Daily Court Schedule & Reserved Slots
                  </h3>
                  <p className="text-xs text-brand-lime font-bold mt-0.5">
                    {new Date(selectedCalendarDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCalendarDate(null)}
                className="text-slate-400 hover:text-white p-2 rounded-full hover:bg-slate-900 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto space-y-6">
              {(() => {
                const dateBookings = bookings.filter(
                  (b) =>
                    b.date === selectedCalendarDate &&
                    (selectedCalendarCourtId === 'all' ? true : b.courtId === selectedCalendarCourtId)
                );
                const approvedBookings = dateBookings.filter((b) => b.status === 'approved');
                const pendingBookings = dateBookings.filter((b) => b.status === 'pending');
                const dateRevenue = approvedBookings.reduce((sum, b) => sum + b.totalCost, 0);

                const activeBookedSlots = dateBookings
                  .filter((b) => b.status !== 'cancelled')
                  .flatMap((b) => b.slots);

                const reservedSlotCount = new Set(activeBookedSlots).size;

                // Determine operating hours for this specific day of the week
                const dateObj = new Date(selectedCalendarDate + 'T00:00:00');
                const dayKeys: (keyof DailyOperatingHoursMap)[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
                const dayKey = dayKeys[dateObj.getDay()];

                const daySchedule = myCompany?.operatingHours?.[dayKey] || DEFAULT_OPERATING_HOURS[dayKey];
                const isDayOff = daySchedule?.isDayOff ?? !daySchedule?.isOpen;

                const openHour = parseTimeStringToHour(daySchedule?.openTime || '05:00 AM');
                const closeHour = parseTimeStringToHour(daySchedule?.closeTime || '10:00 PM');

                const activeSlots = isDayOff
                  ? []
                  : SLOTS.filter((s) => s.startHour >= openHour && s.startHour < closeHour);

                const blockedSlots = activeSlots.filter((slot) =>
                  dateBookings.some((b) => b.status !== 'cancelled' && b.slots.includes(slot.time))
                );
                const availableSlots = activeSlots.filter(
                  (slot) => !dateBookings.some((b) => b.status !== 'cancelled' && b.slots.includes(slot.time))
                );

                const displaySlots =
                  calendarSlotFilter === 'blocked'
                    ? blockedSlots
                    : calendarSlotFilter === 'available'
                    ? availableSlots
                    : activeSlots;

                return (
                  <>
                    {/* Metrics Summary Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Daily Revenue</span>
                        <span className="text-lg font-bold text-brand-lime font-sans mt-0.5 block">₱{dateRevenue.toLocaleString()}</span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Reserved Slots</span>
                        <span className="text-lg font-bold text-brand-emerald font-sans mt-0.5 block">{reservedSlotCount} / {activeSlots.length}</span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Approved Bookings</span>
                        <span className="text-lg font-bold text-white font-sans mt-0.5 block">{approvedBookings.length}</span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Pending Review</span>
                        <span className="text-lg font-bold text-amber-400 font-sans mt-0.5 block">{pendingBookings.length}</span>
                      </div>
                    </div>

                    {/* Hourly Slots Schedule Table / List */}
                    {isDayOff ? (
                      <div className="p-8 border border-slate-800 rounded-2xl bg-slate-950/50 text-center flex flex-col items-center justify-center min-h-[220px] space-y-3 opacity-85">
                        <div className="p-3 rounded-full bg-slate-900 border border-slate-800 text-slate-400">
                          <Clock className="w-8 h-8" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white mb-1">Venue Closed (Day Off)</h4>
                          <p className="text-xs text-slate-400 max-w-[320px] leading-relaxed">
                            The venue is scheduled as <strong className="text-slate-200">Day Off</strong> on {dayKey ? dayKey.charAt(0).toUpperCase() + dayKey.slice(1) + 's' : 'this day'}. Operating slots are unavailable.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Filter Tabs Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/60 p-2 rounded-2xl border border-slate-800">
                          <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-850">
                            <button
                              type="button"
                              onClick={() => setCalendarSlotFilter('all')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                calendarSlotFilter === 'all'
                                  ? 'bg-brand-lime text-dark-bg shadow-sm font-sans'
                                  : 'text-slate-400 hover:text-white font-sans'
                              }`}
                            >
                              All Slots ({activeSlots.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setCalendarSlotFilter('blocked')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                calendarSlotFilter === 'blocked'
                                  ? 'bg-brand-lime text-dark-bg shadow-sm font-sans'
                                  : 'text-slate-400 hover:text-white font-sans'
                              }`}
                            >
                              Blocked / Reserved ({blockedSlots.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setCalendarSlotFilter('available')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                calendarSlotFilter === 'available'
                                  ? 'bg-brand-lime text-dark-bg shadow-sm font-sans'
                                  : 'text-slate-400 hover:text-white font-sans'
                              }`}
                            >
                              Available Only ({availableSlots.length})
                            </button>
                          </div>

                          <span className="text-[11px] text-slate-400 font-medium px-2">
                            Showing {daySchedule?.openTime || '5:00 AM'} – {daySchedule?.closeTime || '10:00 PM'} operating hours
                          </span>
                        </div>

                        {displaySlots.length === 0 ? (
                          <div className="p-8 border border-dashed border-slate-800 rounded-2xl bg-slate-950/20 text-center flex flex-col items-center justify-center min-h-[180px]">
                            <Filter className="w-8 h-8 text-slate-600 mb-2" />
                            <h5 className="text-xs font-bold text-slate-300">No Time Slots Match Filter</h5>
                            <p className="text-xs text-slate-500 mt-1 max-w-[280px]">
                              There are currently no slots under the <strong className="text-slate-300">'{calendarSlotFilter === 'blocked' ? 'Blocked / Reserved' : calendarSlotFilter === 'available' ? 'Available' : 'All'}'</strong> filter for this date.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
                            {displaySlots.map((slot) => {
                              const bookingForSlot = dateBookings.find(
                                (b) => b.status !== 'cancelled' && b.slots.includes(slot.time)
                              );

                              const isNight = slot.startHour >= 18;
                              const selectedCourtObj = courts.find((c) => c.id === selectedCalendarCourtId);
                              const dayPrice = selectedCourtObj ? selectedCourtObj.dayPrice : 100;
                              const nightPrice = selectedCourtObj ? selectedCourtObj.nightPrice : 150;
                              const price = getSlotPrice(slot.startHour, dayPrice, nightPrice);

                              if (bookingForSlot) {
                                const isApproved = bookingForSlot.status === 'approved';
                                const isPending = bookingForSlot.status === 'pending';

                                // Color theme grouping based on booking ID or user key
                                const groupKey = bookingForSlot.id || bookingForSlot.user?.email || bookingForSlot.userName || 'default';
                                const theme = getBookingColorTheme(groupKey);

                                const userName = bookingForSlot.user?.name || bookingForSlot.userName || 'Client';
                                const userEmail = bookingForSlot.user?.email || bookingForSlot.userEmail || '';
                                const userPhone = bookingForSlot.userPhone || bookingForSlot.user?.phone || '';

                                return (
                                  <div
                                    key={slot.time}
                                    className={`p-4 rounded-2xl border transition-all text-left flex flex-col justify-between gap-3 shadow-md ${theme.bg} ${theme.border}`}
                                  >
                                    {/* Slot Header: Time & Status Badge */}
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <span className={`w-2.5 h-2.5 rounded-full ${theme.dot} animate-pulse`}></span>
                                        <span className="text-xs font-extrabold text-white font-mono">{slot.time}</span>
                                      </div>
                                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${theme.badge}`}>
                                        {isApproved ? 'RESERVED / BLOCKED' : 'PENDING REVIEW'}
                                      </span>
                                    </div>

                                    {/* Booked Player & Details Card */}
                                    <div className="bg-slate-950/75 p-3 rounded-xl border border-slate-800/90 space-y-2">
                                      {/* User Name & Price */}
                                      <div className="flex justify-between items-start gap-2">
                                        <div>
                                          <div className="font-extrabold text-white text-xs flex items-center gap-1.5">
                                            <User className="w-3.5 h-3.5 text-brand-lime flex-shrink-0" />
                                            <span>{userName}</span>
                                          </div>
                                          {userEmail && (
                                            <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1 mt-0.5">
                                              <Mail className="w-3 h-3 text-slate-500 flex-shrink-0" />
                                              <span className="truncate max-w-[200px]">{userEmail}</span>
                                            </div>
                                          )}
                                        </div>
                                        <span className={`text-xs font-extrabold font-sans ${theme.text}`}>
                                          ₱{price}
                                        </span>
                                      </div>

                                      {/* Additional Booking Info Grid */}
                                      <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-900 text-[10px]">
                                        <div>
                                          <span className="text-slate-500 uppercase tracking-wider block font-bold">Contact:</span>
                                          <span className="text-slate-300 font-medium">{userPhone || 'N/A'}</span>
                                        </div>
                                        <div>
                                          <span className="text-slate-500 uppercase tracking-wider block font-bold">Court:</span>
                                          <span className="text-slate-300 font-medium truncate block">{bookingForSlot.courtName || 'Court'}</span>
                                        </div>
                                        <div>
                                          <span className="text-slate-500 uppercase tracking-wider block font-bold">Payment:</span>
                                          <span className="text-slate-300 font-medium">{bookingForSlot.paymentMethod || 'GCash'}</span>
                                        </div>
                                        <div>
                                          <span className="text-slate-500 uppercase tracking-wider block font-bold">Booking Ref:</span>
                                          <span className="text-slate-300 font-mono font-medium">{bookingForSlot.bookingReference || bookingForSlot.id.slice(0, 8)}</span>
                                        </div>
                                      </div>

                                      {bookingForSlot.gcashReferenceNumber && (
                                        <div className="text-[10px] text-slate-400 bg-slate-900/90 px-2 py-1 rounded-lg border border-slate-800 flex items-center justify-between">
                                          <span className="text-slate-500 font-bold uppercase">GCash Ref:</span>
                                          <span className="font-mono text-brand-lime font-bold">{bookingForSlot.gcashReferenceNumber}</span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Action Buttons */}
                                    {(() => {
                                      const isPastDate = isPastBookingDate(bookingForSlot.date || selectedCalendarDate || '');

                                      return (
                                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-900/60">
                                          {isPending && !isPastDate && (
                                            <button
                                              type="button"
                                              onClick={() => handleUpdateStatus(bookingForSlot.id, 'approved')}
                                              className="px-2.5 py-1 rounded-lg bg-brand-lime text-dark-bg font-extrabold text-[10px] uppercase hover:bg-[#a6e224] transition-all cursor-pointer shadow-sm"
                                            >
                                              Approve
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            disabled={isPastDate}
                                            onClick={() => {
                                              if (isPastDate) return;
                                              handleOpenEdit(bookingForSlot);
                                              setSelectedCalendarDate(null);
                                            }}
                                            title={isPastDate ? 'Past reservations cannot be edited' : 'Edit Booking'}
                                            className={`px-2.5 py-1 rounded-lg font-bold text-[10px] transition-all ${
                                              isPastDate
                                                ? 'bg-slate-900 text-slate-600 border border-slate-850 cursor-not-allowed opacity-40'
                                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer'
                                            }`}
                                          >
                                            Edit
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isPastDate}
                                            onClick={() => {
                                              if (isPastDate) return;
                                              handleUpdateStatus(bookingForSlot.id, 'cancelled');
                                            }}
                                            title={isPastDate ? 'Past reservations cannot be cancelled' : 'Cancel Booking'}
                                            className={`px-2.5 py-1 rounded-lg font-bold text-[10px] transition-all ${
                                              isPastDate
                                                ? 'bg-slate-900 text-slate-600 border border-slate-850 cursor-not-allowed opacity-40'
                                                : 'bg-red-950/30 border border-red-900/40 text-red-400 hover:bg-red-600 hover:text-white cursor-pointer'
                                            }`}
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={slot.time}
                                  className="p-4 rounded-2xl bg-slate-950/40 border border-slate-900/80 hover:border-slate-800 transition-all text-left flex items-center justify-between"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <span className="w-2 h-2 rounded-full bg-slate-700"></span>
                                    <div>
                                      <span className="text-xs font-bold text-slate-300 font-mono block">{slot.time}</span>
                                      <span className="text-[10px] text-slate-500 font-sans">{isNight ? 'Night Rate' : 'Day Rate'}</span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <span className="text-xs font-bold text-slate-400 font-sans">₱{price}</span>
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-slate-500 border border-slate-800">
                                      AVAILABLE
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* FLOATING IN-APP PAYMENT APPROVAL REMINDER TOAST */}
      {pendingReminderToast && pendingReminderToast.open && (
        <div className="fixed top-6 right-6 z-50 max-w-md w-full animate-slide-left pointer-events-auto">
          <div className="glass-panel rounded-2xl border border-amber-500/40 bg-slate-950/95 backdrop-blur-xl p-4.5 shadow-2xl shadow-black/80 flex items-start gap-3.5 text-left relative overflow-hidden">
            <div className="absolute top-0 left-0 bottom-0 w-1.5 bg-amber-400"></div>

            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 flex-shrink-0 mt-0.5">
              <Bell className="w-5 h-5 animate-pulse" />
            </div>

            <div className="flex-1 min-w-0 pr-6">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  Approval Reminder
                </span>
                <span className="text-[10px] text-slate-400">Just now</span>
              </div>

              <h4 className="text-xs font-bold text-white mt-1.5 leading-snug">
                {pendingReminderToast.count} Customer Payment{pendingReminderToast.count > 1 ? 's' : ''} Awaiting Review
              </h4>

              <p className="text-[11px] text-slate-400 mt-1">
                There are reservation checkout payments needing your verification. Approve them to issue active player vouchers.
              </p>

              <div className="flex items-center gap-2 mt-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setPendingReminderToast(null);
                    setActiveTab('checkouts');
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-brand-lime text-dark-bg text-xs font-bold hover:bg-[#a6e224] transition-all cursor-pointer shadow-md shadow-brand-lime/10 flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Review Checkouts</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPendingReminderToast(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white text-xs font-medium transition-all cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPendingReminderToast(null)}
              className="absolute top-3.5 right-3.5 text-slate-400 hover:text-white transition-colors cursor-pointer p-1 rounded-lg hover:bg-slate-900"
              title="Close Reminder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      {/* TOURNAMENT DELETE CONFIRMATION MODAL */}
      {deletingTournament && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-panel border border-red-900/40 rounded-3xl max-w-md w-full shadow-2xl relative text-left overflow-hidden flex flex-col bg-dark-bg">
            <div className="flex justify-between items-center p-6 border-b border-slate-800 bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-400">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Delete Tournament</h3>
                  <p className="text-xs text-slate-400">This action cannot be undone.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingTournament(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-xs text-slate-300">
                Are you sure you want to permanently delete{' '}
                <span className="font-bold text-white">{deletingTournament.name}</span>?
              </p>
              <div className="p-3 rounded-2xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300 space-y-1">
                <div className="font-bold text-brand-lime">{deletingTournament.tournamentType}</div>
                <div>{formatEventDateLong(deletingTournament.eventDate)} ({formatTime12h(deletingTournament.startTime)} - {formatTime12h(deletingTournament.endTime)})</div>
              </div>
            </div>
            <div className="p-6 border-t border-slate-800 bg-slate-950/40 flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingTournament(null)}
                disabled={actionLoading === deletingTournament.id}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs hover:bg-slate-700 hover:text-white transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const targetId = deletingTournament.id;
                  setActionLoading(targetId);
                  try {
                    if (isFirebaseConfigured && db) {
                      await deleteDoc(doc(db, 'tournaments', targetId));
                    }
                    setTournaments((prev) => {
                      const next = prev.filter((t) => t.id !== targetId);
                      try { localStorage.setItem('picklepoint_tournaments', JSON.stringify(next)); } catch (e) {}
                      return next;
                    });
                    if (selectedTournamentForDetails && selectedTournamentForDetails.id === targetId) {
                      setSelectedTournamentForDetails(null);
                    }
                    setDeletingTournament(null);
                  } catch (err) {
                    console.error('Failed to delete tournament:', err);
                    setDeletingTournament(null);
                    showModalAlert('Delete Failed', 'Failed to delete tournament: ' + (err as Error).message, 'error');
                  } finally {
                    setActionLoading(null);
                  }
                }}
                disabled={actionLoading === deletingTournament.id}
                className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-all cursor-pointer shadow-lg shadow-red-600/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {actionLoading === deletingTournament.id ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /><span>Deleting...</span></>
                ) : (
                  <><Trash2 className="w-4 h-4" /><span>Delete Tournament</span></>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OPEN PLAY DELETE CONFIRMATION MODAL ALERT */}
      {deletingOpenPlayEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="glass-panel border border-red-900/40 rounded-3xl max-w-md w-full shadow-2xl relative text-left overflow-hidden flex flex-col">
            {/* Extended Header Title Divider */}
            <div className="flex justify-between items-center p-6 sm:px-8 border-b border-slate-800 bg-slate-950/40">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                Confirm Open Play Deletion
              </h3>
              <button
                type="button"
                onClick={() => setDeletingOpenPlayEvent(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 sm:p-8 space-y-4">
              {/* Event card summary */}
              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <span className="font-extrabold text-xs text-brand-lime truncate">
                    {deletingOpenPlayEvent.title}
                  </span>
                  <span className="text-xs font-bold text-white flex-shrink-0">
                    {deletingOpenPlayEvent.registrationFee > 0 ? `₱${deletingOpenPlayEvent.registrationFee}` : 'FREE'}
                  </span>
                </div>
                <div className="text-xs text-slate-300 space-y-1">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-brand-lime flex-shrink-0" />
                    <span>{formatEventDateLong(deletingOpenPlayEvent.eventDate)} ({formatTime12h(deletingOpenPlayEvent.startTime)} - {formatTime12h(deletingOpenPlayEvent.endTime)})</span>
                  </div>
                  {deletingOpenPlayEvent.courtNames && deletingOpenPlayEvent.courtNames.length > 0 && (
                    <div className="flex items-center gap-2 text-slate-400 text-[11px]">
                      <Building2 className="w-3.5 h-3.5 text-brand-lime flex-shrink-0" />
                      <span>{deletingOpenPlayEvent.courtNames.join(', ')}</span>
                    </div>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed font-medium">
                Are you sure you want to permanently delete this Open Play event?
              </p>
              
              <div className="bg-red-950/30 border border-red-900/40 rounded-xl p-3 text-[11px] text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <span>This Open Play session record will be permanently deleted from the database. This action cannot be undone.</span>
              </div>
            </div>

            {/* Extended Footer Divider */}
            <div className="p-6 sm:px-8 border-t border-slate-800 bg-slate-950/40 flex gap-3">
              <button
                type="button"
                onClick={() => setDeletingOpenPlayEvent(null)}
                disabled={actionLoading === deletingOpenPlayEvent.id}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs hover:bg-slate-700 hover:text-white transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!deletingOpenPlayEvent) return;
                  const targetId = deletingOpenPlayEvent.id;
                  setActionLoading(targetId);
                  try {
                    if (isFirebaseConfigured && db) {
                      await deleteDoc(doc(db, 'openplay_events', targetId));
                    }
                    const localStr = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
                    if (localStr) {
                      const filtered = JSON.parse(localStr).filter((e: any) => e.id !== targetId);
                      try { localStorage.setItem('picklepoint_openplay_events', JSON.stringify(filtered)); } catch (e) {}
                      try { sessionStorage.setItem('picklepoint_openplay_events', JSON.stringify(filtered)); } catch (e) {}
                    }
                    setOpenPlayEvents(prev => prev.filter(e => e.id !== targetId));
                    setDeletingOpenPlayEvent(null);
                  } catch (err) {
                    console.error('Failed to delete event:', err);
                    alert('Failed to delete event: ' + (err as Error).message);
                  } finally {
                    setActionLoading(null);
                  }
                }}
                disabled={actionLoading === deletingOpenPlayEvent.id}
                className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-all cursor-pointer shadow-lg shadow-red-600/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {actionLoading === deletingOpenPlayEvent.id ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Event</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* INVITE USER MODAL                                                         */}
      {/* ========================================================================= */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="glass-panel w-full max-w-lg p-6 rounded-3xl border border-slate-800 shadow-2xl space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => {
                setInviteModalOpen(false);
                setInviteSuccessInfo(null);
                setCopiedInviteLink(false);
              }}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-3 border-b border-slate-800 pb-4">
              <div className="w-10 h-10 rounded-2xl bg-brand-lime/10 border border-brand-lime/30 flex items-center justify-center text-brand-lime font-bold">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[22px] font-semibold text-white">
                  {isSuperAdmin ? 'Invite Platform User' : `Invite Facility Staff`}
                </h3>
                <p className="text-xs text-slate-400">
                  {isSuperAdmin
                    ? 'Issue an authorized invitation link to register a new user on Book Picklecourt.'
                    : `Issue an authorized registration link for a new staff member at ${effectiveOrgName || myCompany?.name || 'your facility'}.`}
                </p>
              </div>
            </div>

            {/* Role Selection Selector */}
            {isSuperAdmin ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">Select Account Role *</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setInviteRoleInput('client_admin')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      inviteRoleInput === 'client_admin'
                        ? 'bg-brand-lime/10 border-brand-lime text-brand-lime shadow-md shadow-brand-lime/10'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-extrabold flex items-center gap-1">
                      🎾 Client Admin
                    </span>
                    <span className="text-[10px] opacity-80 mt-1">Facility Host</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteRoleInput('manager')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      inviteRoleInput === 'manager'
                        ? 'bg-brand-lime/10 border-brand-lime text-brand-lime shadow-md shadow-brand-lime/10'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-extrabold flex items-center gap-1">
                      📋 Manager
                    </span>
                    <span className="text-[10px] opacity-80 mt-1">Facility Staff</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteRoleInput('super_admin')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      inviteRoleInput === 'super_admin'
                        ? 'bg-amber-500/10 border-amber-500 text-amber-400 shadow-md shadow-amber-500/10'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-extrabold flex items-center gap-1">
                      🛡️ Super Admin
                    </span>
                    <span className="text-[10px] opacity-80 mt-1">Global Platform</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteRoleInput('player')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      inviteRoleInput === 'player'
                        ? 'bg-sky-500/10 border-sky-500 text-sky-400 shadow-md shadow-sky-500/10'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-extrabold flex items-center gap-1">
                      ⚡ Player
                    </span>
                    <span className="text-[10px] opacity-80 mt-1">Member</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">Select Staff Role *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInviteRoleInput('manager')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      inviteRoleInput === 'manager'
                        ? 'bg-brand-lime/10 border-brand-lime text-brand-lime shadow-md shadow-brand-lime/10'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-extrabold flex items-center gap-1">
                      📋 Facility Manager
                    </span>
                    <span className="text-[10px] opacity-80 mt-1">Full Operations</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteRoleInput('editor')}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      inviteRoleInput === 'editor'
                        ? 'bg-amber-500/10 border-amber-500 text-amber-400 shadow-md shadow-amber-500/10'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-extrabold flex items-center gap-1">
                      ✏️ Staff Editor
                    </span>
                    <span className="text-[10px] opacity-80 mt-1">Check-in Staff</span>
                  </button>
                </div>
              </div>
            )}

            {/* Super Admin Security Alert */}
            {inviteRoleInput === 'super_admin' && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-300 text-[11px] flex items-start gap-2 animate-fade-in">
                <Shield className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <span><strong>Security Notice:</strong> Super Admin role grants full global administrative privileges including managing system fees, viewing revenue, and configuring platform settings.</span>
              </div>
            )}

            {inviteSuccessInfo && (
              <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 text-xs space-y-2 animate-fade-in">
                <div className="flex items-center space-x-2 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>Invitation successfully created and email dispatched to {inviteSuccessInfo.email}!</span>
                </div>

                {inviteSuccessInfo.link && (
                  <div className="pt-2">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                      SHAREABLE INVITATION LINK
                    </label>
                    <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-2 font-mono text-[11px] text-brand-lime break-all">
                      <span className="flex-1 truncate mr-2">{inviteSuccessInfo.link}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(inviteSuccessInfo.link);
                          setCopiedInviteLink(true);
                          setTimeout(() => setCopiedInviteLink(false), 3000);
                          showModalAlert('Link Copied', 'Invite link copied to clipboard!', 'success');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-sans font-bold transition-all flex items-center gap-1 cursor-pointer flex-shrink-0"
                      >
                        {copiedInviteLink ? (
                          <>
                            <CheckCheck className="w-3.5 h-3.5 text-brand-emerald" />
                            <span className="text-brand-emerald font-bold">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSendInviteUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Recipient Email Address *</label>
                <input
                  type="email"
                  required
                  value={inviteEmailInput}
                  onChange={(e) => setInviteEmailInput(e.target.value)}
                  placeholder="e.g. user@picklezone.ph"
                  className="w-full bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none focus:border-brand-lime font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Recipient Name (Optional)</label>
                <input
                  type="text"
                  value={inviteNameInput}
                  onChange={(e) => setInviteNameInput(e.target.value)}
                  placeholder="e.g. Juan dela Cruz"
                  className="w-full bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none focus:border-brand-lime"
                />
              </div>

              {/* Locked Facility Badge for Client Admin */}
              {!isSuperAdmin && (
                <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5 animate-fade-in">
                  <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    Assigned Organization / Facility
                  </label>
                  <div className="flex items-center gap-2 text-xs font-bold text-brand-lime">
                    <Building2 className="w-4 h-4 text-brand-lime/80" />
                    <span>{effectiveOrgName || myCompany?.name || 'Your Facility'}</span>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Invited staff member will be tagged as Pending and linked to this facility.
                  </p>
                </div>
              )}

              {/* Dynamic Field: Facility / Company Name for Client Admin */}
              {inviteRoleInput === 'client_admin' && (
                <div className="space-y-4 animate-fade-in">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Assigned Facility / Company Name *</label>
                    <input
                      type="text"
                      required
                      value={inviteCompanyNameInput}
                      onChange={(e) => setInviteCompanyNameInput(e.target.value)}
                      placeholder="e.g. PickleZone Libmanan"
                      className="w-full bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>

                  {isSuperAdmin && (
                    <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
                      <label className="block text-xs font-extrabold text-brand-lime uppercase tracking-wider flex items-center gap-1.5">
                        ⚡ Licensing & Subscription Tier *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setInviteSubscriptionPlan('trial')}
                          className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                            inviteSubscriptionPlan === 'trial'
                              ? 'bg-amber-500/15 border-amber-500 text-amber-300 shadow-sm shadow-amber-500/10'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          ⚡ Trial Access
                        </button>
                        <button
                          type="button"
                          onClick={() => setInviteSubscriptionPlan('monthly')}
                          className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                            inviteSubscriptionPlan === 'monthly'
                              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300 shadow-sm shadow-emerald-500/10'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          📅 Monthly Sub (+30d)
                        </button>
                        <button
                          type="button"
                          onClick={() => setInviteSubscriptionPlan('yearly')}
                          className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                            inviteSubscriptionPlan === 'yearly'
                              ? 'bg-cyan-500/15 border-cyan-500 text-cyan-300 shadow-sm shadow-cyan-500/10'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          🗓️ Yearly Sub (+365d)
                        </button>
                        <button
                          type="button"
                          onClick={() => setInviteSubscriptionPlan('lifetime')}
                          className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                            inviteSubscriptionPlan === 'lifetime'
                              ? 'bg-purple-500/15 border-purple-500 text-purple-300 shadow-sm shadow-purple-500/10'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          ♾️ Lifetime Sub
                        </button>
                      </div>

                      {inviteSubscriptionPlan === 'trial' && (
                        <div className="pt-2 border-t border-slate-800 space-y-1.5">
                          <label className="block text-[11px] font-bold text-slate-400 uppercase">Trial Access Duration</label>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {[
                              { label: '24 Hours', days: 1 },
                              { label: '3 Days', days: 3 },
                              { label: '7 Days', days: 7 },
                              { label: '14 Days', days: 14 },
                              { label: '30 Days', days: 30 },
                            ].map((opt) => (
                              <button
                                key={opt.days}
                                type="button"
                                onClick={() => setInviteTrialDays(opt.days)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                  inviteTrialDays === opt.days
                                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Dynamic Field: Department for Super Admin */}
              {inviteRoleInput === 'super_admin' && (
                <div className="animate-fade-in">
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Administrative Designation / Department (Optional)</label>
                  <input
                    type="text"
                    value={inviteDepartmentInput}
                    onChange={(e) => setInviteDepartmentInput(e.target.value)}
                    placeholder="e.g. Operations & Support Team"
                    className="w-full bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
              )}

              {/* Dynamic Field: Preferred Facility for Player */}
              {inviteRoleInput === 'player' && (
                <div className="animate-fade-in">
                  <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Preferred Facility Affiliation (Optional)</label>
                  <input
                    type="text"
                    value={inviteCompanyNameInput}
                    onChange={(e) => setInviteCompanyNameInput(e.target.value)}
                    placeholder="e.g. PickleZone Libmanan (or leave blank for Global)"
                    className="w-full bg-[#050711] border border-slate-800 rounded-xl p-3 text-xs font-semibold text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
              )}


              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setInviteModalOpen(false);
                    setInviteSuccessInfo(null);
                    setCopiedInviteLink(false);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white font-bold text-xs transition-all cursor-pointer"
                >
                  Close
                </button>

                <button
                  type="submit"
                  disabled={inviteLoading}
                  className="px-5 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs hover:bg-[#a6e224] transition-all shadow-lg shadow-brand-lime/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {inviteLoading
                      ? 'Sending Invite...'
                      : inviteRoleInput === 'editor'
                      ? 'Send Staff Editor Invite'
                      : inviteRoleInput === 'manager'
                      ? 'Send Manager Invite'
                      : inviteRoleInput === 'super_admin'
                      ? 'Send Super Admin Invite'
                      : inviteRoleInput === 'player'
                      ? 'Send Player Invite'
                      : 'Send Client Admin Invite'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Custom Modal Alert */}
      <AdminModalAlert alert={modalAlert} onClose={() => setModalAlert((prev) => ({ ...prev, open: false }))} />

      {/* Contact Support Modal (Client Admin & Manager) */}
      <AdminContactSupportModal
        isOpen={isSupportModalOpen}
        onClose={() => setIsSupportModalOpen(false)}
        user={user}
      />

      {/* Client Admin & Manager Support Tickets History Modal */}
      <AdminClientTicketsModal
        isOpen={isClientTicketsModalOpen}
        onClose={() => setIsClientTicketsModalOpen(false)}
        user={user}
        onOpenSubmitModal={() => setIsSupportModalOpen(true)}
      />

      {/* Manual Open Play Booking Modal */}
      <AdminManualOpenPlayBookingModal
        isOpen={manualOpenPlayModalState.isOpen}
        onClose={() => setManualOpenPlayModalState({ isOpen: false, event: null })}
        event={manualOpenPlayModalState.event}
        currentRegistrations={openPlayRegistrations}
        users={users}
        onSaveManualBooking={handleSaveManualOpenPlayRegistration}
        formatEventDateLong={formatEventDateLong}
        formatTime12h={formatTime12h}
      />
    </div>
  );
}