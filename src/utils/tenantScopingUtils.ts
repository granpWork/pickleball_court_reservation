import {
  type Booking,
  type Company,
  type Court,
  type TournamentRegistration,
  type UserAccount,
  isCourtAssociatedWithCompany,
} from '../components/admin/adminTypes';
import { type OpenPlayEvent } from '../components/OpenPlayDetails';

export { isCourtAssociatedWithCompany };

export interface TenantScopingContext {
  targetScopedCompany: Company | null;
  isSuperAdmin: boolean;
  effectiveAdminCourtIds: Set<string>;
  effectiveAdminCourts: Court[];
  effectiveAdminMatrixEvents: OpenPlayEvent[];
  currentUserEmail?: string;
  currentUserUid?: string;
}

export function isEventInTargetCompany(
  ev: OpenPlayEvent,
  ctx: Pick<
    TenantScopingContext,
    'isSuperAdmin' | 'targetScopedCompany' | 'effectiveAdminCourtIds' | 'currentUserEmail'
  >
): boolean {
  const { isSuperAdmin, targetScopedCompany, effectiveAdminCourtIds, currentUserEmail } = ctx;
  if (isSuperAdmin && !targetScopedCompany) return true;
  if (!targetScopedCompany) return false;
  if (ev.companyId) {
    return ev.companyId === targetScopedCompany.id;
  }
  const evEmail = ev.createdByEmail || (ev as any).hostEmail;
  if (
    evEmail &&
    targetScopedCompany.clientAdminEmail &&
    evEmail.toLowerCase() === targetScopedCompany.clientAdminEmail.toLowerCase()
  ) {
    return true;
  }
  if (ev.courtIds && ev.courtIds.some((id) => effectiveAdminCourtIds.has(id))) return true;
  if (
    ev.companyName &&
    targetScopedCompany.name &&
    ev.companyName.toLowerCase() === targetScopedCompany.name.toLowerCase()
  ) {
    return true;
  }
  if (currentUserEmail && evEmail && evEmail.toLowerCase() === currentUserEmail.toLowerCase()) {
    return true;
  }
  return false;
}

export function isBookingInTargetCompany(
  b: Booking,
  ctx: TenantScopingContext
): boolean {
  const {
    isSuperAdmin,
    targetScopedCompany,
    effectiveAdminCourtIds,
    effectiveAdminCourts,
    effectiveAdminMatrixEvents,
    currentUserEmail,
    currentUserUid,
  } = ctx;

  if (isSuperAdmin && !targetScopedCompany) return true;
  if (!targetScopedCompany) return false;

  const targetEventId =
    b.openPlayEventId || (b.type === 'open_play' || b.type === 'openplay' ? b.courtId : '');
  if (targetEventId && effectiveAdminMatrixEvents.some((e) => e.id === targetEventId)) return true;
  if (b.companyId && b.companyId === targetScopedCompany.id) return true;
  if (effectiveAdminCourtIds.has(b.courtId)) return true;
  if (
    b.courtName &&
    effectiveAdminCourts.some((c) => c.name.toLowerCase() === b.courtName?.toLowerCase())
  ) {
    return true;
  }
  if (
    b.courtName &&
    effectiveAdminMatrixEvents.some((e) => e.title?.toLowerCase() === b.courtName?.toLowerCase())
  ) {
    return true;
  }
  if (
    b.openPlayTitle &&
    effectiveAdminMatrixEvents.some(
      (e) => e.title?.toLowerCase() === b.openPlayTitle?.toLowerCase()
    )
  ) {
    return true;
  }
  if (
    b.ownerCompanyName &&
    targetScopedCompany.name &&
    b.ownerCompanyName.toLowerCase() === targetScopedCompany.name.toLowerCase()
  ) {
    return true;
  }
  if (
    b.ownerEmail &&
    targetScopedCompany.clientAdminEmail &&
    b.ownerEmail.toLowerCase() === targetScopedCompany.clientAdminEmail.toLowerCase()
  ) {
    return true;
  }
  if (currentUserEmail && b.ownerEmail && b.ownerEmail.toLowerCase() === currentUserEmail.toLowerCase()) {
    return true;
  }
  if (currentUserUid && b.courtOwnerId && b.courtOwnerId === currentUserUid) return true;
  return false;
}

export function deduplicateById<T extends { id?: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  const noIdItems: T[] = [];
  for (const item of items) {
    if (item && item.id) {
      map.set(item.id, item);
    } else if (item) {
      noIdItems.push(item);
    }
  }
  return [...Array.from(map.values()), ...noIdItems];
}

