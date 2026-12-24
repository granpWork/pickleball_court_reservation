export type BookingCategory = 'regular' | 'company_block' | 'maintenance' | 'tournament' | 'vip';

export interface BookingCategoryMeta {
  id: BookingCategory;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export const BOOKING_CATEGORIES: BookingCategoryMeta[] = [
  {
    id: 'regular',
    label: 'Regular Walk-in / Public',
    shortLabel: 'Regular',
    description: 'Standard player or walk-in customer booking with standard rates',
    iconName: 'User',
    badgeBg: 'bg-emerald-950/40',
    badgeText: 'text-emerald-400',
    badgeBorder: 'border-emerald-800/50',
  },
  {
    id: 'company_block',
    label: 'Company / Private Event',
    shortLabel: 'Company Event',
    description: 'Court reserved for internal company matters, staff events, or private use',
    iconName: 'Building2',
    badgeBg: 'bg-purple-950/40',
    badgeText: 'text-purple-300',
    badgeBorder: 'border-purple-800/50',
  },
  {
    id: 'maintenance',
    label: 'Facility Maintenance',
    shortLabel: 'Maintenance',
    description: 'Blocked for cleaning, court surface repairs, net replacement, or facility work',
    iconName: 'Wrench',
    badgeBg: 'bg-amber-950/40',
    badgeText: 'text-amber-300',
    badgeBorder: 'border-amber-800/50',
  },
  {
    id: 'tournament',
    label: 'Tournament / League',
    shortLabel: 'Tournament',
    description: 'Reserved for official tournaments, league matches, or organized competitions',
    iconName: 'Trophy',
    badgeBg: 'bg-cyan-950/40',
    badgeText: 'text-cyan-300',
    badgeBorder: 'border-cyan-800/50',
  },
  {
    id: 'vip',
    label: 'VIP / Member Reserved',
    shortLabel: 'VIP Reserved',
    description: 'Priority reservation for VIP guests, club partners, or court sponsors',
    iconName: 'Crown',
    badgeBg: 'bg-rose-950/40',
    badgeText: 'text-rose-300',
    badgeBorder: 'border-rose-800/50',
  },
];

export interface Booking {
  id: string;
  bookingId?: string;
  type?: 'court' | 'open_play' | 'openplay' | 'tournament' | 'bootcamp' | 'coaching';
  bookingCategory?: BookingCategory;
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

export interface BookingUpdatePayload {
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  paymentMethod?: string;
  totalCost?: number;
  date?: string;
  slots?: string[];
  courtId?: string;
  courtName?: string;
  status?: 'pending' | 'approved' | 'cancelled';
}

export interface VoucherRedemptionRecord {
  id: string;
  bookingReference: string;
  customerName: string;
  customerEmail: string;
  discountAmount: number;
  redeemedAt: string;
  courtName?: string;
  companyName?: string;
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

export type UserRole = 'super_admin' | 'client_admin' | 'manager' | 'editor' | 'player';

export type EmailNotificationPermissionKey =
  | 'notifyNewCheckouts'
  | 'notifyReceiptUploads'
  | 'notifyRefundRequests'
  | 'notifyPendingPaymentReminders'
  | 'notifyBookingStatusUpdates';

export interface UserPermissions {
  canManageBookings?: boolean;
  canManageCourts?: boolean;
  canManageOpenPlay?: boolean;
  canManageTournaments?: boolean;
  canManageVouchers?: boolean;
  canViewFinancials?: boolean;
  canManageTeam?: boolean;
  // Granular Automated Email Notification Flags
  notifyNewCheckouts?: boolean;
  notifyReceiptUploads?: boolean;
  notifyRefundRequests?: boolean;
  notifyPendingPaymentReminders?: boolean;
  notifyBookingStatusUpdates?: boolean;
}

export const EMAIL_NOTIFICATION_PERMISSION_ITEMS: {
  key: EmailNotificationPermissionKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'notifyNewCheckouts',
    label: 'New Checkouts & Reservations',
    description: 'Instant alert when a customer submits a Court, Open Play, Tournament, or Bootcamp checkout.',
  },
  {
    key: 'notifyReceiptUploads',
    label: 'Payment Receipt Uploads',
    description: 'Alert when a customer uploads or updates their GCash payment receipt screenshot.',
  },
  {
    key: 'notifyRefundRequests',
    label: 'Cancellation & Refund Requests',
    description: 'Alert when a player cancels a reservation and submits a refund request.',
  },
  {
    key: 'notifyPendingPaymentReminders',
    label: 'Pending Payment Reminders',
    description: 'Periodic reminder emails when customer checkouts are awaiting verification.',
  },
  {
    key: 'notifyBookingStatusUpdates',
    label: 'Booking Approvals, Rejections & Refunds',
    description: 'Audit notification when a reservation is approved, rejected, or refunded.',
  },
];

export function getUserEffectivePermissions(user?: { role?: string; permissions?: UserPermissions } | null): UserPermissions {
  const role = user?.role;
  const customPerms = user?.permissions || {};

  if (role === 'super_admin' || role === 'client_admin') {
    return {
      canManageBookings: true,
      canManageCourts: true,
      canManageOpenPlay: true,
      canManageTournaments: true,
      canManageVouchers: true,
      canViewFinancials: true,
      canManageTeam: true,
      notifyNewCheckouts: customPerms.notifyNewCheckouts ?? true,
      notifyReceiptUploads: customPerms.notifyReceiptUploads ?? true,
      notifyRefundRequests: customPerms.notifyRefundRequests ?? true,
      notifyPendingPaymentReminders: customPerms.notifyPendingPaymentReminders ?? true,
      notifyBookingStatusUpdates: customPerms.notifyBookingStatusUpdates ?? true,
    };
  }

  if (role === 'editor') {
    return {
      canManageBookings: customPerms.canManageBookings ?? true,
      canManageCourts: customPerms.canManageCourts ?? false,
      canManageOpenPlay: customPerms.canManageOpenPlay ?? true,
      canManageTournaments: customPerms.canManageTournaments ?? true,
      canManageVouchers: customPerms.canManageVouchers ?? false,
      canViewFinancials: customPerms.canViewFinancials ?? false,
      canManageTeam: customPerms.canManageTeam ?? false,
      notifyNewCheckouts: customPerms.notifyNewCheckouts ?? false,
      notifyReceiptUploads: customPerms.notifyReceiptUploads ?? false,
      notifyRefundRequests: customPerms.notifyRefundRequests ?? false,
      notifyPendingPaymentReminders: customPerms.notifyPendingPaymentReminders ?? false,
      notifyBookingStatusUpdates: customPerms.notifyBookingStatusUpdates ?? false,
    };
  }

  // Manager or default staff role
  return {
    canManageBookings: customPerms.canManageBookings ?? true,
    canManageCourts: customPerms.canManageCourts ?? true,
    canManageOpenPlay: customPerms.canManageOpenPlay ?? true,
    canManageTournaments: customPerms.canManageTournaments ?? true,
    canManageVouchers: customPerms.canManageVouchers ?? true,
    canViewFinancials: customPerms.canViewFinancials ?? true,
    canManageTeam: customPerms.canManageTeam ?? false,
    notifyNewCheckouts: customPerms.notifyNewCheckouts ?? true,
    notifyReceiptUploads: customPerms.notifyReceiptUploads ?? true,
    notifyRefundRequests: customPerms.notifyRefundRequests ?? true,
    notifyPendingPaymentReminders: customPerms.notifyPendingPaymentReminders ?? true,
    notifyBookingStatusUpdates: customPerms.notifyBookingStatusUpdates ?? true,
  };
}

export type SubscriptionPlan = 'trial' | 'monthly' | 'yearly' | 'lifetime' | 'custom';
export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'expired';
export type AdminCourtsSubTab = 'list' | 'manual_booking';
export type AdminBookingsSubTab = 'list' | 'calendar';
export type AdminCompaniesSubTab = 'all' | 'reviews';

export interface UserAccount {
  uid?: string;
  name: string;
  email: string;
  role?: UserRole | string;
  status?: 'active' | 'inactive' | 'pending' | 'deleted';
  phone?: string;
  duprId?: string;
  duprRating?: string;
  adminDuprId?: string;
  adminDuprRating?: string;
  skillLevel?: string;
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
  // Subscription & Licensing fields
  subscriptionPlan?: SubscriptionPlan;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionStartedAt?: string;
  subscriptionExpiresAt?: string;
  isTrialClient?: boolean;
  trialExpiresAt?: string;
  trialDurationDays?: number;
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

export interface Company {
  id: string;
  name: string;
  address: string;
  clientAdminEmail: string;
  createdAt: string;
  status?: 'pending' | 'active' | 'inactive';
  phone?: string;
  description?: string;
  websiteUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  logoUrl?: string;
  addressLine1?: string;
  addressLine2?: string;
  barangay?: string;
  municipality?: string;
  province?: string;
  region?: string;
  country?: string;
  postalCode?: string;
  bookingLeadTimeMinutes?: number;
  operatingHours?: DailyOperatingHoursMap;
  subdomain?: string;
  // Subscription & Licensing fields
  subscriptionPlan?: SubscriptionPlan;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionStartedAt?: string;
  subscriptionExpiresAt?: string;
  isTrialClient?: boolean;
  trialExpiresAt?: string;
  cancelRequestedAt?: string;
  cancelReason?: string;
  forceTerminated?: boolean;
  forceTerminatedAt?: string;
  forceTerminatedBy?: string;
  messengerTemplate?: string;
  forceTerminatedReason?: string;
}

export function getEffectiveSubscriptionExpiry(entity?: any): Date | null {
  if (!entity) return null;
  const plan = entity.subscriptionPlan;
  if (plan === 'lifetime' && !entity.forceTerminated) return null;

  const expiryStr = entity.subscriptionExpiresAt || entity.trialExpiresAt;
  if (!expiryStr) return null;
  const d = new Date(expiryStr);
  return isNaN(d.getTime()) ? null : d;
}

export function isSubscriptionExpired(entity?: any): boolean {
  if (!entity) return false;
  if (entity.forceTerminated || entity.subscriptionStatus === 'expired') return true;
  if (entity.subscriptionPlan === 'lifetime') return false;

  const expiryDate = getEffectiveSubscriptionExpiry(entity);
  if (!expiryDate) return false;
  return new Date().getTime() > expiryDate.getTime();
}

export function getSubscriptionRemainingDays(entity?: any): number | null {
  if (!entity) return null;
  if (entity.forceTerminated) return 0;
  const expiryDate = getEffectiveSubscriptionExpiry(entity);
  if (!expiryDate) return null;
  const diffMs = expiryDate.getTime() - new Date().getTime();
  if (diffMs <= 0) return 0;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return diffDays;
}

export interface RentalItem {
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

export interface Court {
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
  streetAddress?: string;
  address?: string;
  imageUrl?: string;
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
  isPublished?: boolean;
  status?: string;
  policies?: CourtPolicies;
  latitude?: number;
  longitude?: number;
}

export interface GcashAccount {
  id: string;
  paymentName?: string;
  gcashName: string;
  gcashNumber: string;
  gcashQrCode: string;
}

export interface AdminUser {
  uid?: string;
  name: string;
  email: string;
  role?: string;
  isAdmin?: boolean;
}

export interface AdminDashboardProps {
  setView: (view: 'landing' | 'login' | 'register' | 'admin' | 'details' | 'checkout' | 'lookup' | 'profile' | any) => void;
  user: AdminUser | null;
  onLogout: () => void;
  onSelectCourt?: (courtId: string) => void;
  setSelectedCourtId?: (courtId: string) => void;
}

export interface ShortLink {
  id: string;
  title: string;
  shortSlug: string;
  companySlug?: string;
  shortUrl: string;
  originalUrl: string;
  companyId?: string;
  companyName?: string;
  companyLogoUrl?: string;
  createdByEmail?: string;
  createdAt: string;
  clickCount: number;
  isActive?: boolean;
  expiresAt?: string | null;
}

export interface SupportTicket {
  id: string;
  ticketId: string;
  senderName: string;
  senderEmail: string;
  senderRole?: string;
  facilityName?: string;
  category: 'technical' | 'billing' | 'courts' | 'permissions' | 'feature' | 'general';
  priority: 'low' | 'medium' | 'urgent';
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved';
  submittedAt: string;
  adminNotes?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export type AdminTab = 'dashboard' | 'bookings' | 'courts' | 'users' | 'companies' | 'checkouts' | 'settings' | 'team' | 'openplay' | 'tournaments' | 'match_matrix' | 'policies' | 'vouchers' | 'service_fee' | 'shortener' | 'support' | 'image_converter' | 'integrations';

export type TournamentType =
  | 'Mini Tournament'
  | 'Club Tournament'
  | 'Open / Major Tournament'
  | 'Charity / Exhibition';

export type TournamentMatchFormat = 'singles' | 'doubles';

export interface TournamentEvent {
  id: string;
  name: string;
  tournamentType: TournamentType;
  matchFormat: TournamentMatchFormat;
  eventDate: string;
  startTime: string;
  endTime: string;
  maxPlayers: number;
  entryPrice: number;
  posterImageUrl?: string;
  rulesPosterUrls?: string[];
  description: string;
  guidelines?: string;
  location?: string;
  courtIds?: string[];
  courtNames?: string[];
  gcashAccountId?: string;
  gcashName?: string;
  gcashNumber?: string;
  gcashQrCode?: string;
  isDupr?: boolean;
  status: 'draft' | 'active' | 'completed' | 'cancelled' | 'expired';
  companyId?: string;
  companyName?: string;
  companyLogoUrl?: string;
  createdByUid?: string;
  createdByEmail?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TournamentParticipant {
  name: string;
  email: string;
  phone: string;
  duprId?: string;
  isRegisteredUser: boolean;
  emailVerified: boolean;
  verificationToken?: string;
  verifiedAt?: string;
}

export interface TournamentRegistration {
  id: string;
  tournamentId: string;
  tournamentName: string;
  matchFormat: TournamentMatchFormat;
  userId?: string;
  primaryPlayer: TournamentParticipant;
  partnerPlayer?: TournamentParticipant;
  totalPlayers: 1 | 2;
  totalAmount: number;
  paymentMethod: 'gcash' | 'free';
  paymentStatus: 'pending_verification' | 'paid' | 'rejected';
  gcashReferenceNumber?: string;
  receiptImageUrl?: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  companyId?: string;
  companyName?: string;
  createdAt: string;
}
export type AdminSettingsSubTab = 'profile' | 'organization' | 'team' | 'policies' | 'reminders' | 'gcash' | 'lead_time' | 'service_fee' | 'subscription' | 'integrations' | 'messenger';
export type AdminIntegrationsSubTab = 'google_ai' | 'dupr' | 'webhooks';
export type DuprEnvironment = 'prod' | 'uat' | 'staging';

export interface GoogleAiIntegrationSettings {
  enabled?: boolean;
  apiKey: string;
  defaultModel: string;
  status: 'unconfigured' | 'connected' | 'error';
  companyId?: string;
  lastTestedAt?: string;
  lastTestMessage?: string;
  updatedAt?: string;
  updatedByEmail?: string;
}

export interface DuprEnvironmentConfig {
  clientId: string;
  clientKey: string;
  clientSecret: string;
  apiUrl: string;
  webhookSecret?: string;
  autoSyncCompletedMatches: boolean;
  status: 'unconfigured' | 'configured' | 'connected' | 'error';
  lastTestedAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface DuprIntegrationSettings {
  activeEnvironment: DuprEnvironment;
  environments: {
    prod: DuprEnvironmentConfig;
    uat: DuprEnvironmentConfig;
    staging: DuprEnvironmentConfig;
  };
}

export const SLOTS = [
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

export const getSlotPrice = (startHour: number, dayPrice = 100, nightPrice = 150) => {
  return startHour >= 18 ? nightPrice : dayPrice;
};

export const DEFAULT_OPERATING_HOURS: DailyOperatingHoursMap = {
  monday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  tuesday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  wednesday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  thursday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  friday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  saturday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
  sunday: { isOpen: true, openTime: '05:00 AM', closeTime: '10:00 PM' },
};

export const DAYS_OF_WEEK: { key: keyof DailyOperatingHoursMap; label: string }[] = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
];

export const OPERATING_TIME_OPTIONS = [
  '05:00 AM', '06:00 AM', '07:00 AM', '08:00 AM', '09:00 AM', '10:00 AM', '11:00 AM', '12:00 PM',
  '01:00 PM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM', '06:00 PM', '07:00 PM', '08:00 PM',
  '09:00 PM', '10:00 PM', '11:00 PM', '12:00 AM'
];

export const parseTimeStringToHour = (timeStr: string): number => {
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

export const BOOKING_COLOR_THEMES = [
  { border: 'border-emerald-500/50', bg: 'bg-emerald-950/25', text: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-500' },
  { border: 'border-cyan-500/50', bg: 'bg-cyan-950/25', text: 'text-cyan-400', badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', dot: 'bg-cyan-500' },
  { border: 'border-purple-500/50', bg: 'bg-purple-950/25', text: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40', dot: 'bg-purple-500' },
  { border: 'border-amber-500/50', bg: 'bg-amber-950/25', text: 'text-amber-400', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40', dot: 'bg-amber-500' },
  { border: 'border-indigo-500/50', bg: 'bg-indigo-950/25', text: 'text-indigo-400', badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40', dot: 'bg-indigo-500' },
  { border: 'border-rose-500/50', bg: 'bg-rose-950/25', text: 'text-rose-400', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40', dot: 'bg-rose-500' },
];

export const getBookingColorTheme = (bookingKey: string) => {
  let hash = 0;
  for (let i = 0; i < bookingKey.length; i++) {
    hash = bookingKey.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % BOOKING_COLOR_THEMES.length;
  return BOOKING_COLOR_THEMES[index];
};

export type BookingScheduleState = 'upcoming' | 'in_progress' | 'completed';

export const getBookingScheduleState = (dateStr: string, slots?: string[]): BookingScheduleState => {
  if (!dateStr) return 'upcoming';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return 'upcoming';
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (!year || !month || !day) return 'upcoming';

  const now = new Date();
  const bookingDateStart = new Date(year, month - 1, day, 0, 0, 0);
  const bookingDateEnd = new Date(year, month - 1, day, 23, 59, 59);

  if (now < bookingDateStart) {
    return 'upcoming';
  }

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  if (bookingDateEnd < todayStart) {
    return 'completed';
  }

  // Date is TODAY: evaluate time slots if provided
  if (!slots || slots.length === 0) {
    return 'upcoming';
  }

  const parseSlotHour = (sStr: string): { start: number; end: number } => {
    const parts = sStr.split(' - ');
    const parseSingleHour = (t: string) => {
      const match = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
      if (match) {
        let h = parseInt(match[1], 10);
        const ampm = match[3]?.toUpperCase();
        if (ampm === 'PM' && h < 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;
        return h;
      }
      return 0;
    };
    if (parts.length === 2) {
      const s = parseSingleHour(parts[0]);
      const e = parseSingleHour(parts[1]);
      return { start: s, end: e || s + 1 };
    }
    const h = parseSingleHour(sStr);
    return { start: h, end: h + 1 };
  };

  const currentHour = now.getHours() + now.getMinutes() / 60;
  let minStart = 24;
  let maxEnd = 0;

  for (const slot of slots) {
    const { start, end } = parseSlotHour(slot);
    if (start < minStart) minStart = start;
    if (end > maxEnd) maxEnd = end;
  }

  if (currentHour < minStart) {
    return 'upcoming';
  }
  if (currentHour >= maxEnd) {
    return 'completed';
  }
  return 'in_progress';
};

export const isPastBookingDate = (dateStr: string, slots?: string[]): boolean => {
  return getBookingScheduleState(dateStr, slots) === 'completed';
};

export const REGIONS_FALLBACK = [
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

export interface OpenPlayMatchPlayer {
  id: string;
  name: string;
  photoUrl?: string;
  skillLevel?: string;
  type?: 'primary' | 'guest';
  duprId?: string;
  duprRating?: string;
  adminDuprId?: string;
  adminDuprRating?: string;
  isDummy?: boolean;
  lockedPartnerId?: string;
  lockedPartnerName?: string;
}

export interface OpenPlayMatch {
  id: string;
  eventId: string;
  round: number;
  matchName?: string;
  courtName: string;
  courtId?: string;
  gameType: 'doubles' | 'singles';
  targetPoints: number;
  status: 'scheduled' | 'in_progress' | 'completed';
  teamRed: {
    players: OpenPlayMatchPlayer[];
    score: number;
  };
  teamBlue: {
    players: OpenPlayMatchPlayer[];
    score: number;
  };
  winner?: 'red' | 'blue' | 'tie';
  wasReopened?: boolean;
  isChampionshipFinal?: boolean;
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface OpenPlayMatchRosterItem {
  id: string;
  registrationId?: string;
  name: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  type: 'primary' | 'guest';
  status: 'active' | 'resting' | 'absent';
  attendanceStatus?: 'present' | 'absent' | 'unmarked';
  isPresent?: boolean;
  checkedInAt?: string;
  skillLevel?: string;
  duprId?: string;
  adminDuprId?: string;
  duprRating?: string;
  adminDuprRating?: string;
  isDummy?: boolean;
  lockedPartnerId?: string;
  lockedPartnerName?: string;
}

export interface PlayerMatchStats {
  playerId: string;
  playerName: string;
  playerType: 'primary' | 'guest';
  totalMatches: number;
  completedMatches: number;
  wins: number;
  losses: number;
  ties: number;
  winRate: number;
  pointsScored: number;
  pointsConceded: number;
  pointDiff: number;
  courtsBreakdown: Record<string, number>;
}

export interface TeamScoringConfig {
  enabled: boolean;
  pointsPerWin: number;
  pointsPerLoss: number;
  enableHeadToHead: boolean;
  enableChampionshipFinal: boolean;
  finalTargetPoints: number;
  finalSideChangePoints: number;
}

export interface TeamMatchStats {
  teamId: string;
  teamName: string;
  players: OpenPlayMatchPlayer[];
  isLockedTeam: boolean;
  matchesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
  winRate: number;
  pointsScored: number;
  pointsAllowed: number;
  pointDiff: number;
  tournamentPoints: number;
  tiebreakerNote?: string;
}

/**
 * Robustly matches whether a court belongs to a given company / facility
 * by checking company ID, company name, client admin email, creator email, and owner ID.
 */
export function isCourtAssociatedWithCompany(court: Court | any, company: Company | any, currentUser?: { uid?: string; email?: string } | null): boolean {
  if (!court || !company) return false;

  // 1. Direct companyId match
  if (court.companyId && (court.companyId === company.id || (company.id && court.companyId.toString() === company.id.toString()))) return true;

  // 2. Company Name match (case-insensitive, ignoring generic placeholders)
  const compName = (company.name || '').trim().toLowerCase();
  const isGeneric = !compName || compName === 'picklepoint venue' || compName === 'book picklecourt venue';
  if (!isGeneric) {
    if (court.ownerCompanyName && court.ownerCompanyName.trim().toLowerCase() === compName) return true;
    if (court.companyName && court.companyName.trim().toLowerCase() === compName) return true;
  }

  // 3. Client Admin Email / Creator Email match
  const adminEmail = (company.clientAdminEmail || company.email || '').trim().toLowerCase();
  if (adminEmail) {
    if (court.ownerEmail && court.ownerEmail.trim().toLowerCase() === adminEmail) return true;
    if (court.createdByEmail && court.createdByEmail.trim().toLowerCase() === adminEmail) return true;
    if (court.ownerId && court.ownerId.trim().toLowerCase() === adminEmail) return true;
  }

  // 4. Owner ID match with company ID, company ownerId, or clientAdminUid
  if (court.ownerId && court.ownerId === company.id) return true;
  if (court.ownerId && company.ownerId && court.ownerId === company.ownerId) return true;
  if (court.ownerId && company.clientAdminUid && court.ownerId === company.clientAdminUid) return true;

  // 5. Current User UID / Email match if court was authored by current client admin
  if (currentUser) {
    if (currentUser.uid && court.ownerId && court.ownerId === currentUser.uid) return true;
    if (currentUser.email) {
      const uEmail = currentUser.email.trim().toLowerCase();
      if (court.ownerEmail && court.ownerEmail.trim().toLowerCase() === uEmail) return true;
      if (court.createdByEmail && court.createdByEmail.trim().toLowerCase() === uEmail) return true;
    }
  }

  return false;
}



