import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Trophy,
  Calendar,
  Clock,
  Users,
  ArrowLeft,
  AlertCircle,
  Loader2,
  Lock,
  MapPin,
  Building2,
  CheckCircle2,
  Eye,
  X,
  Sparkles,
  Repeat,
  UserPlus,
  EyeOff,
  Globe,
  MessageSquare,
  Send,
  Hourglass,
  Search,
  MessageCircle,
  CornerUpLeft,
  FileText,
  ShieldAlert,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Phone,
  LogIn,
  Share2,
  Check,
} from 'lucide-react';

import { parseGoogleMapsUrl } from '../utils/mapUtils';
import { db, isFirebaseConfigured } from '../firebase';
import { doc, getDoc, collection, getDocs, setDoc, query, where, updateDoc, onSnapshot, arrayUnion, deleteDoc } from 'firebase/firestore';
import type { OpenPlayMatch } from './admin/adminTypes';
import { DuprRatingBadge } from '../utils/duprColorUtils';

export interface OpenPlayChatMessage {
  id: string;
  eventId: string;
  senderUid: string;
  senderName: string;
  senderPhotoUrl?: string;
  message: string;
  createdAt: string;
  isHost?: boolean;
  senderRole?: 'client_admin' | 'manager' | 'super_admin' | 'host' | 'player' | string;
  senderTitle?: string;
  senderStatus?: 'approved' | 'pending' | 'waitlisted';
  replyTo?: {
    messageId: string;
    senderName: string;
    textSnippet: string;
  };
  reactions?: Record<string, string[]>;
}

export interface OpenPlayEvent {
  id: string;
  title: string;
  location?: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  category: 'Beginner' | 'Intermediate' | 'Advanced' | 'Open to All' | 'Doubles' | 'Singles';
  skillLevel?: string;
  hostPhone?: string;
  description: string;
  posterImageUrl?: string;
  rulesPosterUrls?: string[];
  maxParticipants: number;
  registrationFee: number;
  gcashAccountId?: string;
  gcashName?: string;
  gcashNumber?: string;
  gcashQrCode?: string;
  companyId?: string;
  companyName?: string;
  companyLogoUrl?: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: string;
  status: 'draft' | 'active' | 'completed' | 'cancelled' | 'expired';
  rotationRule?: 'winners_stay' | 'all_4_rotate' | 'split_winners';
  courtIds?: string[];
  courtNames?: string[];
  isRecurring?: boolean;
  recurrencePattern?: string;
  recurrenceGroupId?: string;
  isDupr?: boolean;
  isMatchMatrix?: boolean;
  matrixFormat?: string;
  roundTitles?: Record<number, string>;
  lockedPartners?: Record<string, string>;
  rosterPool?: any[];
  isReopened?: boolean;
  reopenedAt?: string;
  concludedAt?: string;
}

export interface AssignedCourtInfo {
  id: string;
  name: string;
  location?: string;
  barangay?: string;
  municipality?: string;
  province?: string;
  mapUrl?: string;
  latitude?: number;
  longitude?: number;
}

import {
  isEventExpired,
  calculateEventDuration,
  formatTime12h,
  formatEventDateLong,
  splitAddressComponents,
  normalizeOpenPlayEvent,
} from '../utils/openPlayUtils';

export {
  isEventExpired,
  calculateEventDuration,
  formatTime12h,
  formatEventDateLong,
  splitAddressComponents,
  normalizeOpenPlayEvent,
};

export interface OpenPlayRegistration {
  id: string;
  companyId?: string;
  eventId: string;
  eventTitle?: string;
  eventDate?: string;
  registrationFee?: number;
  playerUid?: string;
  userId?: string;
  playerName?: string;
  userName?: string;
  playerEmail?: string;
  userEmail?: string;
  playerPhone?: string;
  userPhone?: string;
  playerCount?: number;
  guestCount?: number;
  guests?: { name: string; email?: string }[];
  guestNames?: string[];
  guestEmails?: string[];
  gcashReferenceNumber?: string;
  receiptImageUrl?: string;
  paymentStatus: 'pending_verification' | 'paid' | 'failed' | 'waitlisted';
  status: 'pending' | 'approved' | 'cancelled' | 'waitlisted';
  createdAt: string;
  isAddGuestOnly?: boolean;
  primaryPlayerName?: string;
  primaryPlayerEmail?: string;
  duprId?: string;
  adminDuprId?: string;
  duprRating?: string;
  adminDuprRating?: string;
}

interface OpenPlayDetailsProps {
  eventId: string;
  initialEvent?: OpenPlayEvent;
  user: { uid?: string; name: string; email: string; role?: string; isAdmin?: boolean } | null;
  onNavigateToAuth: (mode: 'login' | 'register') => void;
  onBack: () => void;
  setCheckoutDetails?: (details: any) => void;
  setView?: (view: any) => void;
}

const chatBroadcastChannel =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('picklepoint_openplay_chat_channel')
    : null;

