// Email Service Utility for Book Picklecourt Platform
import { db, isFirebaseConfigured } from '../firebase';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { getUserEffectivePermissions, type EmailNotificationPermissionKey, type UserPermissions } from '../components/admin/adminTypes';

export interface VenueNotificationRecipient {
  email: string;
  name: string;
  role: 'client_admin' | 'manager' | 'editor' | 'super_admin' | string;
  roleLabel: string;
}

export interface ResolveVenueRecipientsParams {
  companyId?: string;
  companyName?: string;
  courtId?: string;
  fallbackAdminEmail?: string;
  notificationKey: EmailNotificationPermissionKey;
}

/**
 * Resolves all active Client Admins, Facility Managers, and Staff Editors for a given venue
 * who have the specified `notificationKey` checked in their Email Notification Alerts permissions.
 * Queries Firestore `users` (and `companies` / `courts` if needed) with graceful `localStorage` fallback.
 */
export const resolveVenueNotificationRecipients = async ({
  companyId,
  companyName,
  courtId,
  fallbackAdminEmail,
  notificationKey,
}: ResolveVenueRecipientsParams): Promise<VenueNotificationRecipient[]> => {
  let resolvedCompanyId = (companyId || '').trim();
  let resolvedCompanyName = (companyName || '').trim();
  let resolvedFallbackEmail = (fallbackAdminEmail || '').trim().toLowerCase();

  // 1. If courtId is provided and companyId/companyName are missing, look up the court
  if (courtId && (!resolvedCompanyId || !resolvedCompanyName || !resolvedFallbackEmail)) {
    if (isFirebaseConfigured && db) {
      try {
        const courtSnap = await getDoc(doc(db, 'courts', courtId));
        if (courtSnap.exists()) {
          const cData = courtSnap.data();
          if (!resolvedCompanyId && cData.companyId) resolvedCompanyId = String(cData.companyId).trim();
          if (!resolvedCompanyName && cData.ownerCompanyName) resolvedCompanyName = String(cData.ownerCompanyName).trim();
          if (!resolvedFallbackEmail && cData.ownerEmail) resolvedFallbackEmail = String(cData.ownerEmail).trim().toLowerCase();
        }
      } catch (err) {
        console.warn('Failed to resolve court metadata for email recipients:', err);
      }
    }
    try {
      const localCourtsRaw = localStorage.getItem('picklepoint_courts');
      if (localCourtsRaw) {
        const localCourts = JSON.parse(localCourtsRaw);
        if (Array.isArray(localCourts)) {
          const foundCourt = localCourts.find((c: { id?: string }) => c.id === courtId);
          if (foundCourt) {
            if (!resolvedCompanyId && foundCourt.companyId) resolvedCompanyId = String(foundCourt.companyId).trim();
            if (!resolvedCompanyName && foundCourt.ownerCompanyName) resolvedCompanyName = String(foundCourt.ownerCompanyName).trim();
            if (!resolvedFallbackEmail && foundCourt.ownerEmail) resolvedFallbackEmail = String(foundCourt.ownerEmail).trim().toLowerCase();
          }
        }
      }
    } catch {
      // Ignore localStorage parse errors
    }
  }

  // 2. Look up company record if needed to enrich companyId / companyName / clientAdminEmail
  if (isFirebaseConfigured && db && (resolvedCompanyId || resolvedCompanyName)) {
    try {
      if (resolvedCompanyId) {
        const compSnap = await getDoc(doc(db, 'companies', resolvedCompanyId));
        if (compSnap.exists()) {
          const compData = compSnap.data();
          if (!resolvedCompanyName && compData.name) resolvedCompanyName = String(compData.name).trim();
          if (!resolvedFallbackEmail && compData.clientAdminEmail) {
            resolvedFallbackEmail = String(compData.clientAdminEmail).trim().toLowerCase();
          }
        }
      }
    } catch (err) {
      console.warn('Failed to resolve company record for email recipients:', err);
    }
  }

  interface CandidateUserRecord {
    id?: string;
    uid?: string;
    name?: string;
    email?: string;
    role?: string;
    status?: string;
    companyId?: string;
    companyName?: string;
    permissions?: Partial<UserPermissions>;
  }

  const userMap = new Map<string, CandidateUserRecord>();

  // 3. Load from localStorage first (so Firestore overrides stale local records, or provides fallback if offline)
  try {
    const localUsersRaw = localStorage.getItem('picklepoint_users');
    if (localUsersRaw) {
      const localUsers = JSON.parse(localUsersRaw);
      if (Array.isArray(localUsers)) {
        for (const u of localUsers) {
          const emailKey = (u?.email || '').trim().toLowerCase();
          if (emailKey) {
            userMap.set(emailKey, u);
          }
        }
      }
    }
  } catch {
    // Ignore localStorage parse errors
  }

  // Also check current session user in case the logged-in admin just updated their own permissions
  try {
    const sessionRaw = localStorage.getItem('picklepoint_session');
    if (sessionRaw) {
      const sessionUser = JSON.parse(sessionRaw);
      const emailKey = (sessionUser?.email || '').trim().toLowerCase();
      if (emailKey) {
        const existing = userMap.get(emailKey) || {};
        userMap.set(emailKey, { ...existing, ...sessionUser });
      }
    }
  } catch {
    // Ignore
  }

  // 4. Query Firestore `users` collection for live multi-device accuracy
  if (isFirebaseConfigured && db) {
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      usersSnap.forEach((docSnap) => {
        const data = docSnap.data() as CandidateUserRecord;
        const emailKey = (data?.email || '').trim().toLowerCase();
        if (emailKey) {
          const existing = userMap.get(emailKey) || {};
          userMap.set(emailKey, { ...existing, ...data, id: docSnap.id });
        }
      });
    } catch (err) {
      console.warn('Firestore users query failed in resolveVenueNotificationRecipients, using local cache:', err);
    }
  }

  const targetCompanyIdLower = resolvedCompanyId.toLowerCase();
  const targetCompanyNameLower = resolvedCompanyName.toLowerCase();

  // If we only have fallbackAdminEmail and not companyId/companyName, see if that admin user record has companyId/companyName
  if (!targetCompanyIdLower && !targetCompanyNameLower && resolvedFallbackEmail) {
    const fallbackUser = userMap.get(resolvedFallbackEmail);
    if (fallbackUser) {
      if (fallbackUser.companyId) resolvedCompanyId = String(fallbackUser.companyId).trim();
      if (fallbackUser.companyName) resolvedCompanyName = String(fallbackUser.companyName).trim();
    }
  }

  const finalCompIdLower = resolvedCompanyId.toLowerCase();
  const finalCompNameLower = resolvedCompanyName.toLowerCase();

  const recipients: VenueNotificationRecipient[] = [];
  const seenEmails = new Set<string>();
  let fallbackAdminMatchedInUsers = false;

  const formatRoleLabel = (role?: string): string => {
    if (role === 'client_admin') return 'Client Admin';
    if (role === 'manager') return 'Facility Manager';
    if (role === 'editor') return 'Staff Editor';
    if (role === 'super_admin') return 'Super Admin';
    return 'Venue Admin';
  };

  for (const [emailLower, u] of userMap.entries()) {
    if (!emailLower || !emailLower.includes('@')) continue;
    if (u.status === 'inactive' || u.status === 'deleted') continue;

    const uRole = u.role || 'player';
    if (!['client_admin', 'manager', 'editor'].includes(uRole)) continue;

    const uCompId = (u.companyId || '').trim().toLowerCase();
    const uCompName = (u.companyName || '').trim().toLowerCase();

    const matchesById = Boolean(finalCompIdLower && uCompId && uCompId === finalCompIdLower);
    const matchesByName = Boolean(finalCompNameLower && uCompName && uCompName === finalCompNameLower);
    const matchesFallbackEmail = Boolean(resolvedFallbackEmail && emailLower === resolvedFallbackEmail);

    if (!matchesById && !matchesByName && !matchesFallbackEmail) continue;

    if (matchesFallbackEmail) {
      fallbackAdminMatchedInUsers = true;
    }

    const effectivePerms = getUserEffectivePermissions({
      role: uRole,
      permissions: u.permissions,
    });

    if (effectivePerms[notificationKey]) {
      if (!seenEmails.has(emailLower)) {
        seenEmails.add(emailLower);
        recipients.push({
          email: (u.email || emailLower).trim(),
          name: u.name || formatRoleLabel(uRole),
          role: uRole,
          roleLabel: formatRoleLabel(uRole),
        });
      }
    }
  }

  // 5. If the fallbackAdminEmail was not found in the users collection at all, include it by default
  // (since client_admin defaults to true for all 5 notifications unless explicitly unchecked in users)
  if (
    resolvedFallbackEmail &&
    resolvedFallbackEmail.includes('@') &&
    !fallbackAdminMatchedInUsers &&
    !seenEmails.has(resolvedFallbackEmail)
  ) {
    seenEmails.add(resolvedFallbackEmail);
    recipients.push({
      email: resolvedFallbackEmail,
      name: resolvedCompanyName ? `${resolvedCompanyName} Admin` : 'Client Admin',
      role: 'client_admin',
      roleLabel: 'Client Admin',
    });
  }

  return recipients;
};

interface SendCustomEmailParams {
  toEmail: string;
  toName: string;
  subject: string;
  message: string;
  extraParams?: Record<string, unknown>;
}

interface BookingEmailParams {
  bookingId: string;
  courtName: string;
  date: string;
  slots: string[];
  totalCost: number;
  userEmail: string;
  userName: string;
  paymentMethod?: string;
  bookingReference?: string;
  ownerCompanyName?: string;
  ownerCompanyAddress?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  tournamentId?: string;
  tournamentGuidelinesUrl?: string;
}

const getBaseUrl = (): string => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return (import.meta.env.VITE_APP_BASE_URL as string) || 'http://localhost:5173';
};

const buildFacilityOwnerCard = (
  ownerCompanyName?: string,
  ownerCompanyAddress?: string,
  ownerEmail?: string,
  ownerPhone?: string,
  fallbackCourtName?: string
): string => {
  const name = ownerCompanyName || fallbackCourtName || 'Court Facility Host';
  const address = ownerCompanyAddress || 'Venue Location On File';

  return `
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-top: 16px; margin-bottom: 20px;">
      <tr>
        <td style="padding: 16px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 8px;">
            VENUE DETAILS
          </div>
          <div style="font-size: 15px; font-weight: 800; color: #ffffff; margin-bottom: 4px;">
            🏢 ${name}
          </div>
          <div style="font-size: 12px; color: #cbd5e1; margin-bottom: 4px;">
            📍 <strong>Facility Address:</strong> ${address}
          </div>
          ${ownerEmail ? `<div style="font-size: 12px; color: #94a3b8; margin-bottom: 2px;">✉️ <strong>Host Email:</strong> ${ownerEmail}</div>` : ''}
          ${ownerPhone ? `<div style="font-size: 12px; color: #94a3b8;">📞 <strong>Host Phone:</strong> ${ownerPhone}</div>` : ''}
        </td>
      </tr>
    </table>
  `;
};