export function resolveCheckoutStatus(record: {
  status?: string;
  paymentStatus?: string;
}): {
  isCancelled: boolean;
  isPending: boolean;
  isApproved: boolean;
} {
  const status = String(record.status || '').toLowerCase();
  const paymentStatus = String(record.paymentStatus || '').toLowerCase();

  const isCancelled =
    status === 'cancelled' || status === 'failed' || paymentStatus === 'failed';
  const isPending =
    !isCancelled &&
    (status === 'pending' ||
      paymentStatus === 'pending_verification' ||
      paymentStatus === 'pending' ||
      (!status && !paymentStatus));
  const isApproved =
    !isCancelled &&
    !isPending &&
    (status === 'approved' ||
      status === 'confirmed' ||
      paymentStatus === 'paid' ||
      paymentStatus === 'completed');

  return { isCancelled, isPending, isApproved };
}

export interface CompanyScopedUsersParams {
  users: UserAccount[];
  isSuperAdmin: boolean;
  targetScopedCompany: Company | null;
  isStaffMember: (u: UserAccount) => boolean;
  bookings: Booking[];
  openPlayRegistrations: Array<{
    id?: string;
    userId?: string;
    playerName?: string;
    userName?: string;
    name?: string;
    playerEmail?: string;
    userEmail?: string;
    email?: string;
    playerPhone?: string;
    userPhone?: string;
    phone?: string;
    duprId?: string;
    duprRating?: number | string;
    createdAt?: string;
  }>;
  tournamentRegistrations: TournamentRegistration[];
}

export function buildCompanyScopedUsers({
  users,
  isSuperAdmin,
  targetScopedCompany,
  isStaffMember,
  bookings,
  openPlayRegistrations,
  tournamentRegistrations,
}: CompanyScopedUsersParams): UserAccount[] {
  const associatedUids = new Set<string>();
  const associatedEmails = new Set<string>();
  const synthesizedByKey = new Map<string, UserAccount>();

  const registerCandidate = (candidate: {
    uid?: string;
    name?: string;
    email?: string;
    phone?: string;
    duprId?: string;
    duprRating?: number | string;
    createdAt?: string;
  }) => {
    const uid = (candidate.uid || '').trim();
    const emailNorm = (candidate.email || '').trim().toLowerCase();
    if (uid) associatedUids.add(uid);
    if (emailNorm) associatedEmails.add(emailNorm);

    const key = emailNorm || uid;
    if (!key || synthesizedByKey.has(key)) return;
    synthesizedByKey.set(key, {
      uid: uid || `guest-${key}`,
      name: (candidate.name || emailNorm || 'Player').trim(),
      email: emailNorm || candidate.email || '',
      phone: candidate.phone,
      duprId: candidate.duprId,
      duprRating: candidate.duprRating !== undefined ? String(candidate.duprRating) : undefined,
      role: 'player',
      status: 'active',
      companyId: targetScopedCompany?.id,
      companyName: targetScopedCompany?.name,
      createdAt: candidate.createdAt,
    });
  };

  for (const b of bookings) {
    registerCandidate({
      uid: b.user?.uid,
      name: b.user?.name || b.userName,
      email: b.user?.email || b.userEmail,
      phone: b.user?.phone || b.userPhone,
      createdAt: b.createdAt,
    });
  }

  for (const r of openPlayRegistrations) {
    registerCandidate({
      uid: r.userId,
      name: r.playerName || r.userName || r.name,
      email: r.playerEmail || r.userEmail || r.email,
      phone: r.playerPhone || r.userPhone || r.phone,
      duprId: r.duprId,
      duprRating: r.duprRating,
      createdAt: r.createdAt,
    });
  }

  for (const tr of tournamentRegistrations) {
    if (tr.primaryPlayer) {
      registerCandidate({
        uid: tr.userId,
        name: tr.primaryPlayer.name,
        email: tr.primaryPlayer.email,
        phone: tr.primaryPlayer.phone,
        duprId: tr.primaryPlayer.duprId,
        createdAt: tr.createdAt,
      });
    }
    if (tr.partnerPlayer) {
      registerCandidate({
        name: tr.partnerPlayer.name,
        email: tr.partnerPlayer.email,
        phone: tr.partnerPlayer.phone,
        duprId: tr.partnerPlayer.duprId,
        createdAt: tr.createdAt,
      });
    }
  }

  const result: UserAccount[] = [];
  const seenKeys = new Set<string>();

  for (const u of users) {
    const uid = (u.uid || '').trim();
    const emailNorm = (u.email || '').trim().toLowerCase();

    const isAssociated =
      (isSuperAdmin && !targetScopedCompany) ||
      isStaffMember(u) ||
      Boolean(targetScopedCompany && u.companyId && u.companyId === targetScopedCompany.id) ||
      (uid ? associatedUids.has(uid) : false) ||
      (emailNorm ? associatedEmails.has(emailNorm) : false);

    if (!isAssociated) continue;
    const key = emailNorm || uid;
    if (key) seenKeys.add(key);
    result.push(u);
  }

  for (const [key, synth] of synthesizedByKey.entries()) {
    if (seenKeys.has(key)) continue;
    if (synth.uid && result.some((u) => u.uid === synth.uid)) continue;
    seenKeys.add(key);
    result.push(synth);
  }

  return result;
}