export default function OpenPlayDetails({ eventId, initialEvent, user, onNavigateToAuth, onBack, setCheckoutDetails, setView }: OpenPlayDetailsProps) {
  const [event, setEvent] = useState<OpenPlayEvent | null>(initialEvent || null);
  const [registrations, setRegistrations] = useState<OpenPlayRegistration[]>([]);
  const [loading, setLoading] = useState<boolean>(!initialEvent);
  const [error, setError] = useState('');
  
  // Registration Form States
  const [step, setStep] = useState<'details' | 'checkout' | 'success'>('details');
  const [playerPhone] = useState('');
  const [gcashRef] = useState('');
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [activePosterIdx, setActivePosterIdx] = useState<number>(0);
  const [companyInfo, setCompanyInfo] = useState<{ name: string; logoUrl: string }>({ name: '', logoUrl: '' });
  const [associatedCourt, setAssociatedCourt] = useState<AssignedCourtInfo | null>(null);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  void step; void setStep; void playerPhone; void gcashRef; void receiptImage; void submitting; void setSubmitting;

  const allPosters = useMemo(() => {
    const list: { url: string; label: string; shortLabel: string; isRule: boolean }[] = [];
    if (event?.posterImageUrl) {
      list.push({
        url: event.posterImageUrl,
        label: 'Event Poster',
        shortLabel: 'Event',
        isRule: false,
      });
    }
    if (Array.isArray(event?.rulesPosterUrls)) {
      event.rulesPosterUrls
        .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        .slice(0, 3)
        .forEach((url, idx) => {
          list.push({
            url,
            label: `Rules & Guidelines ${idx + 1}`,
            shortLabel: `Rule ${idx + 1}`,
            isRule: true,
          });
        });
    }
    return list;
  }, [event?.posterImageUrl, event?.rulesPosterUrls]);

  useEffect(() => {
    setActivePosterIdx(0);
  }, [event?.id, allPosters.length]);

  // Share Event Link handler with toast feedback
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const handleShareEvent = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const shareUrl = `${window.location.origin}/?view=openplay&eventId=${eventId}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = shareUrl;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedShareUrl(true);
      setTimeout(() => setCopiedShareUrl(false), 2500);
    } catch (err) {
      console.warn('Share copy error:', err);
    }
  };


  // Bottom Roster Tabs, Matches & Chat States
  const [rosterTab, setRosterTabState] = useState<'participants' | 'matches' | 'waitlist' | 'chat'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'chat' || tab === 'waitlist' || tab === 'participants' || tab === 'matches') return tab;
    }
    return 'participants';
  });

  const setRosterTab = (tab: 'participants' | 'matches' | 'waitlist' | 'chat') => {
    setRosterTabState(tab);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('tab', tab);
        window.history.replaceState(null, '', url.toString());
      } catch (e) {}
    }
  };

  // Real-time Matches Listener for Session / Match Matrix
  const [eventMatches, setEventMatches] = useState<OpenPlayMatch[]>(() => {
    try {
      const local = localStorage.getItem(`picklepoint_openplay_matches_${eventId}`);
      return local ? JSON.parse(local) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!eventId) return;
    if (isFirebaseConfigured && db) {
      try {
        const q = query(collection(db, 'openplay_matches'), where('eventId', '==', eventId));
        const unsubscribe = onSnapshot(
          q,
          (snap) => {
            const loaded: OpenPlayMatch[] = [];
            snap.forEach((d) => loaded.push({ ...d.data(), id: d.id } as OpenPlayMatch));
            loaded.sort((a, b) => {
              if (a.round !== b.round) return a.round - b.round;
              return (a.courtName || '').localeCompare(b.courtName || '');
            });
            setEventMatches(loaded);
            try {
              localStorage.setItem(`picklepoint_openplay_matches_${eventId}`, JSON.stringify(loaded));
            } catch (e) {}
          },
          (err) => {
            console.warn('Failed to subscribe to openplay matches on details page:', err);
          }
        );
        return () => unsubscribe();
      } catch (err) {
        console.warn('Failed to listen to matches:', err);
      }
    }
  }, [eventId]);

  // Real-time synchronization for Open Play registrations & bookings
  useEffect(() => {
    if (!eventId || !isFirebaseConfigured || !db) return;

    let unsubRegs: (() => void) | null = null;
    let unsubBookings: (() => void) | null = null;

    try {
      const qQuery = query(collection(db, 'openplay_registrations'), where('eventId', '==', eventId));
      const bQuery = query(collection(db, 'bookings'), where('openPlayEventId', '==', eventId));

      const bDocsMap = new Map<string, any>();
      const rDocsMap = new Map<string, any>();

      const syncFromMaps = () => {
        const regMap = new Map<string, OpenPlayRegistration>();

        bDocsMap.forEach((b, docId) => {
          if (b.status === 'cancelled') return;
          regMap.set(docId, {
            id: docId,
            eventId: b.openPlayEventId || eventId,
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
            paymentStatus: b.paymentStatus || (b.status === 'approved' ? 'paid' : 'pending_verification'),
            status: b.status || (b.paymentStatus === 'paid' ? 'approved' : 'pending'),
            createdAt: b.createdAt || new Date().toISOString(),
            isAddGuestOnly: b.isAddGuestOnly === true,
            primaryPlayerName: b.primaryPlayerName || b.userName || b.user?.name,
            primaryPlayerEmail: b.primaryPlayerEmail || b.userEmail || b.user?.email,
            adminDuprId: b.adminDuprId,
            duprId: b.duprId || b.user?.duprId,
            duprRating: b.duprRating || b.user?.duprRating,
            adminDuprRating: b.adminDuprRating,
          });
        });

        rDocsMap.forEach((r, docId) => {
          if (r.status === 'cancelled') {
            regMap.delete(docId);
            return;
          }
          const existing = regMap.get(docId);
          if (existing) {
            regMap.set(docId, {
              ...existing,
              ...r,
              guests: Array.isArray(r.guests) ? r.guests : existing.guests,
              guestNames: Array.isArray(r.guestNames) ? r.guestNames : existing.guestNames,
              guestEmails: Array.isArray(r.guestEmails) ? r.guestEmails : existing.guestEmails,
              playerCount: r.playerCount !== undefined ? r.playerCount : existing.playerCount,
              guestCount: r.guestCount !== undefined ? r.guestCount : existing.guestCount,
              status: r.status || existing.status,
              paymentStatus: r.paymentStatus || existing.paymentStatus,
            });
          } else {
            regMap.set(docId, { ...r, id: docId });
          }
        });

        const list = Array.from(regMap.values());
        setRegistrations(list);
        try {
          localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(list));
        } catch (e) {}
      };

      unsubBookings = onSnapshot(bQuery, (snap) => {
        bDocsMap.clear();
        snap.forEach((d) => bDocsMap.set(d.id, d.data()));
        syncFromMaps();
      }, (err) => console.warn('Bookings snapshot error:', err));

      unsubRegs = onSnapshot(qQuery, (snap) => {
        rDocsMap.clear();
        snap.forEach((d) => rDocsMap.set(d.id, d.data()));
        syncFromMaps();
      }, (err) => console.warn('Registrations snapshot error:', err));
    } catch (e) {
      console.warn('Real-time registration listener init error:', e);
    }

    return () => {
      if (unsubBookings) unsubBookings();
      if (unsubRegs) unsubRegs();
    };
  }, [eventId]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [chatMessages, setChatMessages] = useState<OpenPlayChatMessage[]>([]);
  const [newChatMessage, setNewChatMessage] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{ messageId: string; senderName: string; textSnippet: string } | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatMessages.length]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    fetchEventDetails();
  }, [eventId]);

  useEffect(() => {
    if (event) {
      document.title = `${event.title} | Book Picklecourt Open Play`;
      const setMetaTag = (property: string, content: string) => {
        let element = document.querySelector(`meta[property="${property}"]`);
        if (!element) {
          element = document.createElement('meta');
          element.setAttribute('property', property);
          document.head.appendChild(element);
        }
        element.setAttribute('content', content);
      };

      setMetaTag('og:title', `${event.title} - Open Play Session`);
      setMetaTag(
        'og:description',
        `${event.category} session on ${formatEventDateLong(event.eventDate)} at ${formatTime12h(event.startTime)} - ${formatTime12h(event.endTime)}. ${event.location || ''}`
      );
      if (event.posterImageUrl) {
        setMetaTag('og:image', event.posterImageUrl);
        setMetaTag('og:image:secure_url', event.posterImageUrl);
      }
    }
  }, [event]);

  // Real-time Isolated Subcollection Chat Sync & Concluded Event Cleansing
  useEffect(() => {
    if (!eventId) return;

    // Reset chat messages when eventId changes to prevent cross-event leakage
    setChatMessages([]);
    setReplyingTo(null);

    const localKey = `picklepoint_op_chat_${eventId}`;
    const isConcluded = event && (isEventExpired(event.eventDate, event.endTime) || event.status !== 'active');

    const mergeAndSetMessages = (incoming: OpenPlayChatMessage[]) => {
      setChatMessages((prev) => {
        const map = new Map<string, OpenPlayChatMessage>();
        prev.forEach((m) => map.set(m.id, m));
        incoming.forEach((m) => map.set(m.id, m));
        const list = Array.from(map.values());
        list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        return list;
      });
    };

    if (isConcluded) {
      try {
        localStorage.removeItem(localKey);
      } catch (e) {}
    } else {
      try {
        const savedStr = localStorage.getItem(localKey);
        if (savedStr) {
          const parsed = JSON.parse(savedStr);
          if (Array.isArray(parsed)) mergeAndSetMessages(parsed);
        }
      } catch (e) {}
    }

    let handleChannelMessage: ((e: MessageEvent) => void) | null = null;
    if (chatBroadcastChannel) {
      handleChannelMessage = (e: MessageEvent) => {
        if (e.data && e.data.type === 'CHAT_MSG' && e.data.eventId === eventId) {
          if (e.data.msg) {
            mergeAndSetMessages([e.data.msg]);
          }
        }
      };
      chatBroadcastChannel.addEventListener('message', handleChannelMessage);
    }

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === localKey && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) mergeAndSetMessages(parsed);
        } catch (err) {}
      }
    };
    window.addEventListener('storage', handleStorageChange);

    let mainUnsub: (() => void) | null = null;
    let eventDocUnsub: (() => void) | null = null;

    if (isFirebaseConfigured && db) {
      // 1. Guaranteed Top-Level Event Document Listener (Immune to subcollection permission errors)
      try {
        const eventDocRef = doc(db!, 'openplay_events', eventId);
        eventDocUnsub = onSnapshot(
          eventDocRef,
          (eSnap) => {
            if (eSnap.exists()) {
              const data = eSnap.data();
              if (Array.isArray(data.chatFeed) && data.chatFeed.length > 0) {
                mergeAndSetMessages(data.chatFeed);
              }
            }
          },
          () => {}
        );
      } catch (e) {}

      // 2. Subcollection Listener
      try {
        const chatRef = collection(db!, 'openplay_events', eventId, 'messages');

        mainUnsub = onSnapshot(
          chatRef,
          (snapshot) => {
            const msgs: OpenPlayChatMessage[] = [];
            snapshot.forEach((docSnap) => {
              msgs.push({ id: docSnap.id, ...docSnap.data() } as OpenPlayChatMessage);
            });

            if (msgs.length > 0) {
              mergeAndSetMessages(msgs);
              if (!isConcluded) {
                try {
                  localStorage.setItem(localKey, JSON.stringify(msgs));
                } catch (e) {}
              }
            }
          },
          (err) => {
            console.warn('Subcollection chat snapshot warning:', err);
          }
        );
      } catch (err) {
        console.warn('Error setting up chat snapshot:', err);
      }
    }

    return () => {
      if (chatBroadcastChannel && handleChannelMessage) {
        chatBroadcastChannel.removeEventListener('message', handleChannelMessage);
      }
      window.removeEventListener('storage', handleStorageChange);
      if (mainUnsub) mainUnsub();
      if (eventDocUnsub) eventDocUnsub();
    };
  }, [eventId]);

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatMessage.trim() || !user) return;

    // Disallow sending only if session is explicitly completed or cancelled by admin
    if (event && (event.status === 'completed' || event.status === 'cancelled')) return;

    // Determine primary player registration match if exists
    const primaryReg = registrations.find((reg) => {
      if ((reg as any).isAddGuestOnly === true) return false;
      const uUid = (user.uid || '').trim().toLowerCase();
      const uEmail = (user.email || '').trim().toLowerCase();
      const uName = (user.name || '').trim().toLowerCase();

      const rUid = (reg.playerUid || (reg as any).userId || (reg as any).user?.uid || '').trim().toLowerCase();
      const rEmail = (reg.playerEmail || reg.userEmail || (reg as any).primaryPlayerEmail || (reg as any).email || '').trim().toLowerCase();
      const rName = (reg.playerName || (reg as any).primaryPlayerName || (reg as any).userName || '').trim().toLowerCase();

      if (uUid && rUid && uUid === rUid) return true;
      if (uEmail && rEmail && uEmail === rEmail) return true;
      if (uName && rName && uName === rName) return true;

      if (Array.isArray(reg.guests)) {
        return reg.guests.some((g: any) => {
          const gEmail = (g.email || '').trim().toLowerCase();
          const gUid = (g.uid || '').trim().toLowerCase();
          return (uEmail && gEmail && uEmail === gEmail) || (uUid && gUid && uUid === gUid);
        });
      }
      return false;
    });

    const userRoleStr = (user.role || '').toLowerCase();
    const isSuperAdmin = userRoleStr === 'super_admin' || userRoleStr === 'admin' || Boolean(user.isAdmin);
    const isClientAdmin = userRoleStr === 'client_admin';
    const isManager = userRoleStr === 'manager';
    const isCreator = Boolean(
      event &&
        ((user.uid && event.createdByUid === user.uid) ||
          (user.email && event.createdByEmail?.toLowerCase() === user.email.toLowerCase()))
    );

    const isHost = isCreator || isClientAdmin || isManager || isSuperAdmin;

    let senderRole: 'client_admin' | 'manager' | 'super_admin' | 'host' | 'player' = 'player';
    let senderTitle = '';

    if (isSuperAdmin) {
      senderRole = 'super_admin';
      senderTitle = 'System Admin';
    } else if (isClientAdmin) {
      senderRole = 'client_admin';
      senderTitle = 'Client Admin';
    } else if (isManager) {
      senderRole = 'manager';
      senderTitle = 'Venue Manager';
    } else if (isHost) {
      senderRole = 'host';
      senderTitle = 'Event Host';
    }

    // Determine status tag (approved, pending, or waitlisted)
    let statusTag: 'approved' | 'pending' | 'waitlisted' = 'pending';
    if (primaryReg) {
      const isApproved = primaryReg.status === 'approved' || primaryReg.paymentStatus === 'paid';
      const maxParticipants = event?.maxParticipants || 16;
      const regIdx = registrations.findIndex((r) => r.id === primaryReg.id);
      if (regIdx >= maxParticipants) {
        statusTag = 'waitlisted';
      } else {
        statusTag = isApproved ? 'approved' : 'pending';
      }
    }

    setIsSendingChat(true);
    const msgText = newChatMessage.trim();
    setNewChatMessage('');
    const currentReply = replyingTo ? { ...replyingTo } : undefined;
    setReplyingTo(null);

    const newMsg: OpenPlayChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      eventId,
      senderUid: user.uid || 'user_anon',
      senderName: user.name || user.email || (isClientAdmin ? 'Client Admin' : isManager ? 'Venue Manager' : 'Player'),
      senderPhotoUrl: (user as any).photoUrl || (user as any).avatarUrl || `https://robohash.org/${encodeURIComponent(user.name || 'player')}?set=set4`,
      message: msgText,
      createdAt: new Date().toISOString(),
      isHost,
      senderRole,
      senderTitle,
      senderStatus: statusTag,
      replyTo: currentReply,
      reactions: {},
    };

    setChatMessages((prev) => [...prev, newMsg]);

    if (isFirebaseConfigured && db) {
      try {
        const cleanedMsg = JSON.parse(JSON.stringify(newMsg));
        const results = await Promise.allSettled([
          setDoc(doc(db!, 'openplay_events', eventId, 'messages', newMsg.id), cleanedMsg),
          setDoc(
            doc(db!, 'openplay_events', eventId),
            { chatFeed: arrayUnion(cleanedMsg) },
            { merge: true }
          ),
        ]);
        results.forEach((res, idx) => {
          if (res.status === 'rejected') {
            console.error(`[PicklePoint Chat] Firestore write ${idx} failed:`, res.reason);
          } else {
            console.log(`[PicklePoint Chat] Firestore write ${idx} succeeded!`);
          }
        });
      } catch (err) {
        console.error('[PicklePoint Chat] Firestore write error:', err);
      }
    }

    try {
      const localKey = `picklepoint_op_chat_${eventId}`;
      const existingStr = localStorage.getItem(localKey);
      const existing: OpenPlayChatMessage[] = existingStr ? JSON.parse(existingStr) : [];
      const updated = [...existing.filter((m) => m.id !== newMsg.id), newMsg];
      localStorage.setItem(localKey, JSON.stringify(updated));
      window.dispatchEvent(new Event('storage'));

      if (chatBroadcastChannel) {
        chatBroadcastChannel.postMessage({ type: 'CHAT_MSG', eventId, msg: newMsg });
      }
    } catch (e) {}

    setIsSendingChat(false);
  };

  const handleDeleteChatMessage = async (messageId: string) => {
    if (!eventId || !messageId || !user) return;
    const targetMsg = chatMessages.find((m) => m.id === messageId);
    if (!targetMsg) return;

    const userRoleStr = (user.role || '').toLowerCase();
    const canDelete =
      userRoleStr === 'client_admin' ||
      userRoleStr === 'manager' ||
      userRoleStr === 'super_admin' ||
      userRoleStr === 'admin' ||
      Boolean(user.isAdmin) ||
      (event && (event.createdByUid === user.uid || event.createdByEmail === user.email)) ||
      targetMsg.senderUid === user.uid;

    if (!canDelete) return;

    if (!window.confirm('Delete this chat message for all attendees?')) return;

    const updatedMsgs = chatMessages.filter((m) => m.id !== messageId);
    setChatMessages(updatedMsgs);

    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db!, 'openplay_events', eventId, 'messages', messageId));
        await setDoc(doc(db!, 'openplay_events', eventId), { chatFeed: updatedMsgs }, { merge: true });
      } catch (err) {
        console.warn('[PicklePoint Chat] Error deleting chat message:', err);
      }
    }

    try {
      const localKey = `picklepoint_op_chat_${eventId}`;
      localStorage.setItem(localKey, JSON.stringify(updatedMsgs));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {}
  };

  const handleToggleReaction = async (msgId: string, emoji: string) => {
    if (!user) return;
    const userUid = user.uid || user.email || user.name;

    setChatMessages((prevMsgs) =>
      prevMsgs.map((m) => {
        if (m.id !== msgId) return m;
        const currentReactions = { ...(m.reactions || {}) };
        const existingUids = currentReactions[emoji] || [];
        const hasReacted = existingUids.includes(userUid);

        const newUids = hasReacted
          ? existingUids.filter((u) => u !== userUid)
          : [...existingUids, userUid];

        if (newUids.length > 0) {
          currentReactions[emoji] = newUids;
        } else {
          delete currentReactions[emoji];
        }

        const updatedMsg = { ...m, reactions: currentReactions };

        if (isFirebaseConfigured && db) {
          try {
            updateDoc(doc(db!, 'openplay_events', eventId, 'messages', msgId), {
              reactions: currentReactions,
            }).catch(() => {});
          } catch (e) {}
        }

        return updatedMsg;
      })
    );
  };

  const getLocalEventData = (targetEventId: string) => {
    let cachedEvent: OpenPlayEvent | null = initialEvent || null;
    let cachedCourt: AssignedCourtInfo | null = null;
    let cachedCompInfo: { name: string; logoUrl: string } = { name: '', logoUrl: '' };
    const regMap = new Map<string, OpenPlayRegistration>();

    if (!cachedEvent) {
      try {
        const localEventsStr = localStorage.getItem('picklepoint_openplay_events') || sessionStorage.getItem('picklepoint_openplay_events');
        if (localEventsStr) {
          const localEvents = JSON.parse(localEventsStr) as OpenPlayEvent[];
          cachedEvent = localEvents.find((e) => e.id === targetEventId && !e.isMatchMatrix) || null;
        }
      } catch (e) {}
    }

    if (cachedEvent) {
      const compName = cachedEvent.companyName || '';
      const compLogo = cachedEvent.companyLogoUrl || '';

      const targetCourtId = cachedEvent.courtIds && cachedEvent.courtIds.length > 0 ? cachedEvent.courtIds[0] : null;
      try {
        const localCourtsStr = localStorage.getItem('picklepoint_courts');
        if (localCourtsStr) {
          const localCourts = JSON.parse(localCourtsStr) as any[];
          const foundC = localCourts.find(
            (c: any) =>
              (targetCourtId && c.id === targetCourtId) ||
              (cachedEvent?.companyId && c.companyId === cachedEvent.companyId) ||
              (cachedEvent?.createdByUid && c.ownerId === cachedEvent.createdByUid)
          );
          if (foundC) {
            cachedCourt = {
              id: foundC.id,
              name: foundC.name || '',
              location: foundC.location || '',
              barangay: foundC.barangay || '',
              municipality: foundC.municipality || '',
              province: foundC.province || '',
              mapUrl: foundC.mapUrl || '',
              latitude: foundC.latitude,
              longitude: foundC.longitude,
            };
          }
        }
      } catch (e) {}

      const isGenericStubCompLocal = (n?: string) =>
        !n || n.trim().toLowerCase() === 'picklepoint venue' || n.trim().toLowerCase() === 'picklepoint venue host';
      cachedCompInfo = {
        name: (!isGenericStubCompLocal(compName) ? compName : '') || cachedCourt?.name || 'PickleZone1',
        logoUrl: compLogo || (cachedCourt as any)?.logoUrl || ''
      };
    }

    try {
      const bookingsStr = localStorage.getItem('picklepoint_bookings');
      if (bookingsStr) {
        const allBookings = JSON.parse(bookingsStr);
        allBookings.forEach((b: any) => {
          if (
            (b.type === 'open_play' || b.type === 'openplay' || b.openPlayEventId) &&
            b.openPlayEventId === targetEventId &&
            b.status !== 'cancelled'
          ) {
            const regId = b.id || b.bookingReference;
            regMap.set(regId, {
              id: regId,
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
              paymentStatus: b.paymentStatus || (b.status === 'approved' ? 'paid' : 'pending_verification'),
              status: b.status || (b.paymentStatus === 'paid' ? 'approved' : 'pending'),
              createdAt: b.createdAt || new Date().toISOString(),
              isAddGuestOnly: b.isAddGuestOnly === true,
              primaryPlayerName: b.primaryPlayerName || b.userName || b.user?.name,
              primaryPlayerEmail: b.primaryPlayerEmail || b.userEmail || b.user?.email,
            });
          }
        });
      }
      const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations');
      if (localRegsStr) {
        const allRegs = JSON.parse(localRegsStr) as OpenPlayRegistration[];
        allRegs.forEach((r) => {
          if (r.eventId === targetEventId && !regMap.has(r.id)) regMap.set(r.id, r);
        });
      }
    } catch (e) {}

    return {
      cachedEvent,
      cachedCourt,
      cachedCompInfo,
      cachedRegs: Array.from(regMap.values()),
    };
  };

  const fetchEventDetails = async () => {
    setError('');

    // Instant local hydration (0ms latency display when event is cached or passed)
    const localData = getLocalEventData(eventId);
    let hasLoadedFromCache = false;

    if (localData.cachedEvent) {
      setEvent(localData.cachedEvent);
      setCompanyInfo(localData.cachedCompInfo);
      if (localData.cachedCourt) setAssociatedCourt(localData.cachedCourt);
      setRegistrations(localData.cachedRegs);
      setLoading(false);
      hasLoadedFromCache = true;
    } else {
      setLoading(true);
    }

    try {
      if (isFirebaseConfigured && db) {
        // Concurrently query event document and registrations/bookings in parallel
        const bQuery = query(collection(db!, 'bookings'), where('openPlayEventId', '==', eventId));
        const qQuery = query(collection(db!, 'openplay_registrations'), where('eventId', '==', eventId));

        const [eventResult, bSnapResult, regsSnapResult] = await Promise.allSettled([
          getDoc(doc(db!, 'openplay_events', eventId)),
          getDocs(bQuery),
          getDocs(qQuery),
        ]);

        let foundEvent: OpenPlayEvent | null = localData.cachedEvent;

        if (eventResult.status === 'fulfilled' && eventResult.value.exists()) {
          const rawEv = { id: eventResult.value.id, ...eventResult.value.data() } as OpenPlayEvent;
          if (!rawEv.isMatchMatrix) {
            foundEvent = rawEv;
            setEvent(foundEvent);
            setLoading(false); // Display event immediately once event doc is fetched!
          } else {
            foundEvent = null;
          }
        }

        if (foundEvent) {
          let compName = foundEvent.companyName || '';
          let compLogo = foundEvent.companyLogoUrl || '';
          const targetCourtId = foundEvent.courtIds && foundEvent.courtIds.length > 0 ? foundEvent.courtIds[0] : null;

          const secondaryPromises: Promise<any>[] = [];

          if (foundEvent.companyId) {
            secondaryPromises.push(
              getDoc(doc(db!, 'companies', foundEvent.companyId))
                .then((snap) => {
                  if (snap.exists()) {
                    const compData = snap.data();
                    compName = compName || compData.name || compData.companyName || '';
                    compLogo = compLogo || compData.logoUrl || compData.logo || '';
                  }
                })
                .catch(() => {})
            );
          }

          if ((!compName || !compLogo) && foundEvent.createdByUid) {
            secondaryPromises.push(
              getDoc(doc(db!, 'users', foundEvent.createdByUid))
                .then((snap) => {
                  if (snap.exists()) {
                    const uData = snap.data();
                    compName = compName || uData.companyName || uData.name || '';
                    compLogo = compLogo || uData.companyLogoUrl || uData.logoUrl || '';
                  }
                })
                .catch(() => {})
            );
          }

          let matchedCourt: AssignedCourtInfo | null = localData.cachedCourt;
          let courtCompName = '';
          let courtCompLogo = '';

          if (targetCourtId) {
            secondaryPromises.push(
              getDoc(doc(db!, 'courts', targetCourtId))
                .then((snap) => {
                  if (snap.exists()) {
                    const cData = snap.data();
                    courtCompName = cData.ownerCompanyName || cData.companyName || '';
                    courtCompLogo = cData.logoUrl || cData.ownerCompanyLogo || '';
                    matchedCourt = {
                      id: snap.id,
                      name: cData.name || '',
                      location: cData.location || '',
                      barangay: cData.barangay || '',
                      municipality: cData.municipality || '',
                      province: cData.province || '',
                      mapUrl: cData.mapUrl || '',
                      latitude: cData.latitude,
                      longitude: cData.longitude,
                    };
                  }
                })
                .catch(() => {})
            );
          }

          await Promise.allSettled(secondaryPromises);

          const isStub = (n?: string) =>
            !n || n.trim().toLowerCase() === 'picklepoint venue' || n.trim().toLowerCase() === 'picklepoint venue host';

          const resolvedName =
            (!isStub(compName) ? compName : '') ||
            (!isStub(courtCompName) ? courtCompName : '') ||
            (matchedCourt?.name ? `${matchedCourt.name} Host` : '') ||
            'PickleZone1';
          const resolvedLogo = compLogo || courtCompLogo || '';

          setCompanyInfo({ name: resolvedName, logoUrl: resolvedLogo });
          if (matchedCourt) setAssociatedCourt(matchedCourt);
        }

        const regMap = new Map<string, OpenPlayRegistration>();

        // 1. Process bookings from Firestore
        if (bSnapResult.status === 'fulfilled') {
          bSnapResult.value.forEach((dSnap) => {
            const b = dSnap.data();
            if (b.status === 'cancelled') return;
            const regId = dSnap.id;
            regMap.set(regId, {
              id: regId,
              eventId: b.openPlayEventId || eventId,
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
              paymentStatus: b.paymentStatus || (b.status === 'approved' ? 'paid' : 'pending_verification'),
              status: b.status || (b.paymentStatus === 'paid' ? 'approved' : 'pending'),
              createdAt: b.createdAt || new Date().toISOString(),
              isAddGuestOnly: b.isAddGuestOnly === true,
              primaryPlayerName: b.primaryPlayerName || b.userName || b.user?.name,
              primaryPlayerEmail: b.primaryPlayerEmail || b.userEmail || b.user?.email,
              adminDuprId: b.adminDuprId,
              duprId: b.duprId || b.user?.duprId,
              duprRating: b.duprRating || b.user?.duprRating,
              adminDuprRating: b.adminDuprRating,
            });
          });
        }

        // 2. Authoritative merge with openplay_registrations
        if (regsSnapResult.status === 'fulfilled') {
          regsSnapResult.value.forEach((dSnap) => {
            const regData = dSnap.data() as OpenPlayRegistration;
            if (regData.status === 'cancelled') {
              regMap.delete(dSnap.id);
              return;
            }
            const existing = regMap.get(dSnap.id);
            if (existing) {
              regMap.set(dSnap.id, {
                ...existing,
                ...regData,
                guests: Array.isArray(regData.guests) ? regData.guests : existing.guests,
                guestNames: Array.isArray(regData.guestNames) ? regData.guestNames : existing.guestNames,
                guestEmails: Array.isArray(regData.guestEmails) ? regData.guestEmails : existing.guestEmails,
                playerCount: regData.playerCount !== undefined ? regData.playerCount : existing.playerCount,
                guestCount: regData.guestCount !== undefined ? regData.guestCount : existing.guestCount,
                status: regData.status || existing.status,
                paymentStatus: regData.paymentStatus || existing.paymentStatus,
              });
            } else {
              regMap.set(dSnap.id, { ...regData, id: dSnap.id });
            }
          });
        }

        // Fallback to local cache only if both network calls failed entirely
        if (bSnapResult.status === 'rejected' && regsSnapResult.status === 'rejected') {
          localData.cachedRegs.forEach((r) => {
            if (r.status !== 'cancelled') regMap.set(r.id, r);
          });
        }

        const freshRegsList = Array.from(regMap.values());
        setRegistrations(freshRegsList);
        try {
          localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(freshRegsList));
        } catch (e) {}
      }
    } catch (err) {
      console.error('Failed to load Open Play event details:', err);
      if (!hasLoadedFromCache) {
        setError('Could not load Open Play event details.');
      }
    } finally {
      setLoading(false);
    }
  };
  const getFormattedEventDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr + 'T00:00:00');
      if (isNaN(d.getTime())) return dateStr;
      const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
      const monthName = d.toLocaleDateString('en-US', { month: 'short' });
      const dayNum = d.getDate();
      const year = d.getFullYear();
      return `${dayName}, ${monthName} ${dayNum}, ${year}`;
    } catch (e) {
      return dateStr;
    }
  };

  const parseTimeToMinutes = (timeStr?: string) => {
    if (!timeStr) return 0;
    const match12 = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (match12) {
      let hours = parseInt(match12[1], 10);
      const minutes = parseInt(match12[2], 10);
      const period = match12[3].toUpperCase();
      if (period === 'PM' && hours < 12) hours += 12;
      if (period === 'AM' && hours === 12) hours = 0;
      return hours * 60 + minutes;
    }
    const match24 = timeStr.match(/^(\d{1,2}):(\d{2})/);
    if (match24) {
      const hours = parseInt(match24[1], 10);
      const minutes = parseInt(match24[2], 10);
      return hours * 60 + minutes;
    }
    return 0;
  };

  const formatTime12h = (timeStr?: string) => {
    if (!timeStr) return '';
    const match12 = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (match12) return `${match12[1]}:${match12[2]} ${match12[3].toUpperCase()}`;
    const totalMins = parseTimeToMinutes(timeStr);
    let hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours}:${mins.toString().padStart(2, '0')} ${period}`;
  };

  const calculateDuration = (startTime?: string, endTime?: string) => {
    if (!startTime || !endTime) return '';
    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    let diff = endMins - startMins;
    if (diff <= 0) diff += 24 * 60;
    const hours = diff / 60;
    return hours % 1 === 0 ? `${hours} hrs` : `${hours.toFixed(1)} hrs`;
  };

  const parsedMapInfo = useMemo(() => {
    if (!event) return null;

    if (associatedCourt) {
      const courtFallback = [
        associatedCourt.name,
        associatedCourt.location,
        associatedCourt.barangay,
        associatedCourt.municipality,
        associatedCourt.province
      ].filter(Boolean).join(', ');

      if (associatedCourt.latitude !== undefined && associatedCourt.longitude !== undefined && associatedCourt.latitude !== null && associatedCourt.longitude !== null) {
        const coordUrl = `https://www.google.com/maps?q=${associatedCourt.latitude},${associatedCourt.longitude}`;
        return parseGoogleMapsUrl(coordUrl, courtFallback || event.location);
      }
      if (associatedCourt.mapUrl) {
        return parseGoogleMapsUrl(associatedCourt.mapUrl, courtFallback || event.location);
      }
    }

    if (event.location) {
      return parseGoogleMapsUrl('', event.location);
    }
    return null;
  }, [event, associatedCourt]);

  const directionsUrl = useMemo(() => {
    if (associatedCourt?.latitude && associatedCourt?.longitude) {
      return `https://www.google.com/maps/dir/?api=1&destination=${associatedCourt.latitude},${associatedCourt.longitude}`;
    }
    if (parsedMapInfo?.coordinates) {
      return `https://www.google.com/maps/dir/?api=1&destination=${parsedMapInfo.coordinates.lat},${parsedMapInfo.coordinates.lng}`;
    }
    if (parsedMapInfo?.directUrl) {
      return parsedMapInfo.directUrl;
    }
    if (event?.location) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`;
    }
    return '';
  }, [associatedCourt, parsedMapInfo, event]);
  const handleOpenGoogleMaps = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!directionsUrl) return;

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (isMobile) {
      window.location.href = directionsUrl;
    } else {
      window.open(directionsUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const isStubCompDisplay = (n?: string) =>
    !n || n.trim().toLowerCase() === 'picklepoint venue' || n.trim().toLowerCase() === 'picklepoint venue host';
  const displayCompanyName =
    (!isStubCompDisplay(event?.companyName) ? event?.companyName : '') ||
    (!isStubCompDisplay(companyInfo.name) ? companyInfo.name : '') ||
    (associatedCourt?.name ? `${associatedCourt.name} Facility` : '') ||
    'PickleZone1';
  const displayCompanyLogo = companyInfo.logoUrl || event?.companyLogoUrl || '';

  const isDuprEvent = typeof event?.isDupr === 'boolean'
    ? event.isDupr
    : Boolean(
        /\bdupr\b/i.test(event?.title || '') &&
        !/non[- ]?dupr|no[- ]?dupr/i.test(event?.title || '')
      );

  const handleProceedToCheckout = (isAddGuestMode: boolean = false) => {
    if (!event) return;
    if (isExpired) {
      alert('This Open Play session has already concluded.');
      return;
    }
    if (isFull) {
      alert('This Open Play session is at maximum capacity.');
      return;
    }
    if (isDuprEvent && isAddGuestMode) {
      alert('Guest reservations are disabled for DUPR rated events. Each participant must register individually with their own account and DUPR ID.');
      return;
    }
    if (!user) {
      onNavigateToAuth('login');
      return;
    }

    try {
      sessionStorage.removeItem('picklepoint_last_submitted_booking');
      localStorage.removeItem('picklepoint_last_submitted_booking');
    } catch (e) {}

    const durationText = calculateDuration(event.startTime, event.endTime);
    const slotString = `${formatTime12h(event.startTime)} - ${formatTime12h(event.endTime)}${durationText ? ` (${durationText})` : ''}`;

    const checkoutPayload = {
      type: 'open_play',
      openPlayEventId: event.id,
      openPlayTitle: event.title,
      openPlayCategory: event.category,
      courtId: event.id,
      courtName: event.title,
      courtType: event.category,
      courtImage: event.posterImageUrl || '',
      courtLocation: event.location || '',
      date: event.eventDate,
      slots: [slotString],
      rentals: [],
      basePricePerSpot: event.registrationFee,
      maxAvailableSlots: availableSlots,
      totalCost: event.registrationFee,
      companyId: event.companyId,
      courtOwnerId: event.createdByUid,
      gcashAccountId: event.gcashAccountId,
      companyName: displayCompanyName,
      companyLogoUrl: displayCompanyLogo,
      gcashName: event.gcashName,
      gcashNumber: event.gcashNumber,
      gcashQrCode: event.gcashQrCode,
      isAddGuestOnly: isAddGuestMode,
      initialGuestCount: isAddGuestMode ? 1 : 0,
      isDupr: isDuprEvent,
    };

    if (setCheckoutDetails) {
      setCheckoutDetails(checkoutPayload);
    }
    if (setView) {
      window.history.pushState({}, '', '/checkout');
      setView('checkout');
    }
  };

  const [isSubmittingWaitlist, setIsSubmittingWaitlist] = useState(false);
  const waitlistSectionRef = useRef<HTMLDivElement | null>(null);
  const waitlistPhoneInputRef = useRef<HTMLInputElement | null>(null);
  const [waitlistPhone, setWaitlistPhone] = useState<string>(
    () => (user as any)?.phone || (user as any)?.mobileNumber || ''
  );
  const [waitlistPhoneError, setWaitlistPhoneError] = useState<string | null>(null);
  const [isUpdatingWaitlistPhone, setIsUpdatingWaitlistPhone] = useState<boolean>(false);
  const [waitlistPhoneSavedToast, setWaitlistPhoneSavedToast] = useState<boolean>(false);

  const isAlreadyWaitlisted = Boolean(
    user &&
      registrations.some(
        (r) =>
          r.status !== 'cancelled' &&
          (r.status === 'waitlisted' || r.paymentStatus === 'waitlisted') &&
          ((r.playerEmail || '').toLowerCase() === user.email.toLowerCase() ||
            (user.uid && r.playerUid === user.uid))
      )
  );

  const isAlreadyRegistered = Boolean(
    user &&
      registrations.some(
        (r) =>
          r.status !== 'cancelled' &&
          r.status !== 'waitlisted' &&
          r.paymentStatus !== 'waitlisted' &&
          ((r.playerEmail || '').toLowerCase() === user.email.toLowerCase() ||
            (user.uid && r.playerUid === user.uid))
      )
  );

  const activeRegistrations = useMemo(
    () => registrations.filter((r) => r.status !== 'cancelled' && r.status !== 'waitlisted' && r.paymentStatus !== 'waitlisted'),
    [registrations]
  );

  const waitlistedRegistrations = useMemo(
    () =>
      registrations
        .filter((r) => r.status !== 'cancelled' && (r.status === 'waitlisted' || r.paymentStatus === 'waitlisted'))
        .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()),
    [registrations]
  );

  const userWaitlistReg = useMemo(() => {
    if (!user) return null;
    return (
      waitlistedRegistrations.find(
        (r) =>
          (r.playerEmail || '').toLowerCase() === user.email.toLowerCase() ||
          (user.uid && r.playerUid === user.uid)
      ) || null
    );
  }, [user, waitlistedRegistrations]);

  useEffect(() => {
    const regPhone = userWaitlistReg?.playerPhone || userWaitlistReg?.userPhone || '';
    const profilePhone = (user as any)?.phone || (user as any)?.mobileNumber || '';
    const candidate = regPhone || profilePhone;
    if (candidate) {
      setWaitlistPhone((prev) => prev || candidate);
      return;
    }
    if (user?.uid && isFirebaseConfigured && db) {
      let active = true;
      getDoc(doc(db, 'users', user.uid))
        .then((snap) => {
          if (!active || !snap.exists()) return;
          const uData = snap.data() as any;
          const fetchedPhone = uData?.phone || uData?.mobileNumber || '';
          if (fetchedPhone) {
            setWaitlistPhone((prev) => prev || fetchedPhone);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [user, userWaitlistReg]);

  const userWaitlistPosition = useMemo(() => {
    if (!user || !isAlreadyWaitlisted) return -1;
    const idx = waitlistedRegistrations.findIndex(
      (r) =>
        (r.playerEmail || '').toLowerCase() === user.email.toLowerCase() ||
        (user.uid && r.playerUid === user.uid)
    );
    return idx !== -1 ? idx + 1 : -1;
  }, [user, isAlreadyWaitlisted, waitlistedRegistrations]);

  const userRegistration = useMemo(() => {
    if (!user) return null;
    return (
      registrations.find(
        (r) =>
          r.status !== 'cancelled' &&
          r.status !== 'waitlisted' &&
          r.paymentStatus !== 'waitlisted' &&
          ((r.playerEmail || '').toLowerCase() === user.email.toLowerCase() ||
            (user.uid && r.playerUid === user.uid))
      ) || null
    );
  }, [user, registrations]);

  const isPendingJoining = Boolean(
    userRegistration && (userRegistration.status === 'pending' || userRegistration.paymentStatus === 'pending_verification')
  );

  const isVerifiedJoining = Boolean(
    userRegistration && !isPendingJoining && (userRegistration.status === 'approved' || userRegistration.paymentStatus === 'paid')
  );

  const activeRegistrationsCount = useMemo(() => activeRegistrations.reduce((acc, r) => acc + (r.playerCount || 1), 0), [activeRegistrations]);
  const availableSlots = event ? Math.max(0, event.maxParticipants - activeRegistrationsCount) : 0;
  const isFull = availableSlots <= 0;
  const isExpired = event
    ? (isEventExpired(event.eventDate, event.endTime) || event.status === 'completed' || event.status === 'expired')
    : false;
  const fillPercentage = event ? Math.min(100, Math.round((activeRegistrationsCount / event.maxParticipants) * 100)) : 0;

  const navigateToAuthForWaitlist = (mode: 'login' | 'register') => {
    if (event?.id) {
      try {
        localStorage.setItem('picklepoint_pending_openplay_id', event.id);
        localStorage.setItem('picklepoint_pending_openplay_tab', 'waitlist');
      } catch {}
    }
    onNavigateToAuth(mode);
  };

  const scrollToWaitlistSection = () => {
    setRosterTab('waitlist');
    setTimeout(() => {
      waitlistSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        waitlistPhoneInputRef.current?.focus();
      }, 250);
    }, 80);
  };

  const handleJoinWaitlist = async (e?: React.FormEvent) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (!event) return;
    if (!user) {
      scrollToWaitlistSection();
      return;
    }

    const cleanedPhone = waitlistPhone.trim();
    const digitsOnly = cleanedPhone.replace(/\D/g, '');
    if (!cleanedPhone || digitsOnly.length < 10) {
      scrollToWaitlistSection();
      setWaitlistPhoneError('Please enter a valid contact number (at least 10 digits, e.g. 0917 123 4567) to join the waiting list.');
      return;
    }

    setWaitlistPhoneError(null);
    setIsSubmittingWaitlist(true);
    try {
      const regId = `waitlist_${event.id}_${user.uid || Date.now()}`;
      const payload: OpenPlayRegistration = {
        id: regId,
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.eventDate,
        registrationFee: event.registrationFee,
        playerUid: user.uid || '',
        playerName: user.name || 'Player',
        playerEmail: user.email || '',
        playerPhone: cleanedPhone,
        userPhone: cleanedPhone,
        playerCount: 1,
        paymentStatus: 'waitlisted',
        status: 'waitlisted',
        createdAt: new Date().toISOString(),
      };

      if (isFirebaseConfigured && db) {
        try {
          await setDoc(doc(db, 'openplay_registrations', regId), payload);
        } catch (err) {
          console.warn('Firestore setDoc waitlist error:', err);
        }
        if (user.uid) {
          try {
            await setDoc(doc(db, 'users', user.uid), { phone: cleanedPhone }, { merge: true });
          } catch {}
        }
      }

      try {
        const sessionStr = localStorage.getItem('picklepoint_session');
        if (sessionStr) {
          const parsedSession = JSON.parse(sessionStr);
          if (parsedSession && !parsedSession.phone) {
            parsedSession.phone = cleanedPhone;
            localStorage.setItem('picklepoint_session', JSON.stringify(parsedSession));
          }
        }
      } catch {}

      const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations') || '[]';
      let localRegs: OpenPlayRegistration[] = [];
      try {
        localRegs = JSON.parse(localRegsStr);
      } catch {}
      const filtered = localRegs.filter((r) => r.id !== regId);
      filtered.push(payload);
      localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(filtered));

      setRegistrations((prev) => [...prev.filter((r) => r.id !== regId), payload]);
      setRosterTab('waitlist');
      alert('🎉 You have successfully joined the waiting list for this Open Play session!');
    } catch (err) {
      console.error('Failed to join waitlist:', err);
      alert('Failed to join waitlist. Please try again.');
    } finally {
      setIsSubmittingWaitlist(false);
    }
  };

  const handleUpdateWaitlistPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !user || !userWaitlistReg) return;

    const cleanedPhone = waitlistPhone.trim();
    const digitsOnly = cleanedPhone.replace(/\D/g, '');
    if (!cleanedPhone || digitsOnly.length < 10) {
      setWaitlistPhoneError('Please enter a valid contact number (at least 10 digits, e.g. 0917 123 4567).');
      return;
    }

    setWaitlistPhoneError(null);
    setIsUpdatingWaitlistPhone(true);
    try {
      if (isFirebaseConfigured && db) {
        try {
          await setDoc(
            doc(db, 'openplay_registrations', userWaitlistReg.id),
            { playerPhone: cleanedPhone, userPhone: cleanedPhone },
            { merge: true }
          );
        } catch (err) {
          console.warn('Firestore update waitlist phone error:', err);
        }
        if (user.uid) {
          try {
            await setDoc(doc(db, 'users', user.uid), { phone: cleanedPhone }, { merge: true });
          } catch {}
        }
      }

      const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations') || '[]';
      try {
        const localRegs = JSON.parse(localRegsStr) as OpenPlayRegistration[];
        const updated = localRegs.map((r) =>
          r.id === userWaitlistReg.id ? { ...r, playerPhone: cleanedPhone, userPhone: cleanedPhone } : r
        );
        localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(updated));
      } catch {}

      setRegistrations((prev) =>
        prev.map((r) =>
          r.id === userWaitlistReg.id ? { ...r, playerPhone: cleanedPhone, userPhone: cleanedPhone } : r
        )
      );
      setWaitlistPhoneSavedToast(true);
      setTimeout(() => setWaitlistPhoneSavedToast(false), 3000);
    } catch (err) {
      console.error('Failed to update waitlist contact number:', err);
      setWaitlistPhoneError('Failed to save contact number. Please try again.');
    } finally {
      setIsUpdatingWaitlistPhone(false);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!event || !user) return;
    if (!window.confirm('Are you sure you want to leave the waitlist?')) return;
    setIsSubmittingWaitlist(true);
    try {
      const userReg = registrations.find(
        (r) =>
          (r.status === 'waitlisted' || r.paymentStatus === 'waitlisted') &&
          ((r.playerEmail || '').toLowerCase() === user.email.toLowerCase() || (user.uid && r.playerUid === user.uid))
      );
      if (!userReg) return;

      if (isFirebaseConfigured && db) {
        try {
          await updateDoc(doc(db, 'openplay_registrations', userReg.id), { status: 'cancelled' });
        } catch (e) {
          console.warn('Firestore cancel waitlist error:', e);
        }
      }

      const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations') || '[]';
      try {
        const localRegs = JSON.parse(localRegsStr) as OpenPlayRegistration[];
        const updated = localRegs.map((r) => (r.id === userReg.id ? { ...r, status: 'cancelled' as const } : r));
        localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(updated));
      } catch (e) {}

      setRegistrations((prev) => prev.map((r) => (r.id === userReg.id ? { ...r, status: 'cancelled' as const } : r)));
      alert('You have left the waitlist.');
    } catch (err) {
      console.error('Failed to leave waitlist:', err);
      alert('Failed to leave waitlist. Please try again.');
    } finally {
      setIsSubmittingWaitlist(false);
    }
  };

  const handleProcessReceiptUpload = (file: File) => {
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
        setReceiptImage(compressedBase64);
      };
    };
    reader.readAsDataURL(file);
  };
  void handleProcessReceiptUpload;

  const handleSubmitRegistration = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!event || !user || isExpired) {
      if (isExpired) alert('This Open Play session has already concluded.');
      return;
    }

    const isFree = event.registrationFee <= 0;
    if (!isFree && !gcashRef.trim()) {
      alert('Please enter your GCash Reference Number.');
      return;
    }

    setSubmitting(true);
    const regId = 'reg-' + Date.now();
    const payload: OpenPlayRegistration = {
      id: regId,
      eventId: event.id,
      eventTitle: event.title,
      eventDate: event.eventDate,
      registrationFee: event.registrationFee,
      playerUid: user.uid || 'anon-' + Date.now(),
      playerName: user.name,
      playerEmail: user.email,
      playerPhone: playerPhone.trim(),
      playerCount: 1,
      guestCount: 0,
      guests: [],
      guestNames: [],
      gcashReferenceNumber: isFree ? 'FREE-ENTRY' : gcashRef.trim(),
      receiptImageUrl: receiptImage || undefined,
      paymentStatus: isFree ? 'paid' : 'pending_verification',
      status: isFree ? 'approved' : 'pending',
      createdAt: new Date().toISOString()
    };

    try {
      if (isFirebaseConfigured && db) {
        try {
          await setDoc(doc(db!, 'openplay_registrations', regId), payload);
        } catch (cloudErr) {
          console.warn('Firestore openplay registration save failed, persisting locally:', cloudErr);
        }
      }

      const localRegsStr = localStorage.getItem('picklepoint_openplay_registrations');
      const localRegs = localRegsStr ? JSON.parse(localRegsStr) : [];
      localRegs.push(payload);
      localStorage.setItem('picklepoint_openplay_registrations', JSON.stringify(localRegs));

      setRegistrations(prev => [...prev, payload]);
      setStep('success');
    } catch (err) {
      console.error('Failed to submit Open Play registration:', err);
      alert('Failed to submit registration: ' + (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };
  void handleSubmitRegistration;

  if (loading) {
    return (
      <div className="min-h-screen bg-dark-bg text-slate-100 flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 rounded-2xl bg-brand-lime/10 border border-brand-lime/20 flex items-center justify-center text-brand-lime mb-4">
          <Loader2 className="w-6 h-6 animate-spin text-brand-lime" />
        </div>
        <p className="text-sm font-bold text-slate-300 animate-pulse">Loading Open Play Details...</p>
      </div>
    );
  }

  const isDraft = event?.status === 'draft';
  const isOrganizerOrAdmin = user && (user.isAdmin || user.uid === event?.createdByUid);

  if (isDraft && !isOrganizerOrAdmin) {
    return (
      <div className="min-h-screen bg-dark-bg text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black text-white mb-2">Open Play Session is in Draft Mode</h2>
        <p className="text-slate-400 text-sm max-w-md mb-6 leading-relaxed">
          This Open Play event is currently saved in Draft mode by the organizer and is not yet open for public registrations.
        </p>
        <button
          onClick={onBack}
          className="px-6 py-3 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg"
        >
          Return to Home
        </button>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="min-h-screen bg-dark-bg text-slate-100 flex flex-col items-center justify-center p-6">
        <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mb-4">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Open Play Event Not Found</h2>
        <p className="text-slate-400 text-sm max-w-md text-center mb-6">
          The Open Play registration link you clicked may have expired or been removed by the organizer.
        </p>
        <button
          onClick={onBack}
          className="px-6 py-3 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-lg"
        >
          Return to Home
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark-bg text-slate-100 relative overflow-hidden pt-20 md:pt-24 pb-28 lg:pb-12 px-4 md:px-8">
      {/* Decorative background glows */}
      <div className="absolute top-[5%] left-[15%] w-[45%] h-[45%] bg-brand-lime/10 blur-[150px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-[5%] right-[15%] w-[45%] h-[45%] bg-brand-emerald/10 blur-[150px] rounded-full pointer-events-none"></div>

      {/* Lightbox for unified poster gallery, receipt or QR code */}
      {lightboxImage && (() => {
        const activeGalleryIdx = allPosters.findIndex((p) => p.url === lightboxImage);
        const isViewingGallery = activeGalleryIdx !== -1 && allPosters.length > 1;
        const activePosterMeta = activeGalleryIdx !== -1 ? allPosters[activeGalleryIdx] : null;

        return (
          <div
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 cursor-zoom-out animate-fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-5xl max-h-[85dvh] w-full rounded-2xl sm:rounded-3xl overflow-y-auto custom-scrollbar bg-slate-950 border border-slate-800 shadow-2xl p-3 sm:p-5 flex flex-col items-center cursor-default mx-auto my-auto"
            >
              <div className="sticky top-0 z-20 w-full flex items-center justify-between gap-2 pb-2">
                {activePosterMeta ? (
                  <span
                    className={`px-3 py-1 rounded-full border text-xs font-extrabold ${
                      activePosterMeta.isRule
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                        : 'bg-brand-lime/15 border-brand-lime/30 text-brand-lime'
                    }`}
                  >
                    {activePosterMeta.label}
                    {isViewingGallery ? ` (${activeGalleryIdx + 1} of ${allPosters.length})` : ''}
                  </span>
                ) : <span />}

                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="p-2.5 rounded-full bg-slate-900/90 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700 transition-colors shadow-lg cursor-pointer touch-manipulation"
                  title="Close Fullscreen View"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="relative w-full flex items-center justify-center">
                {isViewingGallery && (
                  <button
                    type="button"
                    onClick={() => setLightboxImage(allPosters[(activeGalleryIdx - 1 + allPosters.length) % allPosters.length].url)}
                    className="absolute left-2 z-20 p-2.5 rounded-full bg-slate-900/90 border border-slate-700 text-white hover:border-brand-lime cursor-pointer shadow-lg"
                    title="Previous Poster"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                <img
                  src={lightboxImage}
                  alt="Enlarged poster preview"
                  className="max-w-full max-h-[72dvh] h-auto object-contain rounded-2xl select-none mx-auto shadow-2xl my-auto"
                />

                {isViewingGallery && (
                  <button
                    type="button"
                    onClick={() => setLightboxImage(allPosters[(activeGalleryIdx + 1) % allPosters.length].url)}
                    className="absolute right-2 z-20 p-2.5 rounded-full bg-slate-900/90 border border-slate-700 text-white hover:border-brand-lime cursor-pointer shadow-lg"
                    title="Next Poster"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Event Rules & Guidelines Modal Alert */}
      {isRulesModalOpen && (
        <div
          onClick={() => setIsRulesModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full max-h-[85dvh] rounded-2xl sm:rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl p-4 sm:p-6 md:p-8 flex flex-col overflow-hidden text-left mx-auto my-auto"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 sm:pb-4 mb-3 sm:mb-4 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime flex items-center justify-center shrink-0">
                  <BookOpen className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-lg font-black text-white uppercase tracking-wider">Session Guide & Rules</h3>
                  <p className="text-[11px] sm:text-xs text-slate-400">Open Play overview, format & court guidelines</p>
                </div>
              </div>

              <button
                onClick={() => setIsRulesModalOpen(false)}
                className="p-2 rounded-full bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0 touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Scrollable Area */}
            <div className="overflow-y-auto custom-scrollbar space-y-4 sm:space-y-5 pr-1 text-xs text-slate-300 min-h-0 flex-1">
              {/* Rules & Guidelines Posters (Up to 3) */}
              {event.rulesPosterUrls && event.rulesPosterUrls.length > 0 && (
                <div className="space-y-2.5 p-3.5 sm:p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                  <h4 className="font-black text-xs uppercase tracking-wider flex items-center gap-2 text-amber-400">
                    <ShieldAlert className="w-4 h-4" /> Rules &amp; Guidelines Posters ({event.rulesPosterUrls.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {event.rulesPosterUrls.map((posterUrl, idx) => (
                      <button
                        key={`modal-rules-poster-${idx}`}
                        type="button"
                        onClick={() => setLightboxImage(posterUrl)}
                        className="group relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 aspect-[3/4] flex items-center justify-center cursor-zoom-in hover:border-amber-400 transition-all"
                      >
                        <img
                          src={posterUrl}
                          alt={`Rules & Guidelines Poster ${idx + 1}`}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-amber-300 text-[10px] font-black">
                          Rule {idx + 1}
                        </span>
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          <Maximize2 className="w-3 h-3 text-amber-400" /> Zoom
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Description Section */}
              <div className="space-y-2 p-3.5 sm:p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
                <h4 className="font-black text-white text-xs uppercase tracking-wider flex items-center gap-2 text-brand-lime">
                  <FileText className="w-4 h-4" /> Description & Overview
                </h4>
                <p className="whitespace-pre-line text-slate-300 leading-relaxed text-[11px] sm:text-xs">
                  {event.description || 'Welcome to this Open Play session! Grab your paddle, join the queue, meet fellow players, and enjoy quality games on court.'}
                </p>
              </div>

              {/* Play Format Section */}
              <div className="space-y-2.5 p-3.5 sm:p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20">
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
              <div className="space-y-2 p-3.5 sm:p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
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
            <div className="pt-3 sm:pt-4 mt-3 sm:mt-4 border-t border-slate-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsRulesModalOpen(false)}
                className="w-full sm:w-auto px-6 py-3 min-h-[44px] rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all cursor-pointer shadow-md flex items-center justify-center touch-manipulation active:scale-[0.98]"
              >
                Got It, Close Guide
              </button>
            </div>
          </div>
        </div>
      )}


      <div className="w-full max-w-7xl mx-auto relative z-10 space-y-6">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white transition-colors cursor-pointer group uppercase tracking-wider min-h-[40px] touch-manipulation"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>Back to App</span>
          </button>

          <button
            type="button"
            onClick={handleShareEvent}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer min-h-[40px] touch-manipulation active:scale-[0.98] ${
              copiedShareUrl
                ? 'bg-brand-lime/20 border-brand-lime text-brand-lime shadow-sm shadow-brand-lime/20'
                : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            {copiedShareUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-brand-lime" />
                <span className="text-brand-lime font-black">Link Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Share Event</span>
              </>
            )}
          </button>
        </div>

        {/* Admin Draft Preview Notice Banner */}
        {isDraft && isOrganizerOrAdmin && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center justify-between gap-4 animate-fade-in shadow-lg">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
              <span>
                <strong>Admin Preview Mode:</strong> This event is currently saved in <span className="underline uppercase font-extrabold">Draft Mode</span> and is hidden from public players. Switch to <strong>Live / Published</strong> in Admin Dashboard to accept bookings.
              </span>
            </div>
          </div>
        )}

        {/* MAIN 2-COLUMN GRID (Responsive: Header & Info on top for mobile, Poster gallery below it; Desktop: 2-column side-by-side) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 text-left items-start">
          {/* POSTER GALLERY: Order 2 on mobile (below header), Order 1 on Desktop (sticky left column) */}
          <div className="order-2 lg:order-1 lg:col-span-4 space-y-3 lg:sticky lg:top-6">
            {(() => {
              const safeIdx = allPosters.length > 0 ? Math.min(activePosterIdx, allPosters.length - 1) : 0;
              const currentPoster = allPosters[safeIdx] || null;
              const hasMultiple = allPosters.length > 1;

              return (
                <>
                  <div
                    onClick={() => currentPoster && setLightboxImage(currentPoster.url)}
                    className={`w-full aspect-[16/10] sm:aspect-[4/3] lg:aspect-[3/4] rounded-2xl sm:rounded-3xl bg-slate-950 border border-slate-800 overflow-hidden relative shadow-2xl group ${
                      currentPoster ? 'cursor-zoom-in' : ''
                    }`}
                  >
                    {currentPoster ? (
                      <>
                        <img
                          src={currentPoster.url}
                          alt={`${event.title} - ${currentPoster.label}`}
                          className={`w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                            currentPoster.isRule ? 'object-contain bg-slate-950' : 'object-cover'
                          }`}
                        />

                        {/* Top label & slide counter */}
                        {hasMultiple && (
                          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none z-10">
                            <span
                              className={`px-2.5 py-1 rounded-full backdrop-blur-md border text-[10px] font-black uppercase tracking-wider shadow ${
                                currentPoster.isRule
                                  ? 'bg-slate-950/85 border-amber-500/40 text-amber-300'
                                  : 'bg-slate-950/85 border-brand-lime/40 text-brand-lime'
                              }`}
                            >
                              {currentPoster.label}
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-slate-950/85 backdrop-blur-md border border-slate-700 text-slate-200 text-[10px] font-mono font-bold shadow">
                              {safeIdx + 1} / {allPosters.length}
                            </span>
                          </div>
                        )}

                        {/* Prev / Next Carousel Buttons */}
                        {hasMultiple && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePosterIdx((prev) => (prev - 1 + allPosters.length) % allPosters.length);
                              }}
                              className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-slate-950/80 border border-slate-700 text-white hover:border-brand-lime hover:text-brand-lime transition-all cursor-pointer shadow-lg"
                              title="Previous Poster"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePosterIdx((prev) => (prev + 1) % allPosters.length);
                              }}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-slate-950/80 border border-slate-700 text-white hover:border-brand-lime hover:text-brand-lime transition-all cursor-pointer shadow-lg"
                              title="Next Poster"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                          <span className="px-3 py-1.5 rounded-xl bg-slate-950/90 border border-brand-lime/50 text-brand-lime text-xs font-bold shadow-lg flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5" /> Tap for Fullscreen
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-900 via-slate-950 to-dark-bg">
                        <Trophy className="w-16 h-16 text-brand-lime/40 mb-3" />
                        <span className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">Pickleball Open Play</span>
                      </div>
                    )}
                  </div>

                  {/* Unified Thumbnail Switcher Strip (shown when >= 2 posters) */}
                  {hasMultiple && (
                    <div className="grid grid-cols-4 gap-2">
                      {allPosters.map((poster, idx) => {
                        const isSelected = idx === safeIdx;
                        return (
                          <button
                            key={`thumb-${idx}`}
                            type="button"
                            onClick={() => setActivePosterIdx(idx)}
                            className={`relative aspect-[3/4] rounded-xl overflow-hidden border transition-all cursor-pointer bg-slate-950 ${
                              isSelected
                                ? poster.isRule
                                  ? 'border-amber-400 ring-2 ring-amber-400/40 scale-[1.02]'
                                  : 'border-brand-lime ring-2 ring-brand-lime/40 scale-[1.02]'
                                : 'border-slate-800 opacity-65 hover:opacity-100 hover:border-slate-600'
                            }`}
                            title={poster.label}
                          >
                            <img
                              src={poster.url}
                              alt={poster.label}
                              className={`w-full h-full ${poster.isRule ? 'object-contain' : 'object-cover'}`}
                            />
                            <span
                              className={`absolute bottom-1 left-1 right-1 text-[9px] font-black uppercase text-center rounded py-0.5 truncate px-1 ${
                                poster.isRule
                                  ? 'bg-slate-950/90 text-amber-300'
                                  : 'bg-slate-950/90 text-brand-lime'
                              }`}
                            >
                              {poster.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* RIGHT COLUMN: Stacked Event Info, House Rules, & Roster Hub (Order 1 on mobile, Order 2 on Desktop) */}
          <div className="order-1 lg:order-2 lg:col-span-8 space-y-6">
            {/* 1. Header & Event Info Box */}
            <div className="glass-panel bg-gradient-to-br from-slate-900 via-slate-950 to-dark-bg border border-slate-800/80 rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-8 shadow-2xl relative overflow-hidden text-left space-y-5 sm:space-y-6">
              <div className="absolute top-0 right-0 w-96 h-96 bg-brand-lime/5 rounded-full blur-3xl pointer-events-none" />
              <div className="relative z-10 space-y-5 sm:space-y-6">
                {/* Header Top Row: Event Status Badges & Organizer Pill */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-extrabold uppercase tracking-widest">
                    <div className="flex items-center gap-1.5 text-brand-lime">
                      <Trophy className="w-4 h-4" /> Open Play Event
                    </div>

                    {event.isDupr && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                        ⚡ DUPR RATED
                      </span>
                    )}

                    {event.status === 'draft' ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                        <EyeOff className="w-3 h-3 text-amber-400" /> Draft (Hidden)
                      </span>
                    ) : isExpired || event.status === 'expired' ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-800/80 border border-slate-700 text-slate-400 text-[10px] font-black uppercase tracking-wider">
                        ⏰ Expired / Concluded
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-lime/20 border border-brand-lime/40 text-brand-lime text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                        <Globe className="w-3 h-3 text-brand-lime" /> Live (Published)
                      </span>
                    )}

                    {isVerifiedJoining && (
                      <span className="px-3 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md shadow-emerald-500/10 animate-fade-in">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>JOINING</span>
                      </span>
                    )}

                    {isPendingJoining && (
                      <span className="px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md shadow-amber-500/10 animate-fade-in">
                        <Clock className="w-3 h-3 text-amber-400" />
                        <span>JOINING (PENDING VERIFICATION)</span>
                      </span>
                    )}
                  </div>

                  {/* Host Venue Pill */}
                  {displayCompanyName && (
                    <div className="flex items-center gap-2 py-1.5 px-3.5 rounded-full bg-slate-900/90 border border-slate-800 text-xs shadow-sm">
                      {displayCompanyLogo ? (
                        <img src={displayCompanyLogo} alt={displayCompanyName} className="w-5 h-5 rounded-full object-cover border border-brand-lime/40 flex-shrink-0" />
                      ) : (
                        <Building2 className="w-3.5 h-3.5 text-brand-lime flex-shrink-0" />
                      )}
                      <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Hosted by</span>
                      <span className="text-xs font-black text-white">{displayCompanyName}</span>
                    </div>
                  )}
                </div>

                {/* Title & Fee / Spots Row */}
                <div className="space-y-3">
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight tracking-tight">
                    {event.title}
                  </h1>

                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Registration Fee</div>
                      <div className="text-xl sm:text-2xl font-black text-brand-lime font-sans mt-0.5">
                        {event.registrationFee > 0 ? `₱${event.registrationFee}` : 'FREE ENTRY'}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Session Capacity</div>
                      <div className="text-xs font-black text-white flex items-center gap-1.5 justify-end mt-0.5">
                        <Users className="w-3.5 h-3.5 text-brand-lime" />
                        <span className={isFull ? 'text-red-400 font-extrabold' : 'text-slate-200'}>
                          {activeRegistrationsCount} / {event.maxParticipants} Registered
                        </span>
                      </div>
                      <div className="text-[11px] font-extrabold mt-0.5">
                        {isFull ? (
                          <span className="text-red-400 uppercase tracking-wider">Full / Waitlist Only</span>
                        ) : (
                          <span className="text-brand-lime">{availableSlots} {availableSlots === 1 ? 'slot' : 'slots'} remaining</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Prominent Full-Width Book Now / Join Waitlist Action Button */}
                  {!isAlreadyRegistered && (
                    <button
                      type="button"
                      onClick={isFull ? scrollToWaitlistSection : () => handleProceedToCheckout(false)}
                      disabled={isExpired || (isFull && isAlreadyWaitlisted)}
                      className={`w-full sm:w-auto px-7 py-3.5 min-h-[48px] rounded-2xl font-black text-xs md:text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2.5 shadow-xl hover:scale-[1.01] active:scale-[0.98] cursor-pointer shrink-0 touch-manipulation ${
                        isExpired
                          ? 'bg-red-500/10 border border-red-500/30 text-red-400 cursor-not-allowed opacity-80'
                          : isFull
                          ? isAlreadyWaitlisted
                            ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400 cursor-not-allowed opacity-80'
                            : 'bg-amber-400 text-dark-bg hover:bg-amber-300 shadow-amber-400/20'
                          : 'bg-brand-lime text-dark-bg hover:bg-[#a6e224] shadow-brand-lime/20'
                      }`}
                    >
                      {isExpired ? (
                        <Sparkles className="w-4.5 h-4.5 text-red-400" />
                      ) : isFull ? (
                        <Clock className={`w-4.5 h-4.5 ${isAlreadyWaitlisted ? 'text-amber-400' : 'text-dark-bg'}`} />
                      ) : (
                        <Sparkles className="w-4.5 h-4.5 text-dark-bg" />
                      )}
                      <span>
                        {isExpired
                          ? 'Session Concluded'
                          : isFull
                          ? isAlreadyWaitlisted
                            ? `Waitlist #${userWaitlistPosition}`
                            : 'Join Waitlist'
                          : `Book Now (${event.registrationFee > 0 ? `₱${event.registrationFee}` : 'Free'})`}
                      </span>
                    </button>
                  )}

                  {/* Ergonomic Quick Action Buttons Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full pt-1">
                    <button
                      type="button"
                      onClick={handleOpenGoogleMaps}
                      title="Open location in Google Maps"
                      className="w-full px-3 sm:px-4 py-2.5 min-h-[44px] rounded-xl border border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-400 font-extrabold text-[11px] sm:text-xs uppercase tracking-wider transition-all cursor-pointer shadow-sm inline-flex items-center justify-center gap-1.5 touch-manipulation active:scale-[0.98]"
                    >
                      <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">Location Map</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsRulesModalOpen(true)}
                      className="w-full px-3 sm:px-4 py-2.5 min-h-[44px] rounded-xl border border-brand-lime/50 bg-brand-lime/5 hover:bg-brand-lime/15 text-brand-lime font-extrabold text-[11px] sm:text-xs uppercase tracking-wider transition-all cursor-pointer shadow-sm inline-flex items-center justify-center gap-1.5 touch-manipulation active:scale-[0.98]"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      <span className="truncate">Rules & Format</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleShareEvent}
                      className="col-span-2 sm:col-span-1 w-full px-3 sm:px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200 font-extrabold text-[11px] sm:text-xs uppercase tracking-wider transition-all cursor-pointer shadow-sm inline-flex items-center justify-center gap-1.5 touch-manipulation active:scale-[0.98]"
                    >
                      {copiedShareUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                          <span className="text-brand-lime truncate">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">Share Event</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Organized Key Info Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-y-5 gap-x-8 pt-2 text-left">
                  {/* 1. DATE & SCHEDULE */}
                  <div className="border-l-2 border-brand-lime pl-4 space-y-1">
                    <div className="flex items-center gap-2 text-slate-400">
                      <Calendar className="w-4 h-4 text-brand-lime shrink-0" />
                      <span className="text-[10px] font-extrabold uppercase tracking-wider">DATE & SCHEDULE</span>
                    </div>
                    <div className="text-sm sm:text-base font-extrabold text-white leading-tight">
                      {getFormattedEventDate(event.eventDate)}
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold text-brand-lime">
                      {formatTime12h(event.startTime)} - {formatTime12h(event.endTime)}
                    </div>
                  </div>

                  {/* 2. VENUE LOCATION */}
                  <div className="border-l-2 border-emerald-500 pl-4 space-y-1">
                    <div className="flex items-center gap-2 text-slate-400">
                      <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-[10px] font-extrabold uppercase tracking-wider">VENUE LOCATION</span>
                    </div>
                    <div className="text-xs sm:text-sm font-medium text-slate-200 leading-snug break-words">
                      {associatedCourt ? (
                        [associatedCourt.name, associatedCourt.location, associatedCourt.barangay, associatedCourt.municipality, associatedCourt.province].filter(Boolean).join(', ')
                      ) : (
                        event.location || 'Venue Location'
                      )}
                    </div>
                  </div>

                  {/* 3. ASSIGNED COURTS */}
                  <div className="border-l-2 border-brand-lime pl-4 space-y-1">
                    <div className="flex items-center gap-2 text-slate-400">
                      <Building2 className="w-4 h-4 text-brand-lime shrink-0" />
                      <span className="text-[10px] font-extrabold uppercase tracking-wider">ASSIGNED COURTS</span>
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold text-white">
                      {event.courtNames && event.courtNames.length > 0 ? (
                        `${event.courtNames.length} ${event.courtNames.length === 1 ? 'Court' : 'Courts'}: ${event.courtNames.join(', ')}`
                      ) : (
                        'Venue Facility Courts'
                      )}
                    </div>
                  </div>

                  {/* 4. CAPACITY & SKILL LEVEL */}
                  <div className="border-l-2 border-blue-500 pl-4 space-y-1">
                    <div className="flex items-center gap-2 text-slate-400">
                      <Users className="w-4 h-4 text-blue-400 shrink-0" />
                      <span className="text-[10px] font-extrabold uppercase tracking-wider">CAPACITY & SKILL LEVEL</span>
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold text-white">
                      {event.maxParticipants} Max Players • {event.category || 'All Skill Levels'}
                    </div>
                  </div>
                </div>

                {/* Animated Capacity Progress Bar */}
                <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2 shadow-lg">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-400 uppercase tracking-wider">Capacity Fill Rate</span>
                    <span className="text-slate-300 font-mono">{fillPercentage}% Full</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-950 border border-slate-800 overflow-hidden flex">
                    <div
                      style={{ width: `${fillPercentage}%` }}
                      className={`h-full transition-all duration-500 ${
                        isFull ? 'bg-red-500' : fillPercentage > 80 ? 'bg-amber-400' : 'bg-brand-lime'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. User Status Banner */}
            {isExpired && (
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-left flex items-center gap-3.5 animate-fade-in">
                <AlertCircle className="w-6 h-6 flex-shrink-0 text-amber-400" />
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider">This Open Play Session Has Concluded</h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    This session on <strong className="text-white">{event.eventDate}</strong> has already taken place and is no longer accepting new player registrations.
                  </p>
                </div>
              </div>
            )}

            {!isExpired && event.status === 'active' && isAlreadyRegistered && user && (
              <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl shadow-emerald-500/5 animate-fade-in">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0 shadow ring-2 ring-emerald-500/20">
                    <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs font-black uppercase tracking-wider text-emerald-300">
                        {isVerifiedJoining ? "You're In! Spot Confirmed" : "Registration Received"}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        isVerifiedJoining
                          ? 'bg-emerald-400 text-dark-bg'
                          : 'bg-amber-400 text-dark-bg'
                      }`}>
                        {isVerifiedJoining ? '🟢 JOINING' : '⏳ PENDING VERIFICATION'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {isVerifiedJoining
                        ? `Your spot for ${event.title} is verified and confirmed. See you on court!`
                        : 'Your registration is submitted and pending host payment verification.'}
                    </p>
                  </div>
                </div>

                {!isDuprEvent && (
                  <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => handleProceedToCheckout(true)}
                      disabled={isExpired || isFull}
                      className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-extrabold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 border ${
                        isExpired || isFull
                          ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                          : 'bg-emerald-500 text-dark-bg border-emerald-400 hover:bg-emerald-400 shadow-md cursor-pointer'
                      }`}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>+ Add Guest</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {event.status === 'active' && !isAlreadyRegistered && isFull && isAlreadyWaitlisted && (
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg animate-fade-in">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">You are on the Waiting List!</h3>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-400 text-dark-bg">
                        Position #{userWaitlistPosition}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      You are #{userWaitlistPosition} in line out of {waitlistedRegistrations.length} waitlisted players. We will notify you if a spot opens up!
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLeaveWaitlist}
                  disabled={isSubmittingWaitlist}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 border border-amber-500/40 text-amber-300 hover:text-white text-xs font-extrabold uppercase tracking-wider hover:bg-amber-500/20 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                >
                  {isSubmittingWaitlist ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                  <span>Leave Waitlist</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 3. Roster & Live Chat Hub - Full Width Unboxed Section */}
        <div className="w-full pt-8 mt-8 border-t border-slate-800/80 space-y-6">
          {/* BOTTOM ROSTER & EVENT HUB (PARTICIPANTS, WAITING LIST, & SESSION CHAT) */}
          {(() => {
            interface ParticipantCard {
              id: string;
              name: string;
              type: 'primary' | 'guest';
              photoUrl?: string;
              hostName?: string;
              guestIndex?: number;
              isApproved: boolean;
              dateStr: string;
              registrationId: string;
              phone?: string;
              playerEmail?: string;
              playerUid?: string;
            }

            const allAttendees: ParticipantCard[] = [];
            activeRegistrations.forEach((reg) => {
              const isPendingReg = reg.status === 'pending' || reg.paymentStatus === 'pending_verification';
              const isApproved = !isPendingReg && (reg.status === 'approved' || reg.paymentStatus === 'paid');
              const primaryName = reg.playerName || 'Player';
              const primaryPhoto =
                (reg as any).photoUrl ||
                (reg as any).playerPhotoUrl ||
                (reg as any).avatarUrl ||
                (reg as any).userPhotoUrl;
              const dateStr = reg.createdAt ? reg.createdAt.split('T')[0] : 'Registered';

              const isAddGuestOnly = (reg as any).isAddGuestOnly === true;
              if (!isAddGuestOnly) {
                allAttendees.push({
                  id: `${reg.id}-primary`,
                  name: primaryName,
                  type: 'primary',
                  photoUrl: primaryPhoto,
                  isApproved,
                  dateStr,
                  registrationId: reg.id,
                });
              }

              const spots = reg.playerCount || 1;
              const numGuests = isAddGuestOnly
                ? Math.max(reg.guests?.length || 0, reg.guestNames?.length || 0, spots || 1)
                : Math.max(reg.guests?.length || 0, reg.guestNames?.length || 0, spots > 1 ? spots - 1 : 0);
              const hostName = (reg as any).primaryPlayerName || primaryName;

              for (let gIdx = 0; gIdx < numGuests; gIdx++) {
                const gName =
                  reg.guests?.[gIdx]?.name || reg.guestNames?.[gIdx] || `Guest #${gIdx + 1} (${hostName})`;
                const gPhoto = (reg.guests?.[gIdx] as any)?.photoUrl;
                allAttendees.push({
                  id: `${reg.id}-guest-${gIdx}`,
                  name: gName,
                  type: 'guest',
                  photoUrl: gPhoto,
                  hostName: hostName,
                  guestIndex: gIdx + 1,
                  isApproved,
                  dateStr,
                  registrationId: reg.id,
                });
              }
            });

            const maxParticipants = event?.maxParticipants || 16;
            const participants = allAttendees.slice(0, maxParticipants);

            // Construct waitlist: explicit waitlisted registrations + overflow attendees
            const explicitWaitlist: ParticipantCard[] = waitlistedRegistrations.map((reg) => ({
              id: `${reg.id}-waitlist`,
              name: reg.playerName || reg.userName || 'Player',
              type: 'primary',
              photoUrl: (reg as any).photoUrl || (reg as any).playerPhotoUrl || (reg as any).avatarUrl,
              isApproved: false,
              dateStr: reg.createdAt ? reg.createdAt.split('T')[0] : 'Waitlisted',
              registrationId: reg.id,
              phone: reg.playerPhone || reg.userPhone || '',
              playerEmail: reg.playerEmail || reg.userEmail || '',
              playerUid: reg.playerUid || reg.userId || '',
            }));
            const overflowWaitlist = allAttendees.slice(maxParticipants);

            // Deduplicate waitlist entries by registration ID or name
            const seenWaitlistIds = new Set<string>();
            const waitlist: ParticipantCard[] = [];
            [...explicitWaitlist, ...overflowWaitlist].forEach((item) => {
              const dedupeKey = item.registrationId || item.id || item.name.toLowerCase().trim();
              if (!seenWaitlistIds.has(dedupeKey)) {
                seenWaitlistIds.add(dedupeKey);
                waitlist.push(item);
              }
            });

            const filteredParticipants = participants.filter((p) =>
              p.name.toLowerCase().includes(rosterSearch.toLowerCase())
            );
            const filteredWaitlist = waitlist.filter((p) =>
              p.name.toLowerCase().includes(rosterSearch.toLowerCase())
            );

            const filteredMatches = eventMatches.filter((m) => {
              if (!rosterSearch.trim()) return true;
              const q = rosterSearch.toLowerCase().trim();
              const redNames = m.teamRed?.players?.map((p) => p.name.toLowerCase()).join(' ') || '';
              const blueNames = m.teamBlue?.players?.map((p) => p.name.toLowerCase()).join(' ') || '';
              const court = (m.courtName || '').toLowerCase();
              return redNames.includes(q) || blueNames.includes(q) || court.includes(q);
            });

            const matchesByRound = (() => {
              const roundsMap = new Map<number, OpenPlayMatch[]>();
              filteredMatches.forEach((m) => {
                const list = roundsMap.get(m.round) || [];
                list.push(m);
                roundsMap.set(m.round, list);
              });
              return Array.from(roundsMap.entries()).sort((a, b) => b[0] - a[0]);
            })();

            const confirmedCount = participants.filter((p) => p.isApproved).length;
            const pendingCount = participants.filter((p) => !p.isApproved).length;

            return (
              <div className="text-left">
                {/* Tab Navigation Header & Search Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6 border-b border-slate-800 pb-4">
                  {/* Scrollable Tab Switcher */}
                  <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar scroll-smooth pb-1 sm:pb-0 w-full sm:w-auto flex-nowrap">
                    <button
                      type="button"
                      onClick={() => setRosterTab('participants')}
                      className={`px-3 sm:px-4 py-2.5 min-h-[42px] rounded-xl font-extrabold text-[11px] sm:text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer border shrink-0 touch-manipulation active:scale-[0.98] ${
                        rosterTab === 'participants'
                          ? 'bg-brand-lime text-dark-bg border-brand-lime/40 shadow-lg shadow-brand-lime/10'
                          : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>Participants</span>
                      <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black shrink-0 ${
                        rosterTab === 'participants' ? 'bg-dark-bg/20 text-dark-bg' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {participants.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRosterTab('matches')}
                      className={`px-3 sm:px-4 py-2.5 min-h-[42px] rounded-xl font-extrabold text-[11px] sm:text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer border shrink-0 touch-manipulation active:scale-[0.98] ${
                        rosterTab === 'matches'
                          ? 'bg-gradient-to-r from-amber-400 to-lime-400 text-dark-bg border-amber-400/40 shadow-lg shadow-amber-400/10'
                          : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>Matches</span>
                      <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black shrink-0 ${
                        rosterTab === 'matches' ? 'bg-dark-bg/20 text-dark-bg' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {eventMatches.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRosterTab('waitlist')}
                      className={`px-3 sm:px-4 py-2.5 min-h-[42px] rounded-xl font-extrabold text-[11px] sm:text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer border shrink-0 touch-manipulation active:scale-[0.98] ${
                        rosterTab === 'waitlist'
                          ? 'bg-amber-400 text-dark-bg border-amber-400/40 shadow-lg shadow-amber-400/10'
                          : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <Hourglass className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>Waitlist</span>
                      <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black shrink-0 ${
                        rosterTab === 'waitlist' ? 'bg-dark-bg/20 text-dark-bg' : 'bg-slate-800 text-slate-300'
                      }`}>
                        {waitlist.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRosterTab('chat')}
                      className={`px-3 sm:px-4 py-2.5 min-h-[42px] rounded-xl font-extrabold text-[11px] sm:text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer border shrink-0 touch-manipulation active:scale-[0.98] ${
                        rosterTab === 'chat'
                          ? 'bg-purple-500 text-white border-purple-500/40 shadow-lg shadow-purple-500/20'
                          : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>Chat</span>
                      <span className={`px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black shrink-0 ${
                        rosterTab === 'chat' ? 'bg-white/20 text-white' : 'bg-slate-800 text-purple-300'
                      }`}>
                        {chatMessages.length}
                      </span>
                    </button>
                  </div>

                  {/* Search Bar for Roster Tabs & Matches */}
                  {(rosterTab === 'participants' || rosterTab === 'waitlist' || rosterTab === 'matches') && (
                    <div className="relative w-full sm:w-64 shrink-0">
                      <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        placeholder={rosterTab === 'matches' ? 'Search match or player...' : 'Search roster...'}
                        value={rosterSearch}
                        onChange={(e) => setRosterSearch(e.target.value)}
                        className="w-full min-h-[42px] bg-slate-950 border border-slate-800 focus:border-brand-lime/50 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition-colors"
                      />
                      {rosterSearch && (
                        <button
                          type="button"
                          onClick={() => setRosterSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* TAB 1: PARTICIPANTS */}
                {rosterTab === 'participants' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-end text-xs text-slate-400 mb-2">
                      <span className="font-semibold text-slate-400">
                        {confirmedCount} Confirmed • {pendingCount} Pending Review
                      </span>
                    </div>

                    {filteredParticipants.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {filteredParticipants.map((p) => (
                          <div
                            key={p.id}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs transition-all ${
                              p.type === 'guest'
                                ? 'bg-purple-950/20 border-purple-900/40 hover:border-purple-800/60'
                                : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-full border border-slate-700/80 bg-slate-900 overflow-hidden flex-shrink-0 shadow-md ring-2 ring-slate-800/60">
                                <img
                                  src={p.photoUrl || `https://robohash.org/${encodeURIComponent(p.name)}?set=set4`}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=b5f529&color=0f172a&bold=true`;
                                  }}
                                />
                              </div>
                              <div className="truncate min-w-0">
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="font-bold text-white truncate">{p.name}</span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase flex-shrink-0 ${
                                      p.type === 'guest'
                                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                        : 'bg-brand-lime/10 text-brand-lime border border-brand-lime/30'
                                    }`}
                                  >
                                    {p.type === 'guest' ? 'Guest' : 'Player'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider flex-shrink-0 ${
                                p.isApproved
                                  ? 'bg-brand-lime/10 border border-brand-lime/30 text-brand-lime'
                                  : 'bg-amber-500/10 border border-amber-500/30 text-amber-300'
                              }`}
                            >
                              {p.isApproved ? 'Confirmed' : 'Pending'}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-8 rounded-2xl bg-slate-900/40 border border-slate-800 text-center text-slate-400 text-xs">
                        No participants match your search criteria.
                      </div>
                    )}
                  </div>
                )}

                {/* TAB: MATCHES / GAME SCHEDULE */}
                {rosterTab === 'matches' && (
                  <div className="space-y-6">
                    {matchesByRound.length > 0 ? (
                      matchesByRound.map(([roundNum, roundMatches]) => {
                        const roundTitle = event.roundTitles?.[roundNum] || `Round ${roundNum}`;
                        return (
                          <div key={roundNum} className="space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-brand-lime" />
                                <h4 className="text-sm font-extrabold text-white tracking-wide">{roundTitle}</h4>
                              </div>
                              <span className="text-[11px] font-mono text-slate-400 font-semibold">
                                {roundMatches.length} {roundMatches.length === 1 ? 'Match' : 'Matches'}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {roundMatches.map((m) => {
                                const isCompleted = m.status === 'completed';
                                const isLive = m.status === 'in_progress';
                                const redWon = isCompleted && m.winner === 'red';
                                const blueWon = isCompleted && m.winner === 'blue';

                                return (
                                  <div
                                    key={m.id}
                                    className={`p-4 rounded-2xl border transition-all ${
                                      isLive
                                        ? 'bg-slate-900/90 border-amber-500/50 shadow-lg shadow-amber-500/5'
                                        : isCompleted
                                        ? 'bg-slate-900/60 border-slate-800/90'
                                        : 'bg-slate-900/40 border-slate-800/60'
                                    }`}
                                  >
                                    {/* Match Header */}
                                    <div className="flex items-center justify-between gap-2 mb-3 pb-2.5 border-b border-slate-800/60">
                                      <div className="flex items-center gap-2">
                                        <span className="px-2.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-black text-brand-lime uppercase tracking-wider">
                                          {m.courtName}
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-semibold">
                                          {m.targetPoints} Pts • {m.gameType === 'singles' ? 'Singles' : 'Doubles'}
                                        </span>
                                      </div>
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                          isLive
                                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                                            : isCompleted
                                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                                        }`}
                                      >
                                        {isLive ? '● Live' : isCompleted ? 'Completed' : 'Scheduled'}
                                      </span>
                                    </div>

                                    {/* Teams Comparison Grid */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      {/* Team Red */}
                                      <div
                                        className={`p-3 rounded-xl border flex flex-col justify-between transition-all ${
                                          redWon
                                            ? 'bg-emerald-950/20 border-emerald-500/40 ring-1 ring-emerald-500/30'
                                            : 'bg-slate-950/50 border-rose-900/30'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                          <span className="text-[10px] font-black uppercase tracking-wider text-rose-400 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                                            Team 1
                                          </span>
                                          {(isCompleted || isLive) && (
                                            <span className="text-base font-black font-mono text-white">
                                              {m.teamRed?.score ?? 0}
                                            </span>
                                          )}
                                        </div>
                                        <div className="space-y-1.5">
                                          {(m.teamRed?.players || []).map((p) => (
                                            <div key={p.id} className="flex items-center justify-between gap-2">
                                              <span className="text-xs font-bold text-white truncate">{p.name}</span>
                                              {(p.duprRating || p.adminDuprRating) && (
                                                <DuprRatingBadge rating={p.adminDuprRating || p.duprRating} />
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      </div>

                                      {/* Team Blue */}
                                      <div
                                        className={`p-3 rounded-xl border flex flex-col justify-between transition-all ${
                                          blueWon
                                            ? 'bg-emerald-950/20 border-emerald-500/40 ring-1 ring-emerald-500/30'
                                            : 'bg-slate-950/50 border-sky-900/30'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                          <span className="text-[10px] font-black uppercase tracking-wider text-sky-400 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                                            Team 2
                                          </span>
                                          {(isCompleted || isLive) && (
                                            <span className="text-base font-black font-mono text-white">
                                              {m.teamBlue?.score ?? 0}
                                            </span>
                                          )}
                                        </div>
                                        <div className="space-y-1.5">
                                          {(m.teamBlue?.players || []).map((p) => (
                                            <div key={p.id} className="flex items-center justify-between gap-2">
                                              <span className="text-xs font-bold text-white truncate">{p.name}</span>
                                              {(p.duprRating || p.adminDuprRating) && (
                                                <DuprRatingBadge rating={p.adminDuprRating || p.duprRating} />
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-10 rounded-2xl bg-slate-900/40 border border-slate-800 text-center space-y-2">
                        <Trophy className="w-8 h-8 text-slate-600 mx-auto" />
                        <h4 className="text-sm font-bold text-white">No Matches Scheduled Yet</h4>
                        <p className="text-xs text-slate-400 max-w-sm mx-auto">
                          Matches will automatically appear here once scheduled by the venue director or tournament organizer.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: WAITING LIST */}
                {rosterTab === 'waitlist' && (() => {
                  const isViewerAdminOrHost = Boolean(
                    user &&
                      (user.isAdmin ||
                        user.role === 'super_admin' ||
                        user.role === 'client_admin' ||
                        user.role === 'manager' ||
                        user.role === 'editor' ||
                        (event &&
                          (event.createdByUid === user.uid ||
                            (event.createdByEmail || '').toLowerCase() === (user.email || '').toLowerCase())))
                  );

                  return (
                    <div ref={waitlistSectionRef} className="space-y-5">
                      {/* Action Panel: Auth Gate + Contact Number Field */}
                      {!isExpired && event && event.status === 'active' && !isAlreadyRegistered && (
                        <>
                          {!user ? (
                            <div className="p-5 sm:p-6 rounded-2xl bg-slate-900/90 border border-amber-500/30 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-left animate-fade-in">
                              <div className="flex items-start gap-3.5">
                                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 shadow">
                                  <Lock className="w-5 h-5" />
                                </div>
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="text-sm font-black text-white uppercase tracking-wider">
                                      Account Required to Join Waiting List
                                    </h4>
                                    <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-extrabold uppercase tracking-wider">
                                      Login / Register
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                                    You must be signed in to a registered player account and provide your contact number before joining the waiting list so the organizer can notify you immediately if a slot opens up.
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => navigateToAuthForWaitlist('login')}
                                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-dark-bg font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-amber-400/15 active:scale-[0.98]"
                                >
                                  <LogIn className="w-4 h-4" />
                                  <span>Log In</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => navigateToAuthForWaitlist('register')}
                                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-[0.98]"
                                >
                                  <UserPlus className="w-4 h-4 text-brand-lime" />
                                  <span>Register Account</span>
                                </button>
                              </div>
                            </div>
                          ) : !isAlreadyWaitlisted ? (
                            <form
                              onSubmit={handleJoinWaitlist}
                              className="p-5 sm:p-6 rounded-2xl bg-slate-900/90 border border-amber-500/30 shadow-xl space-y-4 text-left animate-fade-in"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                                    <Hourglass className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <h4 className="text-sm font-black text-white uppercase tracking-wider">
                                      Join Waiting List
                                    </h4>
                                    <p className="text-xs text-slate-400">
                                      Signed in as <strong className="text-white">{user.name || 'Player'}</strong> ({user.email})
                                    </p>
                                  </div>
                                </div>

                                {!isFull && (
                                  <span className="px-2.5 py-1 rounded-full bg-brand-lime/10 border border-brand-lime/30 text-brand-lime text-[10px] font-extrabold uppercase tracking-wider self-start sm:self-auto">
                                    {availableSlots} {availableSlots === 1 ? 'Slot' : 'Slots'} Currently Open
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                <div className="md:col-span-8 space-y-1.5">
                                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                                    Contact Number <span className="text-red-400">*</span>
                                  </label>
                                  <div className="relative">
                                    <Phone className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                      ref={waitlistPhoneInputRef}
                                      type="tel"
                                      required
                                      value={waitlistPhone}
                                      onChange={(e) => {
                                        setWaitlistPhone(e.target.value);
                                        if (waitlistPhoneError) setWaitlistPhoneError(null);
                                      }}
                                      placeholder="e.g. 0917 123 4567"
                                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700/80 rounded-xl text-xs sm:text-sm font-mono font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                                    />
                                  </div>
                                  <p className="text-[11px] text-slate-400">
                                    Required so the event host can SMS or call you when a spot opens.
                                  </p>
                                </div>

                                <div className="md:col-span-4">
                                  <button
                                    type="submit"
                                    disabled={isSubmittingWaitlist}
                                    className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-dark-bg font-black text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-amber-400/20 active:scale-[0.98]"
                                  >
                                    {isSubmittingWaitlist ? (
                                      <>
                                        <Loader2 className="w-4 h-4 animate-spin text-dark-bg" />
                                        <span>Joining...</span>
                                      </>
                                    ) : (
                                      <>
                                        <Hourglass className="w-4 h-4 text-dark-bg" />
                                        <span>Join Waiting List</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>

                              {waitlistPhoneError && (
                                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-medium flex items-center gap-2">
                                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                                  <span>{waitlistPhoneError}</span>
                                </div>
                              )}
                            </form>
                          ) : (
                            <form
                              onSubmit={handleUpdateWaitlistPhone}
                              className="p-5 sm:p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 shadow-xl space-y-4 text-left animate-fade-in"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                                    <Clock className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h4 className="text-sm font-black text-amber-300 uppercase tracking-wider">
                                        Your Waiting List Status
                                      </h4>
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-400 text-dark-bg">
                                        Position #{userWaitlistPosition}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-300 mt-0.5">
                                      You are #{userWaitlistPosition} in queue. Keep your contact number up to date so we can reach you if a spot opens.
                                    </p>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={handleLeaveWaitlist}
                                  disabled={isSubmittingWaitlist}
                                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 border border-amber-500/40 text-amber-300 hover:text-white hover:bg-amber-500/20 font-extrabold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                                >
                                  {isSubmittingWaitlist ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                                  <span>Leave Waitlist</span>
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-3 border-t border-amber-500/20">
                                <div className="sm:col-span-8 space-y-1">
                                  <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                                    Contact Number for Waitlist Notifications *
                                  </label>
                                  <div className="relative">
                                    <Phone className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                      type="tel"
                                      required
                                      value={waitlistPhone}
                                      onChange={(e) => {
                                        setWaitlistPhone(e.target.value);
                                        if (waitlistPhoneError) setWaitlistPhoneError(null);
                                      }}
                                      placeholder="e.g. 0917 123 4567"
                                      className="w-full min-h-[42px] pl-10 pr-4 py-2 bg-slate-950 border border-slate-700/80 rounded-xl text-xs sm:text-sm font-mono font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                                    />
                                  </div>
                                </div>
                                <div className="sm:col-span-4">
                                  <button
                                    type="submit"
                                    disabled={isUpdatingWaitlistPhone}
                                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-400/50 text-amber-300 font-extrabold text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
                                  >
                                    {isUpdatingWaitlistPhone ? (
                                      <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Saving...</span>
                                      </>
                                    ) : waitlistPhoneSavedToast ? (
                                      <>
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                        <span className="text-emerald-400">Saved!</span>
                                      </>
                                    ) : (
                                      <span>Update Contact</span>
                                    )}
                                  </button>
                                </div>
                              </div>

                              {waitlistPhoneError && (
                                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                                  <span>{waitlistPhoneError}</span>
                                </div>
                              )}
                            </form>
                          )}
                        </>
                      )}

                      {/* Waiting Queue List */}
                      {filteredWaitlist.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                          {filteredWaitlist.map((p, idx) => {
                            const isOwnCard = Boolean(
                              user &&
                                ((user.uid && p.playerUid && p.playerUid === user.uid) ||
                                  (user.email && p.playerEmail && p.playerEmail.toLowerCase() === user.email.toLowerCase()))
                            );

                            return (
                              <div
                                key={p.id}
                                className="p-3 rounded-xl border bg-slate-900/60 border-amber-500/30 flex items-center justify-between gap-3 text-xs shadow-sm"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-7 h-7 rounded-full bg-amber-400 text-dark-bg font-extrabold text-xs flex items-center justify-center shrink-0 shadow">
                                    #{idx + 1}
                                  </div>
                                  <div className="w-10 h-10 rounded-full border border-slate-700 bg-slate-900 overflow-hidden flex-shrink-0">
                                    <img
                                      src={p.photoUrl || `https://robohash.org/${encodeURIComponent(p.name)}?set=set4`}
                                      alt={p.name}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=f59e0b&color=0f172a&bold=true`;
                                      }}
                                    />
                                  </div>
                                  <div className="truncate min-w-0">
                                    <div className="font-bold text-white truncate">{p.name}</div>
                                    <div className="text-[10px] text-amber-400 font-semibold uppercase flex items-center gap-1 truncate">
                                      {p.phone ? (
                                        isOwnCard || isViewerAdminOrHost ? (
                                          <>
                                            <Phone className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                                            <span className="font-mono text-slate-200 normal-case">{p.phone}</span>
                                          </>
                                        ) : (
                                          <span>Waiting Queue • Contact On File</span>
                                        )
                                      ) : (
                                        <span>Waiting Queue</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <span className="px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                                  Waitlisted
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-10 rounded-2xl bg-slate-900/40 border border-slate-800 text-center space-y-2">
                          <Users className="w-8 h-8 text-slate-500 mx-auto" />
                          <h4 className="text-sm font-bold text-white">No Players on Waiting List</h4>
                          <p className="text-xs text-slate-400 max-w-sm mx-auto">
                            There are currently no waitlisted players for this session.
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* TAB 3: SESSION CHAT */}
                {rosterTab === 'chat' && (() => {
                  const isConcluded = event && (isEventExpired(event.eventDate, event.endTime) || event.status !== 'active');

                  return (
                    <div className="space-y-4">
                      <div className="bg-slate-900/80 border border-purple-500/30 rounded-2xl p-4 space-y-4 shadow-xl">
                        {/* Chat Header Status Notice */}
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800 text-xs">
                          <div className="flex items-center gap-2">
                            <MessageSquare className="w-4 h-4 text-purple-400" />
                            <span className="font-extrabold text-white uppercase tracking-wider">Official Session Chat</span>
                          </div>
                          <span className="text-[10px] text-purple-300 font-semibold bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 rounded-full">
                            Live Attendee Chat
                          </span>
                        </div>

                        {/* Chat Messages Feed */}
                        <div ref={chatContainerRef} className="max-h-80 overflow-y-auto space-y-3.5 custom-scrollbar pr-1">
                          {chatMessages.length > 0 ? (
                            chatMessages.map((msg) => {
                              const isCurrentUser =
                                user && (msg.senderUid === user.uid || msg.senderName === user.name || msg.senderName === user.email);

                              const senderReg = allAttendees.find(
                                (a) => a.name.toLowerCase() === msg.senderName.toLowerCase()
                              );

                              const isSenderWaitlisted = waitlist.some((w) => w.name.toLowerCase() === msg.senderName.toLowerCase());
                              const isSenderApproved = senderReg ? senderReg.isApproved : msg.senderStatus === 'approved';

                              return (
                                <div
                                  key={msg.id}
                                  className={`flex items-start gap-2.5 text-xs ${isCurrentUser ? 'flex-row-reverse' : ''}`}
                                >
                                  <div className="w-8 h-8 rounded-full border border-slate-700 bg-slate-950 overflow-hidden shrink-0">
                                    <img
                                      src={msg.senderPhotoUrl || `https://robohash.org/${encodeURIComponent(msg.senderName)}?set=set4`}
                                      alt={msg.senderName}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(msg.senderName)}&background=a855f7&color=ffffff&bold=true`;
                                      }}
                                    />
                                  </div>

                                  <div className={`max-w-[80%] space-y-1 ${isCurrentUser ? 'text-right' : 'text-left'}`}>
                                    <div className={`flex items-center gap-1.5 flex-wrap text-[10px] ${isCurrentUser ? 'justify-end' : 'justify-start'}`}>
                                      <span className="font-bold text-white">{msg.senderName}</span>

                                      {/* SENDER STATUS / ROLE TAG BADGES */}
                                      {msg.senderRole === 'super_admin' ? (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-extrabold uppercase text-[8px] flex items-center gap-1 shadow-sm">
                                          <ShieldAlert className="w-2.5 h-2.5 text-amber-400" />
                                          System Admin
                                        </span>
                                      ) : msg.senderRole === 'client_admin' ? (
                                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 font-extrabold uppercase text-[8px] flex items-center gap-1 shadow-sm">
                                          <Building2 className="w-2.5 h-2.5 text-sky-400" />
                                          Client Admin
                                        </span>
                                      ) : msg.senderRole === 'manager' ? (
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-extrabold uppercase text-[8px] flex items-center gap-1 shadow-sm">
                                          <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                                          Venue Manager
                                        </span>
                                      ) : msg.isHost || msg.senderRole === 'host' ? (
                                        <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 font-extrabold uppercase text-[8px] flex items-center gap-1 shadow-sm">
                                          <Trophy className="w-2.5 h-2.5 text-purple-400" />
                                          Event Host
                                        </span>
                                      ) : isSenderWaitlisted || msg.senderStatus === 'waitlisted' ? (
                                        <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 border border-amber-400/50 font-extrabold uppercase text-[8px] flex items-center gap-0.5">
                                          Waitlisted
                                        </span>
                                      ) : isSenderApproved ? (
                                        <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-extrabold uppercase text-[8px] flex items-center gap-0.5">
                                          Approved
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.2 rounded bg-gradient-to-r from-red-500/20 via-blue-500/20 to-blue-600/20 text-blue-300 border border-blue-500/40 font-extrabold uppercase text-[8px] flex items-center gap-0.5">
                                          Pending
                                        </span>
                                      )}

                                      <span className="text-slate-500 text-[9px]">
                                        {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                      </span>
                                    </div>

                                    <div
                                      className={`p-3 rounded-2xl text-xs leading-relaxed inline-block break-words relative group ${
                                        isCurrentUser
                                          ? msg.senderRole === 'client_admin'
                                            ? 'bg-sky-600 text-white rounded-tr-none shadow-md'
                                            : msg.senderRole === 'manager'
                                            ? 'bg-emerald-600 text-white rounded-tr-none shadow-md'
                                            : 'bg-purple-600 text-white rounded-tr-none shadow-md'
                                          : msg.senderRole === 'client_admin'
                                          ? 'bg-slate-950/95 border-2 border-sky-500/50 text-slate-100 rounded-tl-none shadow-lg'
                                          : msg.senderRole === 'manager'
                                          ? 'bg-slate-950/95 border-2 border-emerald-500/50 text-slate-100 rounded-tl-none shadow-lg'
                                          : msg.isHost || msg.senderRole === 'host' || msg.senderRole === 'super_admin'
                                          ? 'bg-slate-950/95 border-2 border-purple-500/50 text-slate-100 rounded-tl-none shadow-lg'
                                          : 'bg-slate-950/90 border border-slate-800 text-slate-200 rounded-tl-none'
                                      }`}
                                    >
                                      {/* Quoted Reply Box */}
                                      {msg.replyTo && (
                                        <div className={`p-2 rounded-xl text-[11px] mb-1.5 border-l-2 text-left ${
                                          isCurrentUser
                                            ? 'bg-purple-700/80 border-purple-300 text-purple-100'
                                            : 'bg-slate-900 border-purple-400 text-slate-300'
                                        }`}>
                                          <span className="font-extrabold text-purple-300 block text-[10px]">
                                            Replying to @{msg.replyTo.senderName}
                                          </span>
                                          <p className="line-clamp-2 italic text-[11px]">{msg.replyTo.textSnippet}</p>
                                        </div>
                                      )}

                                      <p>{msg.message}</p>

                                      {/* Reaction Pills Container */}
                                      {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1 mt-1.5 pt-1 border-t border-white/10">
                                          {Object.entries(msg.reactions).map(([emoji, uids]) => {
                                            if (!uids || uids.length === 0) return null;
                                            const userUid = user?.uid || user?.email || user?.name || '';
                                            const hasReacted = uids.includes(userUid);
                                            return (
                                              <button
                                                key={emoji}
                                                type="button"
                                                onClick={() => handleToggleReaction(msg.id, emoji)}
                                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                                  hasReacted
                                                    ? 'bg-purple-400/30 text-white border border-purple-300'
                                                    : 'bg-slate-900/60 text-slate-300 border border-slate-700'
                                                }`}
                                              >
                                                <span>{emoji}</span>
                                                <span>{uids.length}</span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>

                                    {/* Message Quick Actions Bar (Reply, Reactions & Delete) */}
                                    {!isConcluded && user && (
                                      <div className={`flex items-center gap-2 pt-0.5 text-[10px] text-slate-400 ${isCurrentUser ? 'justify-end' : 'justify-start'}`}>
                                        <button
                                          type="button"
                                          onClick={() => setReplyingTo({ messageId: msg.id, senderName: msg.senderName, textSnippet: msg.message.substring(0, 60) })}
                                          className="hover:text-purple-300 flex items-center gap-1 transition-colors cursor-pointer"
                                        >
                                          <CornerUpLeft className="w-3 h-3" />
                                          <span>Reply</span>
                                        </button>

                                        <div className="flex items-center gap-1.5 opacity-60 hover:opacity-100 transition-opacity">
                                          {['👍', '🎾', '🔥', '❤️'].map((emoji) => (
                                            <button
                                              key={emoji}
                                              type="button"
                                              onClick={() => handleToggleReaction(msg.id, emoji)}
                                              className="hover:scale-125 transition-transform cursor-pointer"
                                            >
                                              {emoji}
                                            </button>
                                          ))}
                                        </div>

                                        {/* Quick Delete Action for Admin, Manager, Host, or Message Author */}
                                        {((user.role === 'client_admin' || user.role === 'manager' || user.role === 'super_admin' || user.role === 'admin' || user.isAdmin || (event && (event.createdByUid === user.uid || event.createdByEmail === user.email)) || msg.senderUid === user.uid)) && (
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteChatMessage(msg.id)}
                                            title="Delete message"
                                            className="hover:text-red-400 flex items-center gap-1 transition-colors cursor-pointer text-slate-500 hover:text-red-400"
                                          >
                                            <X className="w-3 h-3" />
                                            <span className="hidden sm:inline">Delete</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <div className="py-10 text-center space-y-2">
                              <MessageCircle className="w-8 h-8 text-purple-400/50 mx-auto" />
                              <h4 className="text-xs font-bold text-white">No Chat Messages Yet</h4>
                              <p className="text-[11px] text-slate-400">
                                Be the first attendee to post a comment or ask a question for this session!
                              </p>
                            </div>
                          )}
                          <div ref={chatEndRef} />
                        </div>

                        {/* Chat Input Form / Unauthenticated Log In Bar / Concluded Disabling */}
                        {isConcluded ? (
                          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center justify-center gap-2 text-center">
                            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                            <span>This Open Play session has concluded. The chat room is now closed for data cleansing.</span>
                          </div>
                        ) : !user ? (
                          <div className="p-3.5 rounded-xl bg-purple-950/40 border border-purple-500/30 text-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
                            <div className="flex items-center gap-2 text-slate-300">
                              <Lock className="w-4 h-4 text-purple-400 shrink-0" />
                              <span>Sign in to post a message or reply in this session chat.</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onNavigateToAuth('login')}
                              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md shrink-0"
                            >
                              Log In to Chat
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2 pt-2 border-t border-slate-800">
                            {/* Quoted Reply Target Preview Banner */}
                            {replyingTo && (
                              <div className="p-2 rounded-xl bg-slate-950 border border-purple-500/40 text-xs flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 truncate">
                                  <CornerUpLeft className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                                  <span className="text-[11px] text-slate-300 truncate">
                                    Replying to <strong className="text-purple-300">@{replyingTo.senderName}</strong>: "{replyingTo.textSnippet}"
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setReplyingTo(null)}
                                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            <form onSubmit={handleSendChatMessage} className="flex items-center gap-2">
                              <input
                                type="text"
                                placeholder={replyingTo ? `Replying to @${replyingTo.senderName}...` : "Type a message or question for attendees..."}
                                value={newChatMessage}
                                onChange={(e) => setNewChatMessage(e.target.value)}
                                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 min-h-[44px]"
                              />
                              <button
                                type="submit"
                                disabled={!newChatMessage.trim() || isSendingChat}
                                className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shrink-0 min-h-[44px] touch-manipulation active:scale-[0.98]"
                              >
                                {isSendingChat ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                                <span className="hidden sm:inline">Send</span>
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Mobile Persistent Sticky Bottom Booking / Status Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800/90 px-4 py-3 shadow-[0_-8px_25px_rgba(0,0,0,0.5)] block lg:hidden">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {event.registrationFee > 0 ? 'Registration Fee' : 'Entry'}
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base sm:text-lg font-black text-brand-lime leading-tight">
                {event.registrationFee > 0 ? `₱${event.registrationFee}` : 'Free'}
              </span>
              <span className="text-[11px] text-slate-400 font-medium truncate">
                • {isFull ? (
                  <span className="text-red-400 font-bold">Full</span>
                ) : (
                  <span>{availableSlots} left</span>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAlreadyRegistered ? (
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  isVerifiedJoining ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}>
                  {isVerifiedJoining ? 'Spot Confirmed' : 'Pending'}
                </span>
                {!isDuprEvent && !isExpired && !isFull && (
                  <button
                    type="button"
                    onClick={() => handleProceedToCheckout(true)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-dark-bg font-extrabold text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 shadow cursor-pointer min-h-[40px] touch-manipulation"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Guest</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={isFull ? scrollToWaitlistSection : () => handleProceedToCheckout(false)}
                disabled={isExpired || (isFull && isAlreadyWaitlisted)}
                className={`px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg min-h-[44px] cursor-pointer touch-manipulation active:scale-[0.98] ${
                  isExpired
                    ? 'bg-red-500/10 border border-red-500/30 text-red-400 cursor-not-allowed opacity-80'
                    : isFull
                    ? isAlreadyWaitlisted
                      ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400 cursor-not-allowed opacity-80'
                      : 'bg-amber-400 text-dark-bg hover:bg-amber-300 shadow-amber-400/20'
                    : 'bg-brand-lime text-dark-bg hover:bg-[#a6e224] shadow-brand-lime/20'
                }`}
              >
                {isExpired ? (
                  <span>Concluded</span>
                ) : isFull ? (
                  isAlreadyWaitlisted ? (
                    <span>Waitlist #{userWaitlistPosition}</span>
                  ) : (
                    <span>Join Waitlist</span>
                  )
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-dark-bg" />
                    <span>Book Now</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