const buildHtmlWrapper = (title: string, subtitle: string, bodyContent: string, ownerCompanyName?: string): string => {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0b132b; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0b132b; padding: 30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #0f172a; border-radius: 20px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);">
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 32px 28px; text-align: center; border-bottom: 1px solid #1e293b;">
              <div style="display: inline-block; padding: 6px 18px; background-color: rgba(166, 226, 36, 0.1); border: 1px solid rgba(166, 226, 36, 0.25); border-radius: 50px; margin-bottom: 14px;">
                <span style="font-size: 18px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">Book <span style="color: #a6e224;">Picklecourt</span></span>
              </div>
              <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #ffffff; line-height: 1.3;">
                ${title}
              </h1>
              ${subtitle ? `<p style="margin: 6px 0 0 0; font-size: 13px; color: #94a3b8;">${subtitle}</p>` : ''}
            </td>
          </tr>
          <!-- Body Content -->
          <tr>
            <td style="padding: 28px 28px 20px 28px;">
              ${bodyContent}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #0b132b; padding: 20px 28px; text-align: center; border-top: 1px solid #1e293b;">
              ${ownerCompanyName ? `<p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #cbd5e1;">Transaction Direct with <strong style="color: #ffffff;">${ownerCompanyName}</strong></p>` : ''}
              <p style="margin: 0 0 4px 0; font-size: 11px; color: #64748b;">
                Powered by Book Picklecourt Court Reservation Platform (Platform Provider)
              </p>
              <p style="margin: 0; font-size: 11px; color: #475569;">
                If you have questions regarding facility rules or schedules, contact the venue owner directly.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

let cachedHostingerMailboxResourceId: string | null = null;
let lastUsedHostingerToken: string | null = null;

const getHostingerMailboxResourceId = async (token: string, senderEmail: string): Promise<string | null> => {
  if (cachedHostingerMailboxResourceId && lastUsedHostingerToken === token) {
    return cachedHostingerMailboxResourceId;
  }
  try {
    const res = await fetch('https://api.mail.hostinger.com/api/v1/me', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    if (res.ok) {
      const json = await res.json();
      const mailboxes = json?.data?.mailboxes || [];
      const match = mailboxes.find((m: { address?: string; resourceId?: string }) => m.address?.toLowerCase() === senderEmail?.toLowerCase()) || mailboxes[0];
      if (match?.resourceId) {
        cachedHostingerMailboxResourceId = match.resourceId;
        lastUsedHostingerToken = token;
        return cachedHostingerMailboxResourceId;
      }
    } else {
      console.warn('Hostinger /api/v1/me check failed:', res.status, await res.text());
    }
  } catch (e) {
    console.warn('Hostinger Mail API me endpoint error:', e);
  }
  return null;
};

const sendHostingerMailApi = async (
  token: string,
  senderEmail: string,
  toEmail: string,
  toName: string,
  subject: string,
  htmlContent: string
): Promise<{ success: boolean; message: string }> => {
  void toName;
  try {
    const mailboxResourceId = await getHostingerMailboxResourceId(token, senderEmail);
    if (!mailboxResourceId) {
      return { success: false, message: 'Could not resolve Hostinger mailbox resourceId' };
    }

    const response = await fetch(`https://api.mail.hostinger.com/api/v1/mailboxes/${mailboxResourceId}/send`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: [toEmail],
        displayName: 'Book Picklecourt Platform',
        subject: subject,
        html: htmlContent,
        text: htmlContent.replace(/<[^>]*>?/gm, ''),
      }),
    });

    if (response.ok || response.status === 204) {
      return { success: true, message: 'Email sent successfully via Hostinger Mail API.' };
    } else {
      const errRes = await response.text();
      console.warn('Hostinger Mail API send error:', response.status, errRes);
      return { success: false, message: `Hostinger Mail API error (${response.status}): ${errRes}` };
    }
  } catch (err) {
    console.error('Hostinger Mail API network error:', err);
    return { success: false, message: 'Hostinger Mail API network error' };
  }
};

export const sendCustomUserEmail = async ({
  toEmail,
  toName,
  subject,
  message,
  extraParams = {},
}: SendCustomEmailParams): Promise<{ success: boolean; message: string }> => {
  const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID;
  const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
  const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;
  const hostingerToken = import.meta.env.VITE_HOSTINGER_MAIL_API_TOKEN;
  const hostingerSenderEmail = import.meta.env.VITE_HOSTINGER_SENDER_EMAIL || 'no-reply@bookpicklecourt.com';

  // Format message as HTML wrapper if not already formatted
  const finalHtmlMessage = message.trim().startsWith('<!DOCTYPE') || message.trim().startsWith('<html')
    ? message
    : buildHtmlWrapper(
        subject,
        'Notification from Book Picklecourt',
        `<p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; whitespace: pre-line;">${message.replace(/\n/g, '<br/>')}</p>`
      );

  // 1. Try Hostinger Mail REST API first if token is available
  if (hostingerToken) {
    const hResult = await sendHostingerMailApi(
      hostingerToken,
      hostingerSenderEmail,
      toEmail,
      toName,
      subject,
      finalHtmlMessage
    );
    if (hResult.success) {
      return hResult;
    }
  }

  if (serviceId && templateId && publicKey) {
    try {
      const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          template_params: {
            to_email: toEmail,
            to_name: toName,
            email: toEmail,
            user_email: toEmail,
            subject: subject,
            message: finalHtmlMessage,
            reply_to: 'ran.peredo@gmail.com',
            ...extraParams,
          },
        }),
      });

      if (response.ok) {
        return { success: true, message: 'Email dispatched successfully via EmailJS.' };
      } else {
        const errText = await response.text();
        console.warn('EmailJS delivery failed, falling back to local simulation:', errText);
      }
    } catch (err) {
      console.warn('EmailJS network error, falling back to local simulation:', err);
    }
  }

  // Simulated Local Dispatch Fallback (Logs formatted output & stores simulated sent mail log)
  console.log(`%c[EMAIL SERVICE DISPATCH]`, 'color: #a6e224; font-weight: bold;');
  console.log(`To: ${toName} <${toEmail}>`);
  console.log(`Subject: ${subject}`);

  // Store in localStorage simulated sent emails history
  try {
    const existingLogs = JSON.parse(localStorage.getItem('picklepoint_sent_emails') || '[]');
    existingLogs.push({
      id: 'email-' + Date.now(),
      toEmail,
      toName,
      subject,
      message: finalHtmlMessage,
      sentAt: new Date().toISOString(),
    });
    localStorage.setItem('picklepoint_sent_emails', JSON.stringify(existingLogs));
  } catch (e) {
    console.error('Failed to log sent email to localStorage:', e);
  }

  return {
    success: true,
    message: `Email notification sent to ${toEmail} (Simulated Dispatch).`,
  };
};

export const sendBookingConfirmationEmail = async (
  booking: BookingEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const subject = `Booking Confirmation - ${booking.courtName} (${booking.date})`;
  const refCode = booking.bookingReference || booking.bookingId;
  const trackUrl = refCode
    ? `${baseUrl}?view=lookup&ref=${encodeURIComponent(refCode)}`
    : `${baseUrl}?view=lookup`;

    const ownerCard = buildFacilityOwnerCard(
      booking.ownerCompanyName,
      booking.ownerCompanyAddress,
      booking.ownerEmail,
      booking.ownerPhone,
      booking.courtName
    );

    const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${booking.userName}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      Thank you for reserving a court at <strong style="color: #a6e224;">${booking.ownerCompanyName || booking.courtName}</strong> via Book Picklecourt! Here are your reservation details:
    </p>

    <!-- Summary Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 20px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 12px;">
            RESERVATION SUMMARY
          </div>
          
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reference Code</span>
            <span style="font-size: 15px; color: #ffffff; font-weight: 800; font-family: monospace;">${refCode}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Venue / Court</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${booking.ownerCompanyName && booking.ownerCompanyName !== booking.courtName ? `${booking.ownerCompanyName} / ${booking.courtName}` : booking.courtName}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Date & Slot(s)</span>
            <span style="font-size: 13px; color: #cbd5e1;">${booking.date} &bull; ${booking.slots.join(', ')}</span>
          </div>

          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Total Paid</span>
            <span style="font-size: 16px; color: #a6e224; font-weight: 800;">₱${booking.totalCost.toLocaleString()}</span>
          </div>
        </td>
      </tr>
    </table>

    ${ownerCard}

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="${trackUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center;">
            Track Reservation Status &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Booking Confirmation',
    `Reservation for ${booking.courtName}`,
    bodyContent,
    booking.ownerCompanyName || booking.courtName
  );

  return sendCustomUserEmail({
    toEmail: booking.userEmail,
    toName: booking.userName,
    subject,
    message: htmlMessage,
  });
};

export const sendBookingStatusUpdateEmail = async (
  booking: BookingEmailParams,
  newStatus: 'approved' | 'cancelled'
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const isApproved = newStatus === 'approved';
  const statusTitle = isApproved ? 'Approved' : 'Cancelled';
  const refCode = booking.bookingReference || booking.bookingId || 'N/A';
  const trackUrl = refCode
    ? `${baseUrl}?view=lookup&ref=${encodeURIComponent(refCode)}`
    : `${baseUrl}?view=lookup`;
  const guidelinesUrl =
    booking.tournamentGuidelinesUrl ||
    (booking.tournamentId
      ? `${baseUrl}/?tournamentId=${encodeURIComponent(booking.tournamentId)}&expandGuidelines=1#tournament-guidelines`
      : '');

  const subject = `Booking Update: Reservation #${refCode} is ${statusTitle}`;

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${booking.userName}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      Your pickleball reservation has been <strong style="color: ${isApproved ? '#a6e224' : '#ef4444'};">${statusTitle}</strong>.
    </p>

    <!-- Details Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 24px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${isApproved ? '#a6e224' : '#ef4444'}; letter-spacing: 1px; margin-bottom: 12px;">
            RESERVATION SUMMARY
          </div>
          
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reference Code</span>
            <span style="font-size: 15px; color: #ffffff; font-weight: 800; font-family: monospace;">${refCode}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Venue / Court</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${booking.ownerCompanyName && booking.ownerCompanyName !== booking.courtName ? `${booking.ownerCompanyName} / ${booking.courtName}` : booking.courtName}</span>
          </div>

          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Date & Slot(s)</span>
            <span style="font-size: 13px; color: #cbd5e1;">${booking.date} &bull; ${booking.slots.join(', ')}</span>
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="${trackUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center; margin: 4px;">
            Track Reservation Status &rarr;
          </a>
          ${
            guidelinesUrl
              ? `<a href="${guidelinesUrl}" target="_blank" style="display: inline-block; padding: 14px 28px; background-color: #1e293b; color: #a6e224; border: 1px solid #a6e224; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; text-align: center; margin: 4px;">
                  View Tournament Guidelines &rarr;
                </a>`
              : ''
          }
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    `Reservation ${statusTitle}`,
    `Status update for ${booking.courtName}`,
    bodyContent
  );

  return sendCustomUserEmail({
    toEmail: booking.userEmail,
    toName: booking.userName,
    subject,
    message: htmlMessage,
  });
};

export interface TournamentRegistrationEmailParams {
  toEmail: string;
  playerName: string;
  tournamentName: string;
  tournamentType: string;
  matchFormat: 'singles' | 'doubles';
  eventDate: string;
  eventTime: string;
  venueLocation?: string;
  totalAmount: number;
  paymentStatus: 'pending_verification' | 'paid' | 'rejected';
  registrationId: string;
  partnerName?: string;
  guidelinesUrl: string;
}

export const sendTournamentRegistrationEmail = async (
  params: TournamentRegistrationEmailParams
): Promise<{ success: boolean; message: string }> => {
  const isPaid = params.paymentStatus === 'paid';
  const statusLabel = isPaid ? 'Confirmed' : 'Pending Payment Verification';
  const statusColor = isPaid ? '#a6e224' : '#fbbf24';
  const subject = `Tournament Registration ${isPaid ? 'Confirmed' : 'Received'}: ${params.tournamentName}`;

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.playerName}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      Thank you for registering for <strong style="color: #ffffff;">${params.tournamentName}</strong>. Your registration status is currently <strong style="color: ${statusColor};">${statusLabel}</strong>.
    </p>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 24px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${statusColor}; letter-spacing: 1px; margin-bottom: 12px;">
            🏆 TOURNAMENT REGISTRATION SUMMARY
          </div>
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reference Code</span>
            <span style="font-size: 14px; color: #ffffff; font-weight: 800; font-family: monospace;">${params.registrationId}</span>
          </div>
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Event &amp; Division</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${params.tournamentName} (${params.tournamentType} &bull; ${params.matchFormat === 'doubles' ? 'Doubles' : 'Singles'})</span>
          </div>
          ${
            params.partnerName
              ? `<div style="margin-bottom: 10px;">
                  <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Partner (+1)</span>
                  <span style="font-size: 13px; color: #38bdf8; font-weight: 700;">${params.partnerName}</span>
                </div>`
              : ''
          }
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Schedule &amp; Venue</span>
            <span style="font-size: 13px; color: #cbd5e1;">${params.eventDate} &bull; ${params.eventTime}${params.venueLocation ? ` &bull; ${params.venueLocation}` : ''}</span>
          </div>
          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Entry Fee</span>
            <span style="font-size: 14px; color: #a6e224; font-weight: 800;">${params.totalAmount > 0 ? `₱${params.totalAmount.toLocaleString()}` : 'FREE'}</span>
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="${params.guidelinesUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center;">
            View Tournament Guidelines &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Tournament Registration',
    params.tournamentName,
    bodyContent
  );

  return sendCustomUserEmail({
    toEmail: params.toEmail,
    toName: params.playerName,
    subject,
    message: htmlMessage,
  });
};

interface CompanyInvitationParams {
  companyName: string;
  companyAddress: string;
  clientAdminEmail: string;
  status?: 'pending' | 'active' | 'inactive';
}

export const sendCompanyInvitationEmail = async ({
  companyName,
  companyAddress,
  clientAdminEmail,
  status = 'pending',
}: CompanyInvitationParams): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const inviteLink = `${baseUrl}?invite=true&email=${encodeURIComponent(clientAdminEmail)}&company=${encodeURIComponent(companyName)}`;
  const isPending = status === 'pending';
  const subject = isPending
    ? `Welcome to Book Picklecourt! Organization Registration Pending Review: ${companyName}`
    : `Welcome to Book Picklecourt! Client Admin Invitation for ${companyName}`;

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Dear <strong style="color: #ffffff;">Client Admin</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      ${isPending
        ? `Your organization/venue has been registered on <strong style="color: #a6e224;">Book Picklecourt</strong> and is currently in <strong style="color: #facc15;">Pending Review</strong> status.`
        : `Congratulations! Your company/venue has been officially registered and activated on the <strong style="color: #a6e224;">Book Picklecourt Court Reservation Platform</strong>.`
      }
    </p>

    <!-- Venue Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 24px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 12px;">
            REGISTERED VENUE DETAILS
          </div>
          
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Organization / Venue Name</span>
            <span style="font-size: 15px; color: #ffffff; font-weight: 700;">${companyName}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Location Address</span>
            <span style="font-size: 13px; color: #cbd5e1;">${companyAddress}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Account Status</span>
            <span style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: ${isPending ? '#facc15' : '#a6e224'};">${isPending ? '⏳ Pending Review' : '✓ Active'}</span>
          </div>

          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Designated Admin Account</span>
            <span style="font-size: 13px; color: #a6e224; font-family: monospace; font-weight: 700;">${clientAdminEmail}</span>
          </div>
        </td>
      </tr>
    </table>

    <h3 style="margin: 0 0 14px 0; font-size: 13px; font-weight: 800; color: #ffffff; text-transform: uppercase; letter-spacing: 0.5px;">
      Next Steps to Access Your Account
    </h3>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 28px;">
      <tr>
        <td width="32" valign="top" style="padding-bottom: 10px;">
          <div style="width: 24px; height: 24px; background-color: rgba(166, 226, 36, 0.15); border: 1px solid rgba(166, 226, 36, 0.3); border-radius: 50%; color: #a6e224; font-weight: 800; font-size: 12px; line-height: 24px; text-align: center;">1</div>
        </td>
        <td style="padding-bottom: 10px; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
          Click the button below to claim your Client Admin account on the <strong style="color: #ffffff;">Book Picklecourt Portal</strong>.
        </td>
      </tr>
      <tr>
        <td width="32" valign="top" style="padding-bottom: 10px;">
          <div style="width: 24px; height: 24px; background-color: rgba(166, 226, 36, 0.15); border: 1px solid rgba(166, 226, 36, 0.3); border-radius: 50%; color: #a6e224; font-weight: 800; font-size: 12px; line-height: 24px; text-align: center;">2</div>
        </td>
        <td style="padding-bottom: 10px; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
          Sign in or Register using your email: <strong style="color: #a6e224;">${clientAdminEmail}</strong>
        </td>
      </tr>
      <tr>
        <td width="32" valign="top">
          <div style="width: 24px; height: 24px; background-color: rgba(166, 226, 36, 0.15); border: 1px solid rgba(166, 226, 36, 0.3); border-radius: 50%; color: #a6e224; font-weight: 800; font-size: 12px; line-height: 24px; text-align: center;">3</div>
        </td>
        <td style="font-size: 13px; color: #cbd5e1; line-height: 1.5;">
          Access your <strong style="color: #ffffff;">Client Admin Dashboard</strong> to manage courts, operating hours, prices, and player reservations.
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="${inviteLink}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center;">
            Confirm & Access Client Admin Portal &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Client Admin Invitation',
    `Venue registration for ${companyName}`,
    bodyContent
  );

  return sendCustomUserEmail({
    toEmail: clientAdminEmail,
    toName: companyName + ' Admin',
    subject,
    message: htmlMessage,
    extraParams: {
      company_name: companyName,
      company_address: companyAddress,
      client_admin_email: clientAdminEmail,
      base_url: baseUrl,
      login_link: inviteLink,
    },
  });
};

export const sendCompanyApprovalEmail = async ({
  companyName,
  companyAddress,
  clientAdminEmail,
}: CompanyInvitationParams): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const loginLink = `${baseUrl}?view=admin`;
  const subject = `🎉 Approved! Your Organization ${companyName} is Now Active on Book Picklecourt`;

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Dear <strong style="color: #ffffff;">${companyName} Administrator</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      Great news! Your partner organization application for <strong style="color: #a6e224;">${companyName}</strong> has been reviewed and <strong style="color: #a6e224;">approved</strong> by the Book Picklecourt Super Admin team.
    </p>

    <!-- Venue Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 24px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 12px;">
            APPROVED VENUE ACCOUNT
          </div>
          
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Organization / Venue</span>
            <span style="font-size: 15px; color: #ffffff; font-weight: 700;">${companyName}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Location Address</span>
            <span style="font-size: 13px; color: #cbd5e1;">${companyAddress}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Status</span>
            <span style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: #a6e224;">✓ Active & Operational</span>
          </div>

          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Client Admin Email</span>
            <span style="font-size: 13px; color: #a6e224; font-family: monospace; font-weight: 700;">${clientAdminEmail}</span>
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="${loginLink}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center;">
            Log in to Client Admin Dashboard &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Organization Approved',
    `${companyName} is active on Book Picklecourt`,
    bodyContent
  );

  return sendCustomUserEmail({
    toEmail: clientAdminEmail,
    toName: companyName + ' Admin',
    subject,
    message: htmlMessage,
  });
};

interface VoucherEmailParams {
  userEmail: string;
  userName: string;
  voucherCode: string;
  discountText: string;
  reasonText: string;
  expiryDate?: string;
  companyName?: string;
  ownerCompanyName?: string;
}

export const sendVoucherIssuedEmail = async (params: VoucherEmailParams): Promise<{ success: boolean; message: string }> => {
  const venueName = params.companyName || params.ownerCompanyName;
  const title = `🎟️ You Received a Credit Voucher!`;
  const subtitle = venueName ? `Valid Exclusively at ${venueName}` : `Book Picklecourt Court Reservation Credit`;

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 14px; color: #cbd5e1; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.userName || 'Valued Player'}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #cbd5e1; line-height: 1.6;">
      ${params.reasonText} You have been issued an exclusive credit voucher for your next match.
    </p>
    <div style="background: #1e293b; border: 2px dashed #a6e224; border-radius: 16px; padding: 20px; text-align: center; margin-bottom: 24px;">
      <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #94a3b8; letter-spacing: 1px;">Your Voucher Code</span>
      <div style="font-size: 24px; font-weight: 900; color: #a6e224; font-family: monospace; letter-spacing: 2px; margin: 8px 0;">${params.voucherCode}</div>
      <div style="font-size: 13px; font-weight: 700; color: #ffffff;">Discount: ${params.discountText}</div>
      ${venueName ? `<div style="font-size: 11px; font-weight: 700; color: #38bdf8; margin-top: 6px;">🏢 Valid exclusively at: <strong>${venueName}</strong></div>` : ''}
      ${params.expiryDate ? `<div style="font-size: 11px; font-weight: 700; color: #facc15; margin-top: 6px; background: rgba(250, 204, 21, 0.1); padding: 4px 10px; border-radius: 8px; display: inline-block;">📅 Valid until: ${params.expiryDate}</div>` : ''}
    </div>
    <p style="margin: 0 0 16px 0; font-size: 13px; color: #94a3b8; line-height: 1.5;">
      💡 Simply enter this code at checkout when booking courts at <strong style="color: #ffffff;">${venueName || 'this venue'}</strong> to redeem your credit discount.
    </p>
  `;

  const htmlMessage = buildHtmlWrapper(title, subtitle, bodyContent, venueName);

  return sendCustomUserEmail({
    toEmail: params.userEmail,
    toName: params.userName,
    subject: `🎟️ Credit Voucher Issued: ${params.voucherCode} (${params.discountText}) - ${venueName || 'Book Picklecourt'}`,
    message: htmlMessage,
  });
};

export interface RefundEmailParams {
  bookingId: string;
  bookingReference?: string;
  courtName: string;
  date: string;
  slots: string[];
  totalCost: number;
  refundAmount: number;
  refundReason?: string;
  userEmail: string;
  userName: string;
  ownerCompanyName?: string;
  ownerCompanyAddress?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  tournamentId?: string;
  tournamentGuidelinesUrl?: string;
}

export const sendRefundConfirmationEmail = async (
  params: RefundEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const refCode = params.bookingReference || params.bookingId || 'N/A';
  const trackUrl = refCode
    ? `${baseUrl}?view=lookup&ref=${encodeURIComponent(refCode)}`
    : `${baseUrl}?view=lookup`;

  const subject = `💸 Refund Processed: Reservation #${refCode} (₱${params.refundAmount.toLocaleString()})`;

  const ownerCard = buildFacilityOwnerCard(
    params.ownerCompanyName,
    params.ownerCompanyAddress,
    params.ownerEmail,
    params.ownerPhone,
    params.courtName
  );

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.userName}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      A refund has been issued by <strong style="color: #ffffff;">${params.ownerCompanyName || 'the venue owner'}</strong> for your pickleball court reservation.
    </p>

    <!-- Details Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 20px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #c084fc; letter-spacing: 1px; margin-bottom: 12px;">
            REFUND DETAILS
          </div>
          
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reference Code</span>
            <span style="font-size: 15px; color: #ffffff; font-weight: 800; font-family: monospace;">${refCode}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Venue / Court</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${params.ownerCompanyName && params.ownerCompanyName !== params.courtName ? `${params.ownerCompanyName} / ${params.courtName}` : params.courtName}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Date & Slot(s)</span>
            <span style="font-size: 13px; color: #cbd5e1;">${params.date} &bull; ${params.slots.join(', ')}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Original Amount Paid</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">₱${params.totalCost.toLocaleString()}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Amount Refunded</span>
            <span style="font-size: 18px; color: #c084fc; font-weight: 900;">₱${params.refundAmount.toLocaleString()}</span>
          </div>

          ${params.refundReason ? `
            <div>
              <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reason / Remarks</span>
              <span style="font-size: 13px; color: #e2e8f0; font-style: italic;">${params.refundReason}</span>
            </div>
          ` : ''}
        </td>
      </tr>
    </table>

    ${ownerCard}

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="${trackUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center;">
            View Reservation Status &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Refund Processed',
    `Refund notification for ${params.courtName}`,
    bodyContent,
    params.ownerCompanyName || params.courtName
  );

  return sendCustomUserEmail({
    toEmail: params.userEmail,
    toName: params.userName,
    subject,
    message: htmlMessage,
  });
};

export interface NonRefundableCancellationParams {
  bookingId: string;
  bookingReference?: string;
  courtName: string;
  date: string;
  slots: string[];
  totalCost: number;
  cancellationReason: string;
  userEmail: string;
  userName: string;
  ownerCompanyName?: string;
  ownerCompanyAddress?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  tournamentId?: string;
  tournamentGuidelinesUrl?: string;
}

export const sendNonRefundableCancellationEmail = async (
  params: NonRefundableCancellationParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const refCode = params.bookingReference || params.bookingId || 'N/A';
  const trackUrl = `${baseUrl}?view=lookup&ref=${encodeURIComponent(refCode)}`;

  const subject = `Booking Cancelled: Reservation #${refCode}`;
  const ownerCard = buildFacilityOwnerCard(
    params.ownerCompanyName,
    params.ownerCompanyAddress,
    params.ownerEmail,
    params.ownerPhone,
    params.courtName
  );

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.userName}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      Your court reservation at <strong style="color: #ffffff;">${params.ownerCompanyName || params.courtName}</strong> has been cancelled per facility policies.
    </p>

    <!-- Details Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 20px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #ef4444; letter-spacing: 1px; margin-bottom: 12px;">
            CANCELLATION SUMMARY
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reference Code</span>
            <span style="font-size: 15px; color: #ffffff; font-weight: 800; font-family: monospace;">${refCode}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Venue / Court</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${params.ownerCompanyName && params.ownerCompanyName !== params.courtName ? `${params.ownerCompanyName} / ${params.courtName}` : params.courtName}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Date & Slot(s)</span>
            <span style="font-size: 13px; color: #cbd5e1;">${params.date} &bull; ${params.slots.join(', ')}</span>
          </div>

          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Cancellation Reason & Terms</span>
            <span style="font-size: 13px; color: #f87171; font-weight: 700;">${params.cancellationReason}</span>
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 20px;">
      <tr>
        <td align="center">
          <a href="${trackUrl}" target="_blank" style="display: inline-block; padding: 12px 28px; background-color: #334155; color: #f8fafc; text-decoration: none; font-size: 13px; font-weight: 700; border-radius: 10px; text-align: center;">
            View Cancellation Record &rarr;
          </a>
        </td>
      </tr>
    </table>

    ${ownerCard}
  `;

  const htmlMessage = buildHtmlWrapper(
    'Reservation Cancelled',
    `Cancellation notice for ${params.courtName}`,
    bodyContent,
    params.ownerCompanyName || params.courtName
  );

  return sendCustomUserEmail({
    toEmail: params.userEmail,
    toName: params.userName,
    subject,
    message: htmlMessage,
  });
};

export interface PaymentReceiptEmailParams {
  bookingId: string;
  bookingReference?: string;
  gcashReferenceNumber?: string;
  courtName: string;
  courtType?: string;
  date: string;
  slots: string[];
  rentals?: { name: string; price: number; quantity: number }[];
  totalCost: number;
  paymentMethod?: string;
  userEmail: string;
  userName: string;
  ownerCompanyName?: string;
  ownerCompanyAddress?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  tournamentId?: string;
  tournamentGuidelinesUrl?: string;
}

export const sendPaymentApprovalReceiptEmail = async (
  params: PaymentReceiptEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const refCode = params.bookingReference || params.bookingId || 'N/A';
  const trackUrl = `${baseUrl}?view=lookup&ref=${encodeURIComponent(refCode)}`;
  const approvedDateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const subject = `Payment Approved & Official Receipt - Reservation #${refCode}`;
  const ownerCard = buildFacilityOwnerCard(
    params.ownerCompanyName,
    params.ownerCompanyAddress,
    params.ownerEmail,
    params.ownerPhone,
    params.courtName
  );

  const rentalsHtml = params.rentals && params.rentals.length > 0
    ? `
      <div style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed #334155;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Equipment Rentals / Add-ons</span>
        ${params.rentals.map(r => `<div style="font-size: 12px; color: #cbd5e1;">&bull; ${r.name} x${r.quantity} (₱${(r.price * r.quantity).toLocaleString()})</div>`).join('')}
      </div>
    ` : '';

  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.userName}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      Your payment for court reservation at <strong style="color: #a6e224;">${params.ownerCompanyName || params.courtName}</strong> has been <strong style="color: #a6e224;">VERIFIED & APPROVED</strong> by the venue host!
    </p>

    <!-- OFFICIAL PAYMENT RECEIPT CARD -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 20px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 12px;">
            🧾 OFFICIAL PAYMENT RECEIPT
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Booking Reference Code</span>
            <span style="font-size: 16px; color: #ffffff; font-weight: 800; font-family: monospace;">${refCode}</span>
          </div>

          ${params.gcashReferenceNumber ? `
            <div style="margin-bottom: 10px;">
              <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">GCash Reference Number</span>
              <span style="font-size: 14px; color: #38bdf8; font-weight: 800; font-family: monospace;">${params.gcashReferenceNumber}</span>
            </div>
          ` : ''}

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Payment Approval Date</span>
            <span style="font-size: 13px; color: #cbd5e1;">${approvedDateStr}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Payment Mode</span>
            <span style="font-size: 13px; color: #cbd5e1; text-transform: uppercase; font-weight: 700;">${params.paymentMethod || 'GCash Online Payment'}</span>
          </div>

          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Total Amount Paid</span>
            <span style="font-size: 18px; color: #a6e224; font-weight: 900;">₱${params.totalCost.toLocaleString()}</span>
          </div>
        </td>
      </tr>
    </table>

    <!-- RESERVED BOOKING DETAILS CARD -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 20px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #38bdf8; letter-spacing: 1px; margin-bottom: 12px;">
            📅 RESERVED BOOKING DETAILS
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reserved Venue / Court</span>
            <span style="font-size: 14px; color: #ffffff; font-weight: 700;">${params.ownerCompanyName && params.ownerCompanyName !== params.courtName ? `${params.ownerCompanyName} / ${params.courtName}` : params.courtName} ${params.courtType ? `(${params.courtType})` : ''}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reservation Date</span>
            <span style="font-size: 13px; color: #cbd5e1; font-weight: 700;">${params.date}</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reserved Time Slot(s)</span>
            <span style="font-size: 13px; color: #a6e224; font-weight: 700;">${params.slots.join(', ')}</span>
          </div>

          ${rentalsHtml}
        </td>
      </tr>
    </table>

    ${ownerCard}

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="${trackUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center;">
            View Digital QR Match Pass &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Payment Approved & Official Receipt',
    `Official Receipt for ${params.ownerCompanyName && params.ownerCompanyName !== params.courtName ? `${params.ownerCompanyName} / ${params.courtName}` : params.courtName}`,
    bodyContent,
    params.ownerCompanyName || params.courtName
  );

  return sendCustomUserEmail({
    toEmail: params.userEmail,
    toName: params.userName,
    subject,
    message: htmlMessage,
  });
};

export interface PendingPaymentItemSummary {
  customerName: string;
  courtName: string;
  date: string;
  slots: string[];
  totalCost: number;
  paymentMethod?: string;
  gcashReferenceNumber?: string;
  bookingReference?: string;
}

export interface PendingPaymentsReminderEmailParams {
  toEmail: string;
  toName: string;
  pendingCount: number;
  companyName?: string;
  pendingList?: PendingPaymentItemSummary[];
  customMessage?: string;
}

export const sendPendingPaymentsReminderEmail = async (
  params: PendingPaymentsReminderEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const dashboardUrl = `${baseUrl}?view=admin`;
  const subject = `⚠️ Reminder: ${params.pendingCount} Customer Payment(s) Awaiting Approval - Book Picklecourt`;

  const pendingRowsHtml = (params.pendingList && params.pendingList.length > 0)
    ? params.pendingList.slice(0, 6).map((item, idx) => `
      <tr style="border-bottom: 1px solid #334155;">
        <td style="padding: 12px 10px; font-size: 13px; color: #ffffff; font-weight: 700;">
          ${idx + 1}. ${item.customerName}
          ${item.bookingReference ? `<div style="font-size: 11px; font-family: monospace; color: #a6e224; font-weight: 600;">#${item.bookingReference}</div>` : ''}
        </td>
        <td style="padding: 12px 10px; font-size: 12px; color: #cbd5e1;">
          <strong style="color: #ffffff;">${item.courtName}</strong>
          <div style="font-size: 11px; color: #94a3b8;">${item.date} (${item.slots.join(', ')})</div>
        </td>
        <td style="padding: 12px 10px; font-size: 12px; color: #cbd5e1;">
          ${item.paymentMethod ? `<span style="text-transform: uppercase; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 4px; background: rgba(56, 189, 248, 0.15); color: #38bdf8;">${item.paymentMethod}</span>` : '<span style="font-size: 11px; color: #94a3b8;">GCash</span>'}
          ${item.gcashReferenceNumber ? `<div style="font-size: 11px; font-family: monospace; color: #cbd5e1; margin-top: 2px;">Ref: ${item.gcashReferenceNumber}</div>` : ''}
        </td>
        <td style="padding: 12px 10px; font-size: 14px; font-weight: 800; color: #a6e224; text-align: right;">
          ₱${item.totalCost.toLocaleString()}
        </td>
      </tr>
    `).join('')
    : `
      <tr>
        <td colspan="4" style="padding: 16px; text-align: center; color: #94a3b8; font-size: 13px;">
          ${params.pendingCount} transaction(s) currently awaiting verification.
        </td>
      </tr>
    `;

  const moreCount = (params.pendingList && params.pendingList.length > 6)
    ? params.pendingList.length - 6
    : 0;

  const bodyContent = `
    <div style="margin-bottom: 20px;">
      <div style="display: inline-block; padding: 6px 14px; background-color: rgba(234, 179, 8, 0.15); border: 1px solid rgba(234, 179, 8, 0.35); border-radius: 50px; margin-bottom: 12px;">
        <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #facc15; letter-spacing: 0.5px;">
          ⏳ ${params.pendingCount} PAYMENT(S) AWAITING REVIEW
        </span>
      </div>
      <p style="margin: 0 0 12px 0; font-size: 15px; color: #ffffff; line-height: 1.6;">
        Hello <strong style="color: #a6e224;">${params.toName || 'Administrator'}</strong>,
      </p>
      <p style="margin: 0 0 16px 0; font-size: 13px; color: #cbd5e1; line-height: 1.6;">
        This is an automated reminder that you have <strong style="color: #facc15;">${params.pendingCount} customer payment transaction(s)</strong> awaiting your verification and approval ${params.companyName ? `for <strong style="color: #ffffff;">${params.companyName}</strong>` : ''}.
      </p>
      ${params.customMessage ? `<p style="margin: 0 0 16px 0; font-size: 13px; color: #38bdf8; background: rgba(56, 189, 248, 0.1); padding: 10px 14px; border-radius: 8px; border-left: 3px solid #38bdf8;">${params.customMessage}</p>` : ''}
    </div>

    <!-- PENDING ITEMS SUMMARY TABLE -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 20px; overflow: hidden;">
      <thead>
        <tr style="background-color: #0f172a; border-bottom: 1px solid #334155;">
          <th style="padding: 10px; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #94a3b8; text-align: left;">Customer</th>
          <th style="padding: 10px; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #94a3b8; text-align: left;">Court / Slot</th>
          <th style="padding: 10px; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #94a3b8; text-align: left;">Method / Ref</th>
          <th style="padding: 10px; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #94a3b8; text-align: right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${pendingRowsHtml}
      </tbody>
    </table>

    ${moreCount > 0 ? `
      <p style="text-align: center; font-size: 12px; color: #94a3b8; margin: -10px 0 16px 0;">
        + ${moreCount} more pending item(s) in your dashboard
      </p>
    ` : ''}

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 10px;">
      <tr>
        <td align="center">
          <a href="${dashboardUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 800; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.3); text-align: center;">
            Open Dashboard & Approve Payments &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Payment Approval Reminder',
    `${params.pendingCount} Payment(s) Waiting for Verification`,
    bodyContent,
    params.companyName
  );

  return sendCustomUserEmail({
    toEmail: params.toEmail,
    toName: params.toName,
    subject,
    message: htmlMessage,
  });
};

export interface ClientAdminInvitationEmailParams {
  toEmail: string;
  toName?: string;
  inviteUrl: string;
  expiresAt: string;
  invitedBy?: string;
  customMessage?: string;
  companyName?: string;
  role?: 'super_admin' | 'client_admin' | 'manager' | 'editor' | 'player';
  subscriptionPlan?: 'trial' | 'monthly' | 'yearly' | 'lifetime' | 'custom';
  trialExpiresAt?: string;
  subscriptionExpiresAt?: string;
  isTrialClient?: boolean;
}

export interface UserInvitationEmailParams {
  toEmail: string;
  toName?: string;
  role: 'super_admin' | 'client_admin' | 'manager' | 'editor' | 'player';
  inviteUrl: string;
  expiresAt: string;
  invitedBy?: string;
  customMessage?: string;
  companyName?: string;
  subscriptionPlan?: 'trial' | 'monthly' | 'yearly' | 'lifetime' | 'custom';
  trialExpiresAt?: string;
  subscriptionExpiresAt?: string;
  isTrialClient?: boolean;
}

export const sendUserInvitationEmail = async (params: UserInvitationEmailParams): Promise<{ success: boolean; error?: string }> => {
  const roleLabels: Record<string, { title: string; badge: string; color: string }> = {
    super_admin: { title: 'Super Administrator (Global Platform Access)', badge: '🛡️ SUPER ADMIN', color: '#f59e0b' },
    client_admin: { title: 'Client Admin (Venue & Facility Host)', badge: '🎾 FACILITY HOST', color: '#a6e224' },
    manager: { title: 'Facility Manager (Venue Operations & Management)', badge: '📋 FACILITY MANAGER', color: '#ccff00' },
    editor: { title: 'Court Staff / Scorekeeper (Front-Desk & Check-in Staff)', badge: '✏️ STAFF EDITOR', color: '#38bdf8' },
    player: { title: 'Standard Player / Court Member', badge: '⚡ PLAYER ACCOUNT', color: '#38bdf8' },
  };

  const roleInfo = roleLabels[params.role] || roleLabels.client_admin;
  const planLabel = params.subscriptionPlan === 'trial' || params.isTrialClient
    ? '⚡ TRIAL CLIENT ACCESS'
    : params.subscriptionPlan === 'monthly'
    ? '📅 MONTHLY SUBSCRIPTION'
    : params.subscriptionPlan === 'yearly'
    ? '🗓️ YEARLY SUBSCRIPTION'
    : params.subscriptionPlan === 'lifetime'
    ? '♾️ LIFETIME SUBSCRIPTION'
    : undefined;

  const subject = `Official Invitation: Register as ${roleInfo.badge} on Book Picklecourt`;
  const inviteeDisplayName = params.toName || params.toEmail.split('@')[0];
  const formattedExpiry = new Date(params.expiresAt).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const planExpiryDate = params.trialExpiresAt || params.subscriptionExpiresAt;
  const formattedPlanExpiry = planExpiryDate ? new Date(planExpiryDate).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }) : null;

  const bodyContent = `
    <div style="margin-bottom: 24px;">
      <p style="margin: 0 0 12px 0; font-size: 15px; color: #e2e8f0; line-height: 1.5;">
        Hello <strong style="color: #ffffff;">${inviteeDisplayName}</strong>,
      </p>
      <p style="margin: 0 0 14px 0; font-size: 13px; color: #94a3b8; line-height: 1.6;">
        You have been invited by Book Picklecourt System Administration${params.invitedBy ? ` (<strong>${params.invitedBy}</strong>)` : ''} to join the platform as a <strong style="color: ${roleInfo.color};">${roleInfo.title}</strong>${params.companyName ? ` for <strong>${params.companyName}</strong>` : ''}.
      </p>

      ${planLabel ? `
        <div style="background-color: rgba(166, 226, 36, 0.08); border-left: 3px solid #a6e224; padding: 12px 16px; border-radius: 8px; margin: 16px 0;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 0.5px; margin-bottom: 4px;">ASSIGNED LICENSING TIER</div>
          <p style="margin: 0; font-size: 13px; color: #f8fafc; font-weight: 700;">
            ${planLabel} ${formattedPlanExpiry ? `<span style="font-size: 11px; font-weight: normal; color: #cbd5e1;">(Valid until ${formattedPlanExpiry})</span>` : ''}
          </p>
        </div>
      ` : ''}

      ${params.customMessage ? `
        <div style="background-color: rgba(56, 189, 248, 0.08); border-left: 3px solid ${roleInfo.color}; padding: 12px 16px; border-radius: 8px; margin: 16px 0;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${roleInfo.color}; letter-spacing: 0.5px; margin-bottom: 4px;">NOTE FROM SUPER ADMIN</div>
          <p style="margin: 0; font-size: 12px; color: #bae6fd; font-style: italic; line-height: 1.5;">"${params.customMessage}"</p>
        </div>
      ` : ''}
    </div>

    <!-- SECURITY NOTICE CARD -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 24px;">
      <tr>
        <td style="padding: 16px;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: ${roleInfo.color}; letter-spacing: 0.5px; margin-bottom: 8px;">
            🔒 AUTHORIZED INVITATION LINK (${roleInfo.badge})
          </div>
          <div style="font-size: 12px; color: #cbd5e1; margin-bottom: 6px;">
            Designated Recipient: <strong style="color: #ffffff;">${params.toEmail}</strong>
          </div>
          <div style="font-size: 11px; color: #94a3b8;">
            ⏱️ <strong>Invitation Link Expires:</strong> ${formattedExpiry} (Single-use token)
          </div>
        </td>
      </tr>
    </table>

    <!-- ACTION BUTTON -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 24px;">
      <tr>
        <td align="center">
          <a href="${params.inviteUrl}" target="_blank" style="display: inline-block; padding: 14px 36px; background: linear-gradient(135deg, ${roleInfo.color} 0%, #38bdf8 100%); color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; box-shadow: 0 8px 20px -4px rgba(166, 226, 36, 0.4); text-align: center; letter-spacing: 0.3px;">
            Accept Invitation & Complete Registration &rarr;
          </a>
        </td>
      </tr>
    </table>

    <p style="font-size: 11px; color: #64748b; text-align: center; margin: 0; line-height: 1.5;">
      If you did not expect this invitation or believe it was sent in error, you can safely ignore this email.
    </p>
  `;

  const htmlMessage = buildHtmlWrapper(
    `${roleInfo.badge} Invitation`,
    'Official Platform Registration Access',
    bodyContent
  );

  return sendCustomUserEmail({
    toEmail: params.toEmail,
    toName: params.toName || 'Invited User',
    subject,
    message: htmlMessage,
  });
};

export const sendClientAdminInvitationEmail = async (params: ClientAdminInvitationEmailParams): Promise<{ success: boolean; error?: string }> => {
  return sendUserInvitationEmail({
    ...params,
    role: params.role || 'client_admin',
  });
};

export interface RegistrationConfirmationEmailParams {
  toEmail: string;
  toName: string;
  role?: string;
  loginUrl: string;
}

export const sendRegistrationConfirmationEmail = async (params: RegistrationConfirmationEmailParams): Promise<{ success: boolean; error?: string }> => {
  const subject = `Welcome to Book Picklecourt - Account Registration Confirmed`;
  const isClientAdmin = params.role === 'client_admin';

  const bodyContent = `
    <div style="margin-bottom: 24px;">
      <p style="margin: 0 0 12px 0; font-size: 15px; color: #e2e8f0; line-height: 1.5;">
        Welcome to Book Picklecourt, <strong style="color: #ffffff;">${params.toName}</strong>!
      </p>
      <p style="margin: 0 0 14px 0; font-size: 13px; color: #94a3b8; line-height: 1.6;">
        Your account registration has been successfully confirmed. You now have access as a <strong style="color: #a6e224;">${isClientAdmin ? 'Client Administrator' : 'Member'}</strong> on the platform.
      </p>
      ${isClientAdmin ? `
        <div style="background-color: rgba(166, 226, 36, 0.08); border-left: 3px solid #a6e224; padding: 12px 16px; border-radius: 8px; margin: 16px 0;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 0.5px; margin-bottom: 4px;">NEXT STEP: FACILITY SETUP</div>
          <p style="margin: 0; font-size: 12px; color: #d9f99d; line-height: 1.5;">
            Please log in to complete your <strong>Company & Facility Profile</strong> and configure your <strong>GCash payment QR code</strong> to start receiving court bookings.
          </p>
        </div>
      ` : ''}
    </div>

    <!-- ACTION BUTTON -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 24px;">
      <tr>
        <td align="center">
          <a href="${params.loginUrl}" target="_blank" style="display: inline-block; padding: 14px 36px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; box-shadow: 0 8px 20px -4px rgba(166, 226, 36, 0.35); text-align: center;">
            Log In to Your Account &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Registration Confirmed',
    'Welcome to the Book Picklecourt Platform',
    bodyContent
  );

  return sendCustomUserEmail({
    toEmail: params.toEmail,
    toName: params.toName,
    subject,
    message: htmlMessage,
  });
};

export interface OpenPlayInvitationParams {
  guestEmail: string;
  guestName: string;
  primaryPlayerName: string;
  eventTitle: string;
  eventCategory: string;
  eventDate: string;
  timeSlot: string;
  location?: string;
  companyName?: string;
  registrationReference: string;
}

export const sendOpenPlayInvitationEmail = async (
  params: OpenPlayInvitationParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const subject = `You're Invited to Open Play: ${params.eventTitle} (${params.eventDate})`;
  
  const bodyContent = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.guestName || 'Pickleball Player'}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      <strong style="color: #a6e224;">${params.primaryPlayerName}</strong> has registered you as a guest for an upcoming Pickleball Open Play session! Here are your event details:
    </p>

    <!-- Summary Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; margin-bottom: 20px;">
      <tr>
        <td style="padding: 18px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 12px;">
            OPEN PLAY INVITATION
          </div>
          
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Event Title & Skill Level</span>
            <span style="font-size: 15px; color: #ffffff; font-weight: 800;">${params.eventTitle} (${params.eventCategory})</span>
          </div>

          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Event Date & Time</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${params.eventDate} • ${params.timeSlot}</span>
          </div>

          ${params.location ? `
          <div style="margin-bottom: 10px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Venue Location</span>
            <span style="font-size: 13px; color: #cbd5e1;">${params.location}</span>
          </div>
          ` : ''}

          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Host Venue / Organizer</span>
            <span style="font-size: 13px; color: #a6e224; font-weight: 700;">${params.companyName || 'Book Picklecourt Host'}</span>
          </div>
        </td>
      </tr>
    </table>

    <!-- ACTION BUTTON -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 24px;">
      <tr>
        <td align="center">
          <a href="${baseUrl}" target="_blank" style="display: inline-block; padding: 14px 36px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; box-shadow: 0 8px 20px -4px rgba(166, 226, 36, 0.35); text-align: center;">
            View Open Play Details &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Open Play Guest Invitation',
    `You're invited by ${params.primaryPlayerName}`,
    bodyContent
  );

  return sendCustomUserEmail({
    toEmail: params.guestEmail,
    toName: params.guestName || 'Open Play Guest',
    subject,
    message: htmlMessage,
  });
};

export interface OpenPlayEventCancellationEmailParams {
  toEmail: string;
  toName: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  location?: string;
  cancellationReason?: string;
  refundNotice?: string;
  companyName?: string;
  hostPhone?: string;
}

export const sendOpenPlayEventCancellationEmail = async (
  params: OpenPlayEventCancellationEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const subject = `⚠️ EVENT CANCELLED: ${params.eventTitle} (${params.eventDate})`;

  const bodyContent = `
    <!-- CANCELLATION BANNER -->
    <div style="background-color: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.4); border-radius: 16px; padding: 20px; text-align: center; margin-bottom: 24px;">
      <div style="font-size: 28px; margin-bottom: 8px;">⚠️</div>
      <div style="font-size: 16px; font-weight: 900; color: #f87171; text-transform: uppercase; letter-spacing: 0.5px;">
        Open Play Session Cancelled
      </div>
      <p style="margin: 6px 0 0 0; font-size: 13px; color: #fca5a5;">
        We regret to inform you that the following session has been cancelled by the venue administration.
      </p>
    </div>

    <!-- EVENT DETAILS SUMMARY CARD -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #1e293b; border-radius: 16px; border: 1px solid #334155; margin-bottom: 24px;">
      <tr>
        <td style="padding: 20px;">
          <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 8px;">
            CANCELLED SESSION SUMMARY
          </div>
          
          <div style="margin-bottom: 12px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Event Title</span>
            <span style="font-size: 17px; color: #ffffff; font-weight: 900;">${params.eventTitle}</span>
          </div>

          <div style="margin-bottom: 12px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Original Date & Schedule</span>
            <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${params.eventDate} • ${params.eventTime}</span>
          </div>

          ${params.location ? `
          <div style="margin-bottom: 12px;">
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Venue Location</span>
            <span style="font-size: 13px; color: #cbd5e1;">${params.location}</span>
          </div>
          ` : ''}

          ${params.companyName ? `
          <div>
            <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Organizer</span>
            <span style="font-size: 13px; color: #a6e224; font-weight: 700;">${params.companyName}</span>
          </div>
          ` : ''}
        </td>
      </tr>
    </table>

    <!-- CANCELLATION REASON -->
    ${params.cancellationReason ? `
    <div style="background-color: #0f172a; border-radius: 14px; border: 1px solid #1e293b; padding: 18px; margin-bottom: 24px;">
      <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #f59e0b; letter-spacing: 0.5px; margin-bottom: 6px;">
        💬 Reason for Cancellation
      </div>
      <p style="margin: 0; font-size: 14px; color: #e2e8f0; line-height: 1.5;">
        "${params.cancellationReason}"
      </p>
    </div>
    ` : ''}

    <!-- REFUND & GCASH NOTICE -->
    <div style="background-color: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 14px; padding: 18px; margin-bottom: 24px;">
      <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: #10b981; letter-spacing: 0.5px; margin-bottom: 6px;">
        💳 Payment & Refund Status
      </div>
      <p style="margin: 0; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
        ${params.refundNotice || 'If you completed registration payment via GCash, our admin team is processing your full refund directly to your GCash account. For inquiries, please contact our support host.'}
      </p>
      ${params.hostPhone ? `
      <p style="margin: 8px 0 0 0; font-size: 12px; font-weight: 700; color: #34d399;">
        📞 Organizer Support Line: ${params.hostPhone}
      </p>
      ` : ''}
    </div>

    <!-- ACTION BUTTON -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 24px;">
      <tr>
        <td align="center">
          <a href="${baseUrl}?view=openplay" target="_blank" style="display: inline-block; padding: 14px 36px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; box-shadow: 0 8px 20px -4px rgba(166, 226, 36, 0.35); text-align: center;">
            Browse Other Open Play Sessions &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Event Cancellation Notification',
    `Session Update: ${params.eventTitle}`,
    bodyContent,
    params.companyName
  );

  return sendCustomUserEmail({
    toEmail: params.toEmail,
    toName: params.toName || 'Valued Player',
    subject,
    message: htmlMessage,
  });
};

export interface OpenPlayGameReminderEmailParams {
  toEmail: string;
  toName: string;
  eventTitle: string;
  eventDate: string;
  eventTime: string;
  location: string;
  eventDateIso?: string;
  startTime24h?: string;
  leadTimeMinutes?: number;
  assignedCourts?: string;
  companyName?: string;
  hostPhone?: string;
  customMessage?: string;
}

export const sendOpenPlayGameReminderEmail = async (
  params: OpenPlayGameReminderEmailParams
): Promise<{ success: boolean; error?: string }> => {
  const baseUrl = getBaseUrl();

  let timeText: string;
  let isGameStartingNow = false;

  if (params.eventDateIso && params.startTime24h) {
    try {
      const [year, month, day] = params.eventDateIso.split('-').map((n) => parseInt(n, 10));
      const [hours, minutes] = params.startTime24h.split(':').map((n) => parseInt(n, 10));
      const gameStartTimestamp = new Date(year, month - 1, day, hours, minutes, 0, 0).getTime();
      const now = Date.now();
      const diffMs = gameStartTimestamp - now;
      const diffMins = Math.round(diffMs / (60 * 1000));

      if (diffMins <= 0) {
        isGameStartingNow = true;
        timeText = 'Now';
      } else if (diffMins < 60) {
        timeText = `${diffMins} Minute${diffMins > 1 ? 's' : ''}`;
      } else {
        const hrs = Math.floor(diffMins / 60);
        const remMins = diffMins % 60;
        if (remMins === 0) {
          timeText = `${hrs} Hour${hrs > 1 ? 's' : ''}`;
        } else {
          timeText = `${hrs} Hour${hrs > 1 ? 's' : ''} and ${remMins} Minute${remMins > 1 ? 's' : ''}`;
        }
      }
    } catch (err) {
      console.warn('Failed to parse game reminder time:', err);
      const fallbackMins = params.leadTimeMinutes || 15;
      timeText = `${fallbackMins} Minutes`;
    }
  } else {
    const fallbackMins = params.leadTimeMinutes || 15;
    timeText = fallbackMins >= 60 && fallbackMins % 60 === 0
      ? `${fallbackMins / 60} Hour${fallbackMins / 60 > 1 ? 's' : ''}`
      : `${fallbackMins} Minutes`;
  }

  const subject = isGameStartingNow
    ? `⏰ Game Starting Now! - ${params.eventTitle}`
    : `⏰ Game Reminder: Starting in ${timeText}! - ${params.eventTitle}`;

  const bannerTitle = isGameStartingNow
    ? `Your Game Session is Starting Now!`
    : `Your Game Begins in ${timeText}!`;

  const bodyContent = `
    <!-- REMINDER BANNER -->
    <div style="background-color: rgba(166, 226, 36, 0.12); border: 1px solid rgba(166, 226, 36, 0.35); border-radius: 16px; padding: 20px; margin-bottom: 24px; text-align: center;">
      <div style="font-size: 28px; margin-bottom: 6px;">⏰ 🏓</div>
      <div style="font-size: 18px; font-weight: 900; color: #a6e224; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">
        ${bannerTitle}
      </div>
      <p style="margin: 0; font-size: 13px; color: #cbd5e1; font-weight: 600;">
        Hello <strong style="color: #ffffff;">${params.toName || 'Player'}</strong>, get ready! Your Open Play pickleball session is starting soon.
      </p>
    </div>

    <!-- EVENT DETAILS CARD -->
    <div style="background-color: #0f172a; border-radius: 16px; padding: 20px; border: 1px solid #1e293b; margin-bottom: 24px;">
      <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #94a3b8; letter-spacing: 1px; margin-bottom: 12px; border-bottom: 1px solid #1e293b; padding-bottom: 8px;">
        📋 SESSION RECAP & LOCATION
      </div>
      
      <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
        <tr>
          <td style="padding-bottom: 10px; font-size: 14px; color: #94a3b8; font-weight: 700; width: 110px;">Event Title:</td>
          <td style="padding-bottom: 10px; font-size: 14px; color: #ffffff; font-weight: 800;">${params.eventTitle}</td>
        </tr>
        <tr>
          <td style="padding-bottom: 10px; font-size: 14px; color: #94a3b8; font-weight: 700;">Date & Time:</td>
          <td style="padding-bottom: 10px; font-size: 14px; color: #a6e224; font-weight: 800;">${params.eventDate} (${params.eventTime})</td>
        </tr>
        <tr>
          <td style="padding-bottom: 10px; font-size: 14px; color: #94a3b8; font-weight: 700;">Venue Location:</td>
          <td style="padding-bottom: 10px; font-size: 14px; color: #e2e8f0; font-weight: 700;">${params.location}</td>
        </tr>
        ${params.assignedCourts ? `
        <tr>
          <td style="padding-bottom: 10px; font-size: 14px; color: #94a3b8; font-weight: 700;">Courts:</td>
          <td style="padding-bottom: 10px; font-size: 14px; color: #38bdf8; font-weight: 800;">${params.assignedCourts}</td>
        </tr>
        ` : ''}
      </table>
    </div>

    <!-- PRE-GAME CHECKLIST -->
    <div style="background-color: rgba(30, 41, 59, 0.6); border: 1px solid #334155; border-radius: 16px; padding: 18px; margin-bottom: 24px;">
      <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: #38bdf8; letter-spacing: 0.5px; margin-bottom: 10px;">
        💡 Quick Player Checklist
      </div>
      <ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #cbd5e1; line-height: 1.6;">
        <li>Please check in with the desk host upon arrival at the court.</li>
        <li>Bring your paddle, court shoes, and hydration bottle.</li>
        <li>Warm up thoroughly and enjoy competitive, fun games!</li>
      </ul>
    </div>

    <!-- ACTION BUTTON -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 20px;">
      <tr>
        <td align="center">
          <a href="${baseUrl}?view=openplay" target="_blank" style="display: inline-block; padding: 14px 36px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; box-shadow: 0 8px 20px -4px rgba(166, 226, 36, 0.35); text-align: center;">
            View Session Details & Roster &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const headerTitle = isGameStartingNow
    ? 'Game Starting Now!'
    : `Game Starting in ${timeText}!`;

  const htmlMessage = buildHtmlWrapper(
    headerTitle,
    `Reminder: ${params.eventTitle}`,
    bodyContent,
    params.companyName
  );

  return sendCustomUserEmail({
    toEmail: params.toEmail,
    toName: params.toName || 'Valued Player',
    subject,
    message: htmlMessage,
  });
};

export interface AdminCheckoutNotificationParams {
  adminEmail: string;
  adminName?: string;
  recipientRole?: 'Client Admin' | 'Manager' | string;
  bookingType: 'court' | 'open_play' | 'tournament' | 'bootcamp';
  itemTitle: string;
  bookingReference: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  date: string;
  slots: string[];
  totalCost: number;
  paymentMethod?: string;
  paymentStatus?: string;
  gcashReferenceNumber?: string;
  ownerCompanyName?: string;
  eventHeading?: string;
  actionBadgeText?: string;
  extraDetails?: Record<string, string>;
}

export const sendNewCheckoutAdminNotificationEmail = async (
  params: AdminCheckoutNotificationParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const roleLabel = params.recipientRole || 'Client Admin';

  let typeLabel = 'Court Reservation';
  let typeIcon = '🎾';
  let badgeBg = 'rgba(166, 226, 36, 0.15)';
  let badgeBorder = 'rgba(166, 226, 36, 0.3)';
  let badgeColor = '#a6e224';

  if (params.bookingType === 'open_play') {
    typeLabel = 'Open Play Event';
    typeIcon = '🔥';
    badgeBg = 'rgba(56, 189, 248, 0.15)';
    badgeBorder = 'rgba(56, 189, 248, 0.3)';
    badgeColor = '#38bdf8';
  } else if (params.bookingType === 'tournament') {
    typeLabel = 'Tournament Registration';
    typeIcon = '🏆';
    badgeBg = 'rgba(251, 191, 36, 0.15)';
    badgeBorder = 'rgba(251, 191, 36, 0.3)';
    badgeColor = '#fbbf24';
  } else if (params.bookingType === 'bootcamp') {
    typeLabel = 'Bootcamp Session';
    typeIcon = '🏋️';
    badgeBg = 'rgba(232, 121, 249, 0.15)';
    badgeBorder = 'rgba(232, 121, 249, 0.3)';
    badgeColor = '#e879f9';
  }

  const headerTitle = params.eventHeading || `New ${typeLabel} Received`;
  const badgeText = params.actionBadgeText || `${typeIcon} NEW ${typeLabel.toUpperCase()} CHECKOUT`;
  const subjectPrefix = params.eventHeading ? `🧾 ${params.eventHeading}` : `🚨 New Checkout (${typeLabel})`;
  const subject = `${subjectPrefix}: ${params.customerName} - ${params.itemTitle}`;
  const adminCheckoutsUrl = `${baseUrl}/?view=admin&tab=checkouts`;

  const bodyContent = `
    <div style="background-color: ${badgeBg}; border: 1px solid ${badgeBorder}; border-radius: 12px; padding: 12px 16px; margin-bottom: 20px; text-align: center;">
      <span style="font-size: 13px; font-weight: 800; color: ${badgeColor}; text-transform: uppercase; letter-spacing: 0.5px;">
        ${badgeText}
      </span>
    </div>

    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.adminName || roleLabel}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      ${params.eventHeading
        ? `A customer has submitted a payment receipt update for <strong style="color: #ffffff;">${params.itemTitle}</strong>. Please verify the payment in your Admin Dashboard:`
        : `A customer has completed checkout for <strong style="color: #ffffff;">${params.itemTitle}</strong>. Please review the details below in your Admin Dashboard:`
      }
    </p>

    <!-- CUSTOMER DETAILS CARD -->
    <div style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; padding: 16px; margin-bottom: 16px;">
      <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #38bdf8; letter-spacing: 1px; margin-bottom: 10px;">
        👤 CUSTOMER INFORMATION
      </div>
      <div style="font-size: 14px; font-weight: 700; color: #ffffff; margin-bottom: 4px;">
        ${params.customerName}
      </div>
      <div style="font-size: 13px; color: #cbd5e1; margin-bottom: 2px;">
        ✉️ <strong>Email:</strong> ${params.customerEmail}
      </div>
      ${params.customerPhone ? `<div style="font-size: 13px; color: #cbd5e1;">📞 <strong>Phone:</strong> ${params.customerPhone}</div>` : ''}
    </div>

    <!-- TRANSACTION DETAILS CARD -->
    <div style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; padding: 16px; margin-bottom: 20px;">
      <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 12px;">
        📋 TRANSACTION DETAILS
      </div>

      <div style="margin-bottom: 10px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Booking Reference</span>
        <span style="font-size: 15px; color: #ffffff; font-weight: 800; font-family: monospace;">${params.bookingReference}</span>
      </div>

      ${params.gcashReferenceNumber ? `
      <div style="margin-bottom: 10px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">GCash Reference Number</span>
        <span style="font-size: 14px; color: #38bdf8; font-weight: 800; font-family: monospace;">${params.gcashReferenceNumber}</span>
      </div>
      ` : ''}

      <div style="margin-bottom: 10px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Facility / Item</span>
        <span style="font-size: 14px; color: #cbd5e1; font-weight: 700;">${params.itemTitle}</span>
      </div>

      <div style="margin-bottom: 10px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Date & Slot(s)</span>
        <span style="font-size: 13px; color: #cbd5e1;">${params.date} &bull; ${params.slots.join(', ')}</span>
      </div>

      <div style="margin-bottom: 10px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Payment Method & Status</span>
        <span style="font-size: 13px; color: #cbd5e1;">
          <strong>${params.paymentMethod || 'GCash'}</strong> &bull; 
          <span style="color: #fbbf24; font-weight: 700;">${params.paymentStatus || 'Pending Verification'}</span>
        </span>
      </div>

      <div>
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Total Amount</span>
        <span style="font-size: 18px; color: #a6e224; font-weight: 900;">₱${params.totalCost.toLocaleString()}</span>
      </div>
    </div>

    <!-- ACTION BUTTON -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 20px;">
      <tr>
        <td align="center">
          <a href="${adminCheckoutsUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.35); text-align: center;">
            Open Checkouts Dashboard &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    headerTitle,
    `Ref: ${params.bookingReference}`,
    bodyContent,
    params.ownerCompanyName
  );

  return sendCustomUserEmail({
    toEmail: params.adminEmail,
    toName: params.adminName || roleLabel,
    subject,
    message: htmlMessage,
  });
};

export interface PlayerRefundRequestAdminEmailParams {
  adminEmail: string;
  adminName?: string;
  recipientRole?: string;
  bookingReference: string;
  courtName: string;
  date: string;
  slots: string[];
  totalCost: number;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  refundReason: string;
  gcashNumber: string;
  ownerCompanyName?: string;
}

export const sendPlayerRefundRequestAdminEmail = async (
  params: PlayerRefundRequestAdminEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const roleLabel = params.recipientRole || 'Client Admin';
  const adminBookingsUrl = `${baseUrl}/?view=admin&tab=bookings`;
  const subject = `⚠️ Customer Refund / Cancellation Request: #${params.bookingReference} (${params.customerName})`;

  const bodyContent = `
    <div style="background-color: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 12px; padding: 12px 16px; margin-bottom: 20px; text-align: center;">
      <span style="font-size: 13px; font-weight: 800; color: #fbbf24; text-transform: uppercase; letter-spacing: 0.5px;">
        💸 CUSTOMER REFUND / CANCELLATION REQUEST
      </span>
    </div>

    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.adminName || roleLabel}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      <strong style="color: #ffffff;">${params.customerName}</strong> has submitted a cancellation / refund request for reservation <strong style="color: #a6e224;">#${params.bookingReference}</strong> at <strong style="color: #ffffff;">${params.courtName}</strong>.
    </p>

    <div style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; padding: 16px; margin-bottom: 20px;">
      <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #fbbf24; letter-spacing: 1px; margin-bottom: 12px;">
        📋 REQUEST & RESERVATION SUMMARY
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Booking Reference</span>
        <span style="font-size: 15px; color: #ffffff; font-weight: 800; font-family: monospace;">#${params.bookingReference}</span>
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Court & Schedule</span>
        <span style="font-size: 13px; color: #cbd5e1; font-weight: 700;">${params.courtName} &bull; ${params.date} (${params.slots.join(', ')})</span>
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Customer Details</span>
        <span style="font-size: 13px; color: #cbd5e1;">${params.customerName} (${params.customerEmail}${params.customerPhone ? ` / ${params.customerPhone}` : ''})</span>
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Customer GCash Account for Refund</span>
        <span style="font-size: 14px; color: #38bdf8; font-weight: 800; font-family: monospace;">${params.gcashNumber}</span>
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reason Provided</span>
        <span style="font-size: 13px; color: #fde68a; font-style: italic;">"${params.refundReason}"</span>
      </div>
      <div>
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reservation Amount</span>
        <span style="font-size: 16px; color: #a6e224; font-weight: 900;">₱${params.totalCost.toLocaleString()}</span>
      </div>
    </div>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 20px;">
      <tr>
        <td align="center">
          <a href="${adminBookingsUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; text-align: center;">
            Review Request in Admin Dashboard &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    'Customer Refund Request',
    `Reservation #${params.bookingReference}`,
    bodyContent,
    params.ownerCompanyName
  );

  return sendCustomUserEmail({
    toEmail: params.adminEmail,
    toName: params.adminName || roleLabel,
    subject,
    message: htmlMessage,
  });
};

export interface BookingActionAdminAuditEmailParams {
  adminEmail: string;
  adminName?: string;
  recipientRole?: string;
  actionType: 'approved' | 'rejected' | 'cancelled' | 'refunded';
  performedBy?: string;
  bookingReference: string;
  courtName: string;
  date: string;
  slots: string[];
  totalCost: number;
  customerName: string;
  customerEmail?: string;
  remarks?: string;
  ownerCompanyName?: string;
}

export const sendBookingActionAdminAuditEmail = async (
  params: BookingActionAdminAuditEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const roleLabel = params.recipientRole || 'Client Admin';
  const adminUrl = `${baseUrl}/?view=admin&tab=bookings`;

  const actionMeta: Record<string, { label: string; color: string; bg: string; border: string; icon: string }> = {
    approved: { label: 'Payment Approved & Confirmed', color: '#a6e224', bg: 'rgba(166, 226, 36, 0.15)', border: 'rgba(166, 226, 36, 0.35)', icon: '✅' },
    rejected: { label: 'Checkout Rejected / Cancelled', color: '#f87171', bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.35)', icon: '❌' },
    cancelled: { label: 'Reservation Cancelled', color: '#f87171', bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.35)', icon: '🚫' },
    refunded: { label: 'Refund / Credit Processed', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.15)', border: 'rgba(192, 132, 252, 0.35)', icon: '💸' },
  };

  const meta = actionMeta[params.actionType] || actionMeta.approved;
  const subject = `${meta.icon} Staff Audit [${meta.label}]: #${params.bookingReference} (${params.customerName})`;

  const bodyContent = `
    <div style="background-color: ${meta.bg}; border: 1px solid ${meta.border}; border-radius: 12px; padding: 12px 16px; margin-bottom: 20px; text-align: center;">
      <span style="font-size: 13px; font-weight: 800; color: ${meta.color}; text-transform: uppercase; letter-spacing: 0.5px;">
        ${meta.icon} ${meta.label.toUpperCase()}
      </span>
    </div>

    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.adminName || roleLabel}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      This is an automated venue notification that reservation <strong style="color: #ffffff;">#${params.bookingReference}</strong> was updated to <strong style="color: ${meta.color};">${meta.label}</strong>${params.performedBy ? ` by <strong style="color: #ffffff;">${params.performedBy}</strong>` : ''}.
    </p>

    <div style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; padding: 16px; margin-bottom: 20px;">
      <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: ${meta.color}; letter-spacing: 1px; margin-bottom: 12px;">
        📋 RESERVATION AUDIT SUMMARY
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Reference Code</span>
        <span style="font-size: 15px; color: #ffffff; font-weight: 800; font-family: monospace;">#${params.bookingReference}</span>
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Customer</span>
        <span style="font-size: 13px; color: #cbd5e1; font-weight: 700;">${params.customerName}${params.customerEmail ? ` (${params.customerEmail})` : ''}</span>
      </div>
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Court & Schedule</span>
        <span style="font-size: 13px; color: #cbd5e1;">${params.courtName} &bull; ${params.date} (${params.slots.join(', ')})</span>
      </div>
      ${params.performedBy ? `
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Action Performed By</span>
        <span style="font-size: 13px; color: #38bdf8; font-weight: 700;">${params.performedBy}</span>
      </div>
      ` : ''}
      ${params.remarks ? `
      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Remarks / Details</span>
        <span style="font-size: 13px; color: #fde68a; font-style: italic;">${params.remarks}</span>
      </div>
      ` : ''}
      <div>
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Amount</span>
        <span style="font-size: 16px; color: #a6e224; font-weight: 900;">₱${params.totalCost.toLocaleString()}</span>
      </div>
    </div>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 20px;">
      <tr>
        <td align="center">
          <a href="${adminUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; text-align: center;">
            View in Admin Dashboard &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const htmlMessage = buildHtmlWrapper(
    meta.label,
    `Reservation #${params.bookingReference}`,
    bodyContent,
    params.ownerCompanyName
  );

  return sendCustomUserEmail({
    toEmail: params.adminEmail,
    toName: params.adminName || roleLabel,
    subject,
    message: htmlMessage,
  });
};

export interface FreePartnerApplicationEmailParams {
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  facilityName: string;
  courtCount: number | string;
  cityLocation: string;
  socialPlatform?: string;
  socialUrl?: string;
  notes?: string;
  adminEmail?: string;
}

export const sendFreePartnerApplicationEmails = async (
  params: FreePartnerApplicationEmailParams
): Promise<{ success: boolean; message: string }> => {
  const baseUrl = getBaseUrl();
  const superAdminEmail = params.adminEmail || 'support@picklepoint.ph';

  // 1. Send Applicant Confirmation Email
  const applicantSubject = `🎾 Application Received: Free Partner Access for ${params.facilityName}`;
  const applicantBody = `
    <div style="background-color: rgba(166, 226, 36, 0.15); border: 1px solid rgba(166, 226, 36, 0.3); border-radius: 12px; padding: 12px 16px; margin-bottom: 20px; text-align: center;">
      <span style="font-size: 13px; font-weight: 800; color: #a6e224; text-transform: uppercase; letter-spacing: 0.5px;">
        🎁 FREE EARLY ACCESS APPLICATION RECEIVED
      </span>
    </div>

    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      Hello <strong style="color: #ffffff;">${params.applicantName}</strong>,
    </p>
    <p style="margin: 0 0 20px 0; font-size: 14px; color: #94a3b8; line-height: 1.6;">
      Thank you for applying for early partner access to the <strong style="color: #ffffff;">Book Picklecourt</strong> reservation platform for <strong style="color: #a6e224;">${params.facilityName}</strong>. Our support team is reviewing your venue application!
    </p>

    <!-- FACILITY SUMMARY CARD -->
    <div style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; padding: 16px; margin-bottom: 20px;">
      <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 12px;">
        🏢 SUBMITTED VENUE DETAILS
      </div>

      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Facility / Club Name</span>
        <span style="font-size: 15px; color: #ffffff; font-weight: 800;">${params.facilityName}</span>
      </div>

      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">City / Location</span>
        <span style="font-size: 13px; color: #cbd5e1;">📍 ${params.cityLocation}</span>
      </div>

      <div style="margin-bottom: 8px;">
        <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Number of Courts</span>
        <span style="font-size: 13px; color: #cbd5e1;">🎾 ${params.courtCount} Courts</span>
      </div>

      ${params.socialUrl ? `
        <div>
          <span style="font-size: 11px; color: #64748b; display: block; font-weight: 600; text-transform: uppercase;">Social Media Channel</span>
          <span style="font-size: 13px; color: #38bdf8;">🌐 ${params.socialPlatform || 'Social Page'} (${params.socialUrl})</span>
        </div>
      ` : ''}
    </div>

    <!-- WHAT HAPPENS NEXT -->
    <div style="background-color: #0b132b; border-radius: 14px; border: 1px solid #1e293b; padding: 16px; margin-bottom: 20px;">
      <div style="font-size: 12px; font-weight: 800; color: #ffffff; margin-bottom: 6px;">
        ⏳ What Happens Next?
      </div>
      <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
        Once verified, you will receive an exclusive single-use onboarding invitation link at <strong>${params.applicantEmail}</strong>. You can then complete your facility profile, upload your GCash QR codes, and begin accepting automated court bookings immediately with 0% commission!
      </p>
    </div>
  `;

  const applicantHtml = buildHtmlWrapper(
    `Application Received - ${params.facilityName}`,
    `Free Partner Access Program`,
    applicantBody
  );

  sendCustomUserEmail({
    toEmail: params.applicantEmail,
    toName: params.applicantName,
    subject: applicantSubject,
    message: applicantHtml,
  }).catch((err) => console.warn('Error sending applicant confirmation email:', err));

  // 2. Send Super Admin Alert Email
  const adminSubject = `🚨 New Venue Application: ${params.facilityName} (${params.applicantName})`;
  const adminReviewUrl = `${baseUrl}/?view=super_admin&tab=companies&subtab=reviews`;

  const adminBody = `
    <div style="background-color: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 12px; padding: 12px 16px; margin-bottom: 20px; text-align: center;">
      <span style="font-size: 13px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.5px;">
        📬 NEW VENUE OWNER REGISTRATION SUBMITTED
      </span>
    </div>

    <p style="margin: 0 0 16px 0; font-size: 15px; color: #e2e8f0; line-height: 1.6;">
      A new court owner has applied for <strong style="color: #a6e224;">Free Partner Access</strong>:
    </p>

    <!-- APPLICANT INFO -->
    <div style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; padding: 16px; margin-bottom: 16px;">
      <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #38bdf8; letter-spacing: 1px; margin-bottom: 10px;">
        👤 APPLICANT INFORMATION
      </div>
      <div style="font-size: 15px; font-weight: 800; color: #ffffff; margin-bottom: 4px;">
        ${params.applicantName}
      </div>
      <div style="font-size: 13px; color: #cbd5e1; margin-bottom: 2px;">
        ✉️ <strong>Email:</strong> ${params.applicantEmail}
      </div>
      <div style="font-size: 13px; color: #cbd5e1;">
        📞 <strong>Phone:</strong> ${params.applicantPhone}
      </div>
    </div>

    <!-- FACILITY INFO -->
    <div style="background-color: #1e293b; border-radius: 14px; border: 1px solid #334155; padding: 16px; margin-bottom: 20px;">
      <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #a6e224; letter-spacing: 1px; margin-bottom: 10px;">
        🏢 FACILITY DETAILS
      </div>
      <div style="font-size: 14px; font-weight: 700; color: #ffffff; margin-bottom: 4px;">
        ${params.facilityName} (${params.courtCount} Courts)
      </div>
      <div style="font-size: 13px; color: #cbd5e1; margin-bottom: 4px;">
        📍 <strong>Location:</strong> ${params.cityLocation}
      </div>
      ${params.socialUrl ? `<div style="font-size: 13px; color: #38bdf8; margin-bottom: 4px;">🌐 <strong>Social Channel:</strong> <a href="${params.socialUrl}" target="_blank" style="color: #38bdf8;">${params.socialPlatform || 'Link'}</a></div>` : ''}
      ${params.notes ? `<div style="font-size: 12px; color: #94a3b8; font-style: italic; margin-top: 6px;">"${params.notes}"</div>` : ''}
    </div>

    <!-- ACTION BUTTON -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top: 10px; margin-bottom: 20px;">
      <tr>
        <td align="center">
          <a href="${adminReviewUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px; box-shadow: 0 8px 16px -4px rgba(166, 226, 36, 0.35); text-align: center;">
            Review Application & Issue Invite &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;

  const adminHtml = buildHtmlWrapper(
    `New Venue Partner Application`,
    `Facility: ${params.facilityName}`,
    adminBody
  );

  return sendCustomUserEmail({
    toEmail: superAdminEmail,
    toName: 'Super Admin',
    subject: adminSubject,
    message: adminHtml,
  });
};

export interface TournamentPlayerVerificationEmailParams {
  toEmail: string;
  playerName: string;
  tournamentName: string;
  tournamentType: string;
  matchFormat: 'singles' | 'doubles';
  eventDate: string;
  roleLabel: 'Primary Player' | 'Partner (+1 Guest)';
  verificationUrl: string;
  registerUrl: string;
}

/**
 * Sends a verification email to an unregistered primary player or +1 partner
 * submitted during tournament registration so they can validate their email and
 * optionally complete their Book PickleCourt account.
 */
export const sendTournamentPlayerVerificationEmail = async (
  params: TournamentPlayerVerificationEmailParams
): Promise<{ success: boolean; message: string }> => {
  const subject = `Verify Your Tournament Entry: ${params.tournamentName}`;
  const body = `
    <p style="font-size: 14px; color: #e2e8f0; line-height: 1.6; margin: 0 0 16px;">
      Hi <strong>${params.playerName}</strong>,
    </p>
    <p style="font-size: 14px; color: #cbd5e1; line-height: 1.6; margin: 0 0 18px;">
      You have been registered as <strong>${params.roleLabel}</strong> for <strong>${params.tournamentName}</strong>
      (${params.tournamentType} &bull; ${params.matchFormat === 'doubles' ? 'Doubles' : 'Singles'}) on <strong>${params.eventDate}</strong>.
    </p>
    <p style="font-size: 13px; color: #94a3b8; line-height: 1.6; margin: 0 0 22px;">
      Since this email address does not have a Book PickleCourt account yet, please verify your email to validate your tournament entry.
    </p>
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 18px;">
      <tr>
        <td align="center">
          <a href="${params.verificationUrl}" target="_blank" style="display: inline-block; padding: 14px 28px; background-color: #a6e224; color: #0b132b; text-decoration: none; font-size: 14px; font-weight: 900; border-radius: 12px;">
            Verify My Email &amp; Entry &rarr;
          </a>
        </td>
      </tr>
    </table>
    <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">
      Want to create a full player account? <a href="${params.registerUrl}" target="_blank" style="color: #a6e224; text-decoration: underline;">Register on Book PickleCourt</a>
    </p>
  `;

  const html = buildHtmlWrapper(
    'Tournament Player Verification',
    params.tournamentName,
    body
  );

  return sendCustomUserEmail({
    toEmail: params.toEmail,
    toName: params.playerName,
    subject,
    message: html,
  });
};



