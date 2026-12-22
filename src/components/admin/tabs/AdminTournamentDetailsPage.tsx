import React, { useState } from 'react';
import { FormattedText } from '../../../utils/formattedTextUtils';
import {
  ArrowLeft,
  Trophy,
  Calendar,
  Clock,
  MapPin,
  Users,
  ShieldCheck,
  Edit2,
  Trash2,
  Share2,
  Check,
  FileText,
  MailCheck,
  MailWarning,
  CheckCircle2,
  Eye,
  CreditCard,
  Building2,
  Globe,
  EyeOff,
  DollarSign,
  Maximize2,
  ExternalLink,
  QrCode,
  FileCode,
  Download,
  Copy,
  Ban,
  X,
  Search,
  UserPlus,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
} from 'lucide-react';
import { sendTournamentPlayerVerificationEmail } from '../../../services/emailService';
import type { TournamentEvent, TournamentParticipant, TournamentRegistration, UserAccount } from '../adminTypes';

interface AdminTournamentDetailsPageProps {
  tournament: TournamentEvent;
  registrations: TournamentRegistration[];
  canModify: boolean;
  onBack: () => void;
  onEdit: (tournament: TournamentEvent) => void;
  onDuplicate: (tournament: TournamentEvent) => void;
  onCancelTournament: (tournament: TournamentEvent) => Promise<void> | void;
  onDelete: (tournament: TournamentEvent) => void;
  onToggleStatus: (tournament: TournamentEvent) => void;
  onCopyShareLink: (tournamentId: string) => void;
  onViewReceipt: (imageUrl: string) => void;
  onUpdateRegistration?: (reg: TournamentRegistration) => Promise<void> | void;
  onDeleteRegistration?: (reg: TournamentRegistration) => Promise<void> | void;
  onAddRegistration?: (reg: TournamentRegistration) => Promise<void> | void;
  onCreateMatchMatrix?: (tournament: TournamentEvent) => void;
  verifiedUsers?: UserAccount[];
  onNavigateToCheckouts?: () => void;
  formatEventDateLong: (dateStr: string) => string;
  formatTime12h: (timeStr: string) => string;
}

export const AdminTournamentDetailsPage: React.FC<AdminTournamentDetailsPageProps> = ({
  tournament,
  registrations,
  canModify,
  onBack,
  onEdit,
  onDuplicate,
  onCancelTournament,
  onDelete,
  onToggleStatus,
  onCopyShareLink,
  onViewReceipt,
  onUpdateRegistration,
  onDeleteRegistration,
  onAddRegistration,
  onCreateMatchMatrix,
  verifiedUsers = [],
  onNavigateToCheckouts,
  formatEventDateLong,
  formatTime12h,
}) => {
  const [copied, setCopied] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [isGuidelinesExpanded, setIsGuidelinesExpanded] = useState(false);
  const [editingReg, setEditingReg] = useState<TournamentRegistration | null>(null);
  const [deletingReg, setDeletingReg] = useState<TournamentRegistration | null>(null);
  const [draftPrimary, setDraftPrimary] = useState<TournamentParticipant | null>(null);
  const [draftPartner, setDraftPartner] = useState<TournamentParticipant | null>(null);
  const [primarySearch, setPrimarySearch] = useState('');
  const [partnerSearch, setPartnerSearch] = useState('');
  const [inviteSlot, setInviteSlot] = useState<'primary' | 'partner' | null>(null);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [generatedInviteInfo, setGeneratedInviteInfo] = useState<{ slot: string; email: string; url: string } | null>(null);
  const [copiedInviteUrl, setCopiedInviteUrl] = useState(false);
  const [rosterActionBusy, setRosterActionBusy] = useState(false);
  const [rosterEditError, setRosterEditError] = useState<string | null>(null);

  // Add Team / Add Player Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addPrimaryName, setAddPrimaryName] = useState('');
  const [addPrimaryEmail, setAddPrimaryEmail] = useState('');
  const [addPrimaryPhone, setAddPrimaryPhone] = useState('');
  const [addPrimaryDupr, setAddPrimaryDupr] = useState('');
  const [addPrimarySearch, setAddPrimarySearch] = useState('');
  const [addPartnerName, setAddPartnerName] = useState('');
  const [addPartnerEmail, setAddPartnerEmail] = useState('');
  const [addPartnerPhone, setAddPartnerPhone] = useState('');
  const [addPartnerDupr, setAddPartnerDupr] = useState('');
  const [addPartnerSearch, setAddPartnerSearch] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const isDoubles = tournament.matchFormat === 'doubles';
  const requiredSpotsForAdd = isDoubles ? 2 : 1;

  const openAddRosterModal = () => {
    setAddError(null);
    setAddPrimaryName('');
    setAddPrimaryEmail('');
    setAddPrimaryPhone('');
    setAddPrimaryDupr('');
    setAddPrimarySearch('');
    setAddPartnerName('');
    setAddPartnerEmail('');
    setAddPartnerPhone('');
    setAddPartnerDupr('');
    setAddPartnerSearch('');
    setIsAddModalOpen(true);
  };

  const handleSelectAddVerified = (slot: 'primary' | 'partner', u: UserAccount) => {
    setAddError(null);
    if (slot === 'primary') {
      setAddPrimaryName(u.name || u.email);
      setAddPrimaryEmail(u.email.trim());
      setAddPrimaryPhone(u.phone || '');
      setAddPrimaryDupr(u.duprId || '');
      setAddPrimarySearch('');
    } else {
      setAddPartnerName(u.name || u.email);
      setAddPartnerEmail(u.email.trim());
      setAddPartnerPhone(u.phone || '');
      setAddPartnerDupr(u.duprId || '');
      setAddPartnerSearch('');
    }
  };

  const handleSaveNewRosterEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRegistration) return;
    setAddError(null);

    if (filledSpots + requiredSpotsForAdd > tournament.maxPlayers) {
      setAddError(`Not enough remaining slots (${Math.max(0, tournament.maxPlayers - filledSpots)} left).`);
      return;
    }

    const pName = addPrimaryName.trim();
    const pEmail = addPrimaryEmail.trim().toLowerCase();
    const pPhone = addPrimaryPhone.trim();
    if (!pName) {
      setAddError('Primary player full name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pEmail)) {
      setAddError('Primary player valid email address is required.');
      return;
    }
    if (!pPhone || pPhone.replace(/\D/g, '').length < 10) {
      setAddError('Primary player valid phone number is required.');
      return;
    }

    const isEmailAlreadyInTournament = (em: string) =>
      activeRegs.some(
        (r) =>
          r.primaryPlayer.email.toLowerCase() === em ||
          r.partnerPlayer?.email?.toLowerCase() === em
      );

    if (isEmailAlreadyInTournament(pEmail)) {
      setAddError(`${pEmail} is already registered in this tournament.`);
      return;
    }

    let gName = '';
    let gEmail = '';
    let gPhone = '';
    if (isDoubles) {
      gName = addPartnerName.trim();
      gEmail = addPartnerEmail.trim().toLowerCase();
      gPhone = addPartnerPhone.trim();
      if (!gName) {
        setAddError('Partner full name is required.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gEmail)) {
        setAddError('Partner valid email address is required.');
        return;
      }
      if (!gPhone || gPhone.replace(/\D/g, '').length < 10) {
        setAddError('Partner valid phone number is required.');
        return;
      }
      if (gEmail === pEmail) {
        setAddError('Partner email must be different from primary player email.');
        return;
      }
      if (isEmailAlreadyInTournament(gEmail)) {
        setAddError(`Partner (${gEmail}) is already registered in this tournament.`);
        return;
      }
    }

    setRosterActionBusy(true);
    try {
      const regId = `treg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bookpicklecourt.com';

      const matchedPrimaryUser = verifiedUsers.find((u) => u.email?.toLowerCase() === pEmail);
      const primaryToken = matchedPrimaryUser
        ? undefined
        : `tv-${Date.now()}-p-${Math.random().toString(36).substring(2, 8)}`;

      const primaryPlayer: TournamentParticipant = {
        name: pName,
        email: pEmail,
        phone: pPhone,
        ...(addPrimaryDupr.trim()
          ? { duprId: addPrimaryDupr.trim() }
          : matchedPrimaryUser?.duprId
          ? { duprId: matchedPrimaryUser.duprId }
          : {}),
        isRegisteredUser: Boolean(matchedPrimaryUser),
        emailVerified: Boolean(matchedPrimaryUser),
        ...(primaryToken ? { verificationToken: primaryToken } : {}),
      };

      let partnerPlayer: TournamentParticipant | undefined;
      let partnerToken: string | undefined;
      if (isDoubles) {
        const matchedPartnerUser = verifiedUsers.find((u) => u.email?.toLowerCase() === gEmail);
        partnerToken = matchedPartnerUser
          ? undefined
          : `tv-${Date.now()}-g-${Math.random().toString(36).substring(2, 8)}`;

        partnerPlayer = {
          name: gName,
          email: gEmail,
          phone: gPhone,
          ...(addPartnerDupr.trim()
            ? { duprId: addPartnerDupr.trim() }
            : matchedPartnerUser?.duprId
            ? { duprId: matchedPartnerUser.duprId }
            : {}),
          isRegisteredUser: Boolean(matchedPartnerUser),
          emailVerified: Boolean(matchedPartnerUser),
          ...(partnerToken ? { verificationToken: partnerToken } : {}),
        };
      }

      const totalAmount = (tournament.entryPrice || 0) * requiredSpotsForAdd;
      const newReg: TournamentRegistration = {
        id: regId,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        matchFormat: tournament.matchFormat,
        ...(matchedPrimaryUser?.uid ? { userId: matchedPrimaryUser.uid } : {}),
        primaryPlayer,
        ...(partnerPlayer ? { partnerPlayer } : {}),
        totalPlayers: requiredSpotsForAdd,
        totalAmount,
        paymentMethod: totalAmount > 0 ? 'gcash' : 'free',
        paymentStatus: 'paid',
        status: 'confirmed',
        ...(tournament.companyId ? { companyId: tournament.companyId } : {}),
        ...(tournament.companyName ? { companyName: tournament.companyName } : {}),
        createdAt: new Date().toISOString(),
      };

      await onAddRegistration(newReg);

      if (!primaryPlayer.isRegisteredUser && primaryToken) {
        sendTournamentPlayerVerificationEmail({
          toEmail: primaryPlayer.email,
          playerName: primaryPlayer.name,
          tournamentName: tournament.name,
          tournamentType: tournament.tournamentType,
          matchFormat: tournament.matchFormat,
          eventDate: tournament.eventDate,
          roleLabel: 'Primary Player',
          verificationUrl: `${origin}/?verify_tournament_player=${encodeURIComponent(primaryToken)}`,
          registerUrl: `${origin}/?view=register&source=tournament&regId=${encodeURIComponent(regId)}&slot=primary&email=${encodeURIComponent(primaryPlayer.email)}&name=${encodeURIComponent(primaryPlayer.name)}`,
        }).catch(() => {});
      }

      if (partnerPlayer && !partnerPlayer.isRegisteredUser && partnerToken) {
        sendTournamentPlayerVerificationEmail({
          toEmail: partnerPlayer.email,
          playerName: partnerPlayer.name,
          tournamentName: tournament.name,
          tournamentType: tournament.tournamentType,
          matchFormat: tournament.matchFormat,
          eventDate: tournament.eventDate,
          roleLabel: 'Partner (+1 Guest)',
          verificationUrl: `${origin}/?verify_tournament_player=${encodeURIComponent(partnerToken)}`,
          registerUrl: `${origin}/?view=register&source=tournament&regId=${encodeURIComponent(regId)}&slot=partner&email=${encodeURIComponent(partnerPlayer.email)}&name=${encodeURIComponent(partnerPlayer.name)}`,
        }).catch(() => {});
      }

      setIsAddModalOpen(false);
    } catch (err) {
      setAddError((err as Error).message || 'Failed to add entry.');
    } finally {
      setRosterActionBusy(false);
    }
  };

  const isLongText = (text?: string) => {
    const t = text?.trim() || '';
    return t.length > 220 || t.split('\n').length > 4;
  };
  const isLongDescription = isLongText(tournament.description);
  const isLongGuidelines = isLongText(tournament.guidelines);

  const openEditRegModal = (reg: TournamentRegistration) => {
    setRosterEditError(null);
    setEditingReg(reg);
    setDraftPrimary({ ...reg.primaryPlayer });
    setDraftPartner(reg.partnerPlayer ? { ...reg.partnerPlayer } : null);
    setPrimarySearch('');
    setPartnerSearch('');
    setInviteSlot(null);
    setInviteName('');
    setInviteEmail('');
    setInvitePhone('');
    setGeneratedInviteInfo(null);
    setCopiedInviteUrl(false);
  };

  const getFilteredVerifiedCandidates = (queryText: string, excludeEmail?: string) => {
    const q = queryText.trim().toLowerCase();
    if (!q) return [];
    const ex = (excludeEmail || '').trim().toLowerCase();
    return verifiedUsers
      .filter((u) => {
        if (!u.email) return false;
        if (ex && u.email.toLowerCase() === ex) return false;
        return (
          (u.name || '').toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.phone || '').toLowerCase().includes(q) ||
          (u.duprId || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  };

  const isPlayerInOtherTeam = (email: string) => {
    if (!editingReg) return false;
    const norm = email.trim().toLowerCase();
    return activeRegs.some(
      (r) =>
        r.id !== editingReg.id &&
        (r.primaryPlayer.email.toLowerCase() === norm ||
          r.partnerPlayer?.email?.toLowerCase() === norm)
    );
  };

  const handleSelectVerifiedPlayer = (slot: 'primary' | 'partner', u: UserAccount) => {
    setRosterEditError(null);
    if (isPlayerInOtherTeam(u.email)) {
      setRosterEditError(`${u.name || u.email} is already registered on another team in this tournament.`);
      return;
    }
    const nextPlayer: TournamentParticipant = {
      name: u.name || u.email,
      email: u.email.trim().toLowerCase(),
      phone: u.phone || '',
      ...(u.duprId ? { duprId: u.duprId } : {}),
      isRegisteredUser: true,
      emailVerified: true,
    };
    if (slot === 'primary') {
      if (draftPartner && draftPartner.email.toLowerCase() === nextPlayer.email) {
        setRosterEditError('Primary player and partner cannot be the same person.');
        return;
      }
      setDraftPrimary(nextPlayer);
      setPrimarySearch('');
    } else {
      if (draftPrimary && draftPrimary.email.toLowerCase() === nextPlayer.email) {
        setRosterEditError('Primary player and partner cannot be the same person.');
        return;
      }
      setDraftPartner(nextPlayer);
      setPartnerSearch('');
    }
  };

  const handleInviteAndAssignToTeam = async (slot: 'primary' | 'partner') => {
    if (!editingReg || !onUpdateRegistration) return;
    setRosterEditError(null);
    const cleanName = inviteName.trim();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    const cleanPhone = invitePhone.trim();

    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRosterEditError('Please enter a valid full name and email address for the invite.');
      return;
    }
    if (isPlayerInOtherTeam(cleanEmail)) {
      setRosterEditError(`${cleanEmail} is already registered on another team in this tournament.`);
      return;
    }
    if (slot === 'primary' && draftPartner?.email.toLowerCase() === cleanEmail) {
      setRosterEditError('Primary player and partner email must be different.');
      return;
    }
    if (slot === 'partner' && draftPrimary?.email.toLowerCase() === cleanEmail) {
      setRosterEditError('Partner email must be different from primary player email.');
      return;
    }

    setRosterActionBusy(true);
    try {
      const token = `tv-${Date.now()}-${slot === 'primary' ? 'p' : 'g'}-${Math.random().toString(36).substring(2, 8)}`;
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://bookpicklecourt.com';
      const teamInviteUrl = `${origin}/?view=register&source=tournament&regId=${encodeURIComponent(editingReg.id)}&slot=${slot}&email=${encodeURIComponent(cleanEmail)}&name=${encodeURIComponent(cleanName)}`;
      const verificationUrl = `${origin}/?verify_tournament_player=${encodeURIComponent(token)}`;

      const invitedParticipant: TournamentParticipant = {
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        isRegisteredUser: false,
        emailVerified: false,
        verificationToken: token,
      };

      const nextPrimary = slot === 'primary' ? invitedParticipant : draftPrimary!;
      const nextPartner = slot === 'partner' ? invitedParticipant : draftPartner;

      const updatedReg: TournamentRegistration = {
        ...editingReg,
        primaryPlayer: nextPrimary,
        ...(nextPartner ? { partnerPlayer: nextPartner } : {}),
      };

      await onUpdateRegistration(updatedReg);

      sendTournamentPlayerVerificationEmail({
        toEmail: cleanEmail,
        playerName: cleanName,
        tournamentName: tournament.name,
        tournamentType: tournament.tournamentType,
        matchFormat: tournament.matchFormat,
        eventDate: tournament.eventDate,
        roleLabel: slot === 'primary' ? 'Primary Player' : 'Partner (+1 Guest)',
        verificationUrl,
        registerUrl: teamInviteUrl,
      }).catch((err) => console.warn('Team invite email failed:', err));

      setEditingReg(updatedReg);
      if (slot === 'primary') setDraftPrimary(invitedParticipant);
      else setDraftPartner(invitedParticipant);

      setGeneratedInviteInfo({
        slot: slot === 'primary' ? 'Primary Player' : 'Partner (+1)',
        email: cleanEmail,
        url: teamInviteUrl,
      });
      setInviteSlot(null);
      setInviteName('');
      setInviteEmail('');
      setInvitePhone('');
      try { navigator.clipboard?.writeText(teamInviteUrl); } catch {}
    } catch (err) {
      setRosterEditError((err as Error).message || 'Failed to invite player to team.');
    } finally {
      setRosterActionBusy(false);
    }
  };

  const handleSaveRosterEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReg || !onUpdateRegistration || !draftPrimary) return;
    setRosterEditError(null);

    const hasPartnerSection = Boolean(editingReg.partnerPlayer || tournament.matchFormat === 'doubles');
    if (!draftPrimary.name.trim() || !draftPrimary.phone.trim()) {
      setRosterEditError('Primary player name and phone number are required.');
      return;
    }
    if (hasPartnerSection && (!draftPartner || !draftPartner.name.trim() || !draftPartner.phone.trim())) {
      setRosterEditError('Partner (+1) name and phone number are required.');
      return;
    }
    if (
      hasPartnerSection &&
      draftPartner &&
      draftPartner.email.trim().toLowerCase() === draftPrimary.email.trim().toLowerCase()
    ) {
      setRosterEditError('Partner email must be different from primary player email.');
      return;
    }
    if (isPlayerInOtherTeam(draftPrimary.email) || (draftPartner && isPlayerInOtherTeam(draftPartner.email))) {
      setRosterEditError('Selected player is already registered on another team in this tournament.');
      return;
    }

    setRosterActionBusy(true);
    try {
      const updatedReg: TournamentRegistration = {
        ...editingReg,
        primaryPlayer: draftPrimary,
        ...(hasPartnerSection && draftPartner ? { partnerPlayer: draftPartner } : {}),
      };
      await onUpdateRegistration(updatedReg);
      setEditingReg(null);
    } catch (err) {
      setRosterEditError((err as Error).message || 'Failed to update roster entry.');
    } finally {
      setRosterActionBusy(false);
    }
  };

  const handleConfirmDeleteReg = async () => {
    if (!deletingReg || !onDeleteRegistration) return;
    setRosterActionBusy(true);
    try {
      await onDeleteRegistration(deletingReg);
      setDeletingReg(null);
    } finally {
      setRosterActionBusy(false);
    }
  };
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);
  const [jsonCopied, setJsonCopied] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  const activeRegs = registrations.filter((r) => r.status !== 'cancelled');
  const paidRegs = activeRegs.filter((r) => r.paymentStatus === 'paid');
  const pendingRegs = activeRegs.filter((r) => r.paymentStatus === 'pending_verification');
  const filledSpots = activeRegs.reduce((sum, r) => sum + (r.totalPlayers || 1), 0);
  const grossRevenue = paidRegs.reduce((sum, r) => sum + (r.totalAmount || 0), 0);
  const isDraft = tournament.status === 'draft';
  const isCancelled = tournament.status === 'cancelled';

  const publicUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/?tournamentId=${encodeURIComponent(tournament.id)}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(publicUrl)}`;

  const handleCopy = () => {
    onCopyShareLink(tournament.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenPublicPage = () => {
    window.open(publicUrl, '_blank', 'noopener,noreferrer');
  };

  const handleExportCsv = () => {
    const headers = [
      'Registration ID',
      'Tournament',
      'Format',
      'Primary Name',
      'Primary Email',
      'Primary Phone',
      'Primary DUPR ID',
      'Primary Email Verified',
      'Partner Name',
      'Partner Email',
      'Partner Phone',
      'Partner DUPR ID',
      'Partner Email Verified',
      'Total Players',
      'Total Amount',
      'Payment Status',
      'GCash Reference',
      'Registration Status',
      'Created At',
    ];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = registrations.map((r) => [
      r.id,
      r.tournamentName,
      r.matchFormat,
      r.primaryPlayer.name,
      r.primaryPlayer.email,
      r.primaryPlayer.phone,
      r.primaryPlayer.duprId || '',
      r.primaryPlayer.emailVerified ? 'Yes' : 'No',
      r.partnerPlayer?.name || '',
      r.partnerPlayer?.email || '',
      r.partnerPlayer?.phone || '',
      r.partnerPlayer?.duprId || '',
      r.partnerPlayer ? (r.partnerPlayer.emailVerified ? 'Yes' : 'No') : '',
      r.totalPlayers,
      r.totalAmount,
      r.paymentStatus,
      r.gcashReferenceNumber || '',
      r.status,
      r.createdAt,
    ]);
    const csvContent = [headers.map(escapeCell).join(','), ...rows.map((row) => row.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = tournament.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tournament';
    link.download = `${slug}-entries.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = () => {
    try {
      navigator.clipboard?.writeText(JSON.stringify(tournament, null, 2));
      setJsonCopied(true);
      setTimeout(() => setJsonCopied(false), 2000);
    } catch (e) {}
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Bar: Back Button + DUPR & Status Pill (matching Open Play) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-slate-300 hover:text-white transition-all text-xs font-black uppercase tracking-wider cursor-pointer bg-slate-900 border border-slate-700 hover:border-brand-lime px-4 py-2.5 rounded-2xl shadow-md hover:scale-[1.01]"
        >
          <ArrowLeft className="w-4 h-4 text-brand-lime" />
          <span>Back to Tournaments</span>
        </button>

        <div className="flex items-center gap-2 ml-auto">
          {tournament.isDupr && (
            <span className="px-3 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
              ⚡ DUPR RATED
            </span>
          )}

          {isCancelled ? (
            <span className="px-4 py-1.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
              <Ban className="w-3.5 h-3.5" /> CANCELLED
            </span>
          ) : canModify ? (
            <button
              type="button"
              onClick={() => onToggleStatus(tournament)}
              className={`px-4 py-1.5 rounded-full border transition-all cursor-pointer flex items-center gap-1.5 shadow-sm ${
                isDraft
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30'
                  : 'bg-brand-lime/20 border-brand-lime/40 text-brand-lime hover:bg-brand-lime/30'
              }`}
              title={isDraft ? 'Click to Publish Live' : 'Click to Switch to Draft Mode'}
            >
              {isDraft ? (
                <>
                  <EyeOff className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-black uppercase tracking-wider">DRAFT</span>
                </>
              ) : (
                <>
                  <Globe className="w-4 h-4 text-brand-lime" />
                  <span className="text-xs font-black uppercase tracking-wider">LIVE</span>
                </>
              )}
            </button>
          ) : (
            <span
              className={`px-4 py-1.5 rounded-full border text-xs font-black uppercase tracking-wider ${
                isDraft
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'bg-brand-lime/20 border-brand-lime/40 text-brand-lime'
              }`}
            >
              {isDraft ? 'DRAFT' : 'LIVE'}
            </span>
          )}
        </div>
      </div>

      {/* KPI Stat Cards Grid (matching Open Play) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Gross Revenue</span>
            <DollarSign className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-lime shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-mono font-black text-brand-lime truncate">
            ₱{grossRevenue.toLocaleString()}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
            From {paidRegs.length} paid {paidRegs.length === 1 ? 'entry' : 'entries'}
          </div>
        </div>

        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Players</span>
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-mono font-black text-white truncate">
            {filledSpots} / {tournament.maxPlayers}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
            {Math.max(0, tournament.maxPlayers - filledSpots)} spots remaining
          </div>
        </div>

        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Verified Paid</span>
            <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-mono font-black text-emerald-400 truncate">
            {paidRegs.length}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">Confirmed registrations</div>
        </div>

        <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-lg text-left space-y-1 bg-slate-900/40">
          <div className="flex items-center justify-between text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-wider">
            <span className="truncate">Pending Review</span>
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
          </div>
          <div className="text-lg sm:text-2xl font-mono font-black text-amber-400 truncate">
            {pendingRegs.length}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">Awaiting GCash verification</div>
        </div>
      </div>

      {/* 2-Column Hero Layout: Left = Poster, Right = Tournament Details + Action Buttons */}
      <div className="glass-panel border border-slate-800 rounded-3xl p-5 sm:p-7 bg-slate-900/40 shadow-2xl">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          {/* LEFT COLUMN: Poster + Guidelines Posters */}
          <div className="w-full md:w-[320px] lg:w-[360px] shrink-0 space-y-3 order-2 md:order-1">
            <div
              onClick={() => tournament.posterImageUrl && onViewReceipt(tournament.posterImageUrl)}
              className={`relative group rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 aspect-[4/5] shadow-xl ${
                tournament.posterImageUrl ? 'cursor-pointer' : ''
              }`}
            >
              {tournament.posterImageUrl ? (
                <>
                  <img
                    src={tournament.posterImageUrl}
                    alt={tournament.name}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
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
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                    Tournament Poster
                  </span>
                </div>
              )}

              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 flex-wrap pointer-events-none">
                <span className="px-3 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-slate-700 text-brand-lime text-xs font-black uppercase tracking-wider shadow-sm">
                  {tournament.tournamentType}
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-slate-700 text-cyan-300 text-xs font-extrabold shadow-sm">
                  {tournament.matchFormat === 'doubles' ? 'Doubles (+1)' : 'Singles'}
                </span>
              </div>
            </div>

            {tournament.rulesPosterUrls && tournament.rulesPosterUrls.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Rules &amp; Guidelines Posters
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {tournament.rulesPosterUrls.map((url, idx) => (
                    <img
                      key={idx}
                      src={url}
                      alt={`Guideline ${idx + 1}`}
                      onClick={() => onViewReceipt(url)}
                      className="w-full aspect-video object-cover rounded-xl border border-slate-800 cursor-pointer hover:border-brand-lime/60 transition-all"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Tournament Details & Action Buttons */}
          <div className="order-1 md:order-2 flex-1 min-w-0 w-full space-y-5 flex flex-col justify-between self-stretch">
            <div className="space-y-4 min-w-0">
              {/* Header: Title & Entry Fee Box */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 pb-3 border-b border-slate-800/80 min-w-0">
                <div className="min-w-0 flex-1">
                  {tournament.companyName && (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 mb-2.5 shadow-sm">
                      {tournament.companyLogoUrl ? (
                        <img
                          src={tournament.companyLogoUrl}
                          alt={tournament.companyName}
                          className="w-5 h-5 rounded-md object-cover border border-brand-lime/30 shrink-0"
                        />
                      ) : (
                        <div className="w-5 h-5 rounded-md bg-brand-lime/10 border border-brand-lime/30 flex items-center justify-center text-brand-lime shrink-0">
                          <Building2 className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <span className="text-xs font-bold text-white truncate max-w-[200px] sm:max-w-xs">
                        {tournament.companyName}
                      </span>
                    </div>
                  )}

                  <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white leading-tight break-words">
                    {tournament.name}
                  </h2>

                  <div className="flex items-center gap-2 mt-2 flex-wrap text-xs sm:text-sm">
                    <span className="font-semibold text-slate-300">
                      Type: <strong className="text-brand-lime font-mono font-bold">{tournament.tournamentType}</strong>
                    </span>
                    <span className="text-slate-600">&bull;</span>
                    <span className="font-semibold text-cyan-300">
                      {tournament.matchFormat === 'doubles' ? 'Doubles (Primary +1 Partner)' : 'Singles (1 Player)'}
                    </span>
                    {tournament.isDupr && (
                      <>
                        <span className="text-slate-600">&bull;</span>
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" /> DUPR Required
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="self-start sm:self-auto shrink-0 bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-2 sm:px-5 sm:py-2.5 text-left sm:text-right shadow-md">
                  <span className="text-[10px] sm:text-xs text-slate-400 font-semibold uppercase tracking-wider block">
                    Entry Fee
                  </span>
                  <span className="text-lg sm:text-xl md:text-2xl font-mono font-bold text-brand-lime">
                    {tournament.entryPrice > 0 ? `₱${tournament.entryPrice.toLocaleString()}` : 'FREE'}
                  </span>
                </div>
              </div>

              {/* Open Minimalist Metadata Grid (matching Open Play) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-sm text-slate-200 min-w-0 py-1">
                <div className="flex items-start gap-3 border-l-2 border-brand-lime/60 pl-3.5 py-0.5 min-w-0">
                  <Calendar className="w-5 h-5 text-brand-lime shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Date &amp; Schedule</div>
                    <div className="font-normal text-white text-base break-words mt-0.5 space-y-0.5">
                      <div>{formatEventDateLong(tournament.eventDate)}</div>
                      <div className="text-brand-lime font-mono text-sm">
                        {formatTime12h(tournament.startTime)} - {formatTime12h(tournament.endTime)}
                      </div>
                    </div>
                  </div>
                </div>

                {tournament.location && (
                  <div className="flex items-start gap-3 border-l-2 border-brand-emerald/60 pl-3.5 py-0.5 min-w-0">
                    <MapPin className="w-5 h-5 text-brand-emerald shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Venue Location</div>
                      <div className="font-normal text-white text-base break-words leading-snug mt-0.5">
                        {tournament.location}
                      </div>
                    </div>
                  </div>
                )}

                {tournament.courtNames && tournament.courtNames.length > 0 && (
                  <div className="flex items-start gap-3 border-l-2 border-brand-lime/60 pl-3.5 py-0.5 min-w-0">
                    <Building2 className="w-5 h-5 text-brand-lime shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Assigned Courts</div>
                      <div className="font-normal text-white text-base break-words mt-0.5">
                        {tournament.courtNames.join(', ')}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-3 border-l-2 border-blue-500/60 pl-3.5 py-0.5 min-w-0">
                  <Users className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Capacity</div>
                    <div className="font-normal text-white text-base break-words mt-0.5">
                      {filledSpots} / {tournament.maxPlayers} Max Players
                    </div>
                  </div>
                </div>

                {(tournament.gcashName || tournament.gcashNumber) && (
                  <div className="flex items-start gap-3 border-l-2 border-brand-emerald/60 pl-3.5 py-0.5 min-w-0 sm:col-span-2">
                    <CreditCard className="w-5 h-5 text-brand-emerald shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider">GCash Account</div>
                      <div className="font-normal text-white text-base break-words mt-0.5">
                        {tournament.gcashName ? `${tournament.gcashName} (` : ''}
                        {tournament.gcashNumber}
                        {tournament.gcashName ? ')' : ''}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Description & Guidelines (Collapsible when long) */}
              {tournament.description && (
                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-brand-lime">
                      Description &amp; Prizes
                    </div>
                    {isLongDescription && (
                      <button
                        type="button"
                        onClick={() => setIsDescriptionExpanded((prev) => !prev)}
                        aria-expanded={isDescriptionExpanded}
                        className="text-[11px] font-bold text-slate-400 hover:text-brand-lime flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>{isDescriptionExpanded ? 'Collapse' : 'Expand'}</span>
                        {isDescriptionExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                  <div className={isLongDescription && !isDescriptionExpanded ? 'relative max-h-28 overflow-hidden' : undefined}>
                    <FormattedText
                      content={tournament.description}
                      className="text-xs text-slate-300 leading-relaxed"
                    />
                    {isLongDescription && !isDescriptionExpanded && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent"
                      />
                    )}
                  </div>
                  {isLongDescription && (
                    <button
                      type="button"
                      onClick={() => setIsDescriptionExpanded((prev) => !prev)}
                      aria-expanded={isDescriptionExpanded}
                      className="pt-0.5 text-xs font-extrabold text-brand-lime hover:text-lime-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{isDescriptionExpanded ? 'Show Less' : 'Read Full Description'}</span>
                      {isDescriptionExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              )}

              {tournament.guidelines && (
                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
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
                        {isGuidelinesExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                  <div className={isLongGuidelines && !isGuidelinesExpanded ? 'relative max-h-28 overflow-hidden' : undefined}>
                    <FormattedText
                      content={tournament.guidelines}
                      className="text-xs text-slate-300 leading-relaxed"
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
                      className="pt-0.5 text-xs font-extrabold text-brand-lime hover:text-lime-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{isGuidelinesExpanded ? 'Show Less' : 'Read Full Guidelines'}</span>
                      {isGuidelinesExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Action Buttons Row (matching Open Play Event Details) */}
            <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-800 hover:border-brand-lime text-slate-300 hover:text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                {copied ? <Check className="w-4 h-4 text-brand-lime" /> : <Share2 className="w-4 h-4 text-brand-lime" />}
                <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
              </button>

              <button
                type="button"
                onClick={handleOpenPublicPage}
                className="py-2 px-3.5 min-h-[40px] rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime hover:bg-brand-lime hover:text-dark-bg transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="Open public registration page in new tab"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Public Page</span>
              </button>

              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-800 hover:border-brand-lime text-slate-300 hover:text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <QrCode className="w-4 h-4 text-brand-lime" />
                <span>QR Code</span>
              </button>

              <button
                type="button"
                onClick={() => setIsJsonModalOpen(true)}
                className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-800 hover:border-brand-lime text-slate-300 hover:text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <FileCode className="w-4 h-4 text-brand-lime" />
                <span>JSON</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="py-2 px-3.5 min-h-[40px] rounded-xl bg-brand-emerald/10 border border-brand-emerald/30 text-brand-emerald hover:bg-brand-emerald hover:text-dark-bg transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>

              {!canModify && (
                <div className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-900 border border-slate-700/80 text-slate-400 text-xs font-bold flex items-center gap-1.5 shadow-sm">
                  <Eye className="w-4 h-4 text-brand-lime" />
                  <span>Super Admin Monitoring (Read-Only)</span>
                </div>
              )}

              {canModify && (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(tournament)}
                    className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Edit2 className="w-4 h-4" />
                    <span>Edit</span>
                  </button>

                  {onCreateMatchMatrix && (
                    <button
                      type="button"
                      onClick={() => onCreateMatchMatrix(tournament)}
                      className="py-2 px-3.5 min-h-[40px] rounded-xl bg-purple-600/20 border border-purple-500/40 text-purple-200 hover:bg-purple-600 hover:text-white transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                      title="Create Match Matrix from this Tournament"
                    >
                      <LayoutGrid className="w-4 h-4" />
                      <span>Create Match Matrix</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDuplicate(tournament)}
                    className="py-2 px-3.5 min-h-[40px] rounded-xl bg-purple-950/40 border border-purple-800/50 text-purple-300 hover:bg-purple-900 transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                    title="Duplicate Tournament"
                  >
                    <Copy className="w-4 h-4" />
                    <span>Duplicate</span>
                  </button>

                  {!isCancelled && (
                    <button
                      type="button"
                      onClick={() => setIsCancelModalOpen(true)}
                      className="py-2 px-3.5 min-h-[40px] rounded-xl bg-red-950/40 border border-red-800/60 text-red-300 hover:bg-red-900/60 transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                      title="Cancel Tournament"
                    >
                      <Ban className="w-4 h-4 text-red-400" />
                      <span>Cancel Event</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDelete(tournament)}
                    className="py-2 px-3.5 min-h-[40px] rounded-xl bg-slate-950 border border-slate-800 text-slate-400 hover:text-red-400 hover:border-red-900 transition-all text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                    title="Delete Tournament"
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

      {/* Registered Players & Entries Roster */}
      <div className="glass-panel border border-slate-800 rounded-3xl p-5 sm:p-6 bg-slate-900/40 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Registered Players &amp; Entries ({activeRegs.length})</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Payment receipts and registration approvals are reviewed in the <span className="text-brand-lime font-semibold">Checkouts</span> page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canModify && onAddRegistration && (
              <button
                type="button"
                disabled={filledSpots + requiredSpotsForAdd > tournament.maxPlayers}
                onClick={openAddRosterModal}
                className="px-3.5 py-2 rounded-xl bg-brand-lime text-dark-bg hover:bg-[#a6e224] transition-all text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isDoubles ? 'Add Team' : 'Add Player'}</span>
              </button>
            )}
            {onNavigateToCheckouts && activeRegs.some((r) => r.paymentStatus === 'pending_verification') && (
              <button
                type="button"
                onClick={onNavigateToCheckouts}
                className="px-3.5 py-2 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime hover:bg-brand-lime hover:text-dark-bg transition-all text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Review in Checkouts</span>
              </button>
            )}
          </div>
        </div>

        {activeRegs.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-950/50 border border-slate-800 text-center text-xs text-slate-400">
            No player registrations recorded for this tournament yet.
          </div>
        ) : (
          <div className="space-y-3">
            {activeRegs.map((reg) => {
              const isPaid = reg.paymentStatus === 'paid';

              return (
                <div
                  key={reg.id}
                  className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white text-sm">{reg.primaryPlayer.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          isPaid
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : reg.paymentStatus === 'rejected'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {reg.paymentStatus.replace('_', ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold">
                        {reg.totalAmount > 0 ? `₱${reg.totalAmount.toLocaleString()}` : 'FREE'}
                      </span>
                    </div>

                    <div className="text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>{reg.primaryPlayer.email}</span>
                      <span>{reg.primaryPlayer.phone}</span>
                      {reg.primaryPlayer.duprId && (
                        <span className="text-amber-300 font-semibold">DUPR: {reg.primaryPlayer.duprId}</span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        {reg.primaryPlayer.emailVerified ? (
                          <><MailCheck className="w-3.5 h-3.5 text-emerald-400" /> Email Verified</>
                        ) : (
                          <><MailWarning className="w-3.5 h-3.5 text-amber-400" /> Pending Email Verification</>
                        )}
                      </span>
                    </div>

                    {reg.partnerPlayer && (
                      <div className="pt-2 border-t border-slate-800/80 text-slate-300">
                        <div className="font-semibold text-cyan-300">Partner (+1): {reg.partnerPlayer.name}</div>
                        <div className="text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                          <span>{reg.partnerPlayer.email}</span>
                          <span>{reg.partnerPlayer.phone}</span>
                          {reg.partnerPlayer.duprId && (
                            <span className="text-amber-300 font-semibold">DUPR: {reg.partnerPlayer.duprId}</span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            {reg.partnerPlayer.emailVerified ? (
                              <><MailCheck className="w-3.5 h-3.5 text-emerald-400" /> Email Verified</>
                            ) : (
                              <><MailWarning className="w-3.5 h-3.5 text-amber-400" /> Pending Email Verification</>
                            )}
                          </span>
                        </div>
                      </div>
                    )}

                    {reg.gcashReferenceNumber && (
                      <div className="text-slate-400 font-mono text-[11px]">
                        GCash Ref: <span className="text-slate-200">{reg.gcashReferenceNumber}</span>
                      </div>
                    )}
                  </div>

                  {canModify && (onUpdateRegistration || onDeleteRegistration) && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onUpdateRegistration && (
                        <button
                          type="button"
                          onClick={() => openEditRegModal(reg)}
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:border-brand-lime hover:text-brand-lime text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      {onDeleteRegistration && (
                        <button
                          type="button"
                          onClick={() => setDeletingReg(reg)}
                          className="px-3 py-2 rounded-xl bg-red-950/40 border border-red-900/50 text-red-300 hover:bg-red-900/50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Roster Entry Modal (Verified Player Search + Team-Specific Invite) */}
      {editingReg && draftPrimary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <form
            onSubmit={handleSaveRosterEdit}
            className="glass-panel border border-slate-800 rounded-3xl max-w-xl w-full p-6 bg-dark-bg space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-brand-lime" /> Edit Team / Replace Player
              </h3>
              <button
                type="button"
                onClick={() => setEditingReg(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {rosterEditError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {rosterEditError}
              </div>
            )}

            {generatedInviteInfo && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs">
                <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Team invite email sent to {generatedInviteInfo.email} ({generatedInviteInfo.slot})
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={generatedInviteInfo.url}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      try { navigator.clipboard?.writeText(generatedInviteInfo.url); } catch {}
                      setCopiedInviteUrl(true);
                      setTimeout(() => setCopiedInviteUrl(false), 2000);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-brand-lime text-dark-bg font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedInviteUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedInviteUrl ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* PRIMARY PLAYER */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-brand-lime">
                  Primary Player
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setInviteSlot(inviteSlot === 'primary' ? null : 'primary');
                    setInviteName('');
                    setInviteEmail('');
                    setInvitePhone('');
                  }}
                  className="text-[11px] font-bold text-cyan-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{inviteSlot === 'primary' ? 'Cancel Invite' : 'Not found? Invite to Team'}</span>
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-slate-400 font-mono truncate">{draftPrimary.email}</div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                      draftPrimary.emailVerified
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {draftPrimary.emailVerified ? 'Verified' : 'Pending Email'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={draftPrimary.name}
                      onChange={(e) => setDraftPrimary({ ...draftPrimary, name: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      value={draftPrimary.phone}
                      onChange={(e) => setDraftPrimary({ ...draftPrimary, phone: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">DUPR ID</label>
                    <input
                      type="text"
                      value={draftPrimary.duprId || ''}
                      onChange={(e) => setDraftPrimary({ ...draftPrimary, duprId: e.target.value })}
                      placeholder="e.g. G7MKLM"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                </div>
              </div>

              {inviteSlot === 'primary' ? (
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-cyan-500/30 space-y-2.5 text-xs">
                  <div className="font-bold text-cyan-300">Invite New Player to Primary Slot</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="Full Name *"
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="Valid Email *"
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                    <input
                      type="tel"
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                      placeholder="Mobile (Optional)"
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={rosterActionBusy}
                    onClick={() => handleInviteAndAssignToTeam('primary')}
                    className="px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/30 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{rosterActionBusy ? 'Sending Invite...' : 'Invite & Assign to Team'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={primarySearch}
                      onChange={(e) => setPrimarySearch(e.target.value)}
                      placeholder="Search verified player by name, email, or DUPR ID..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  {primarySearch.trim() && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950 divide-y divide-slate-800/80 max-h-40 overflow-y-auto">
                      {getFilteredVerifiedCandidates(primarySearch, draftPartner?.email).length === 0 ? (
                        <div className="p-2.5 text-[11px] text-slate-400">
                          No verified player matched. Click &ldquo;Invite to Team&rdquo; above to send a team invite link.
                        </div>
                      ) : (
                        getFilteredVerifiedCandidates(primarySearch, draftPartner?.email).map((u) => (
                          <button
                            key={u.uid || u.email}
                            type="button"
                            onClick={() => handleSelectVerifiedPlayer('primary', u)}
                            className="w-full px-3 py-2 text-left hover:bg-slate-900 flex items-center justify-between gap-2 text-xs cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{u.name || u.email}</div>
                              <div className="text-[11px] text-slate-400 font-mono truncate">
                                {u.email}{u.duprId ? ` • DUPR ${u.duprId}` : ''}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold shrink-0">
                              Select
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* PARTNER (+1) */}
            {(editingReg.partnerPlayer || tournament.matchFormat === 'doubles') && (
              <div className="space-y-2.5 pt-3 border-t border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                    Partner (+1)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setInviteSlot(inviteSlot === 'partner' ? null : 'partner');
                      setInviteName('');
                      setInviteEmail('');
                      setInvitePhone('');
                    }}
                    className="text-[11px] font-bold text-cyan-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{inviteSlot === 'partner' ? 'Cancel Invite' : 'Not found? Invite to Team'}</span>
                  </button>
                </div>

                {draftPartner && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-slate-400 font-mono truncate">{draftPartner.email}</div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                          draftPartner.emailVerified
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {draftPartner.emailVerified ? 'Verified' : 'Pending Email'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase">Partner Name *</label>
                        <input
                          type="text"
                          required
                          value={draftPartner.name}
                          onChange={(e) => setDraftPartner({ ...draftPartner, name: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-brand-lime"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase">Partner Phone *</label>
                        <input
                          type="tel"
                          required
                          value={draftPartner.phone}
                          onChange={(e) => setDraftPartner({ ...draftPartner, phone: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-brand-lime"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase">Partner DUPR ID</label>
                        <input
                          type="text"
                          value={draftPartner.duprId || ''}
                          onChange={(e) => setDraftPartner({ ...draftPartner, duprId: e.target.value })}
                          placeholder="e.g. G7MKLM"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs focus:outline-none focus:border-brand-lime"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {inviteSlot === 'partner' ? (
                  <div className="p-3.5 rounded-xl bg-slate-900/70 border border-cyan-500/30 space-y-2.5 text-xs">
                    <div className="font-bold text-cyan-300">Invite New Player as Partner (+1)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="Full Name *"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                      />
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="Valid Email *"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                      />
                      <input
                        type="tel"
                        value={invitePhone}
                        onChange={(e) => setInvitePhone(e.target.value)}
                        placeholder="Mobile (Optional)"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={rosterActionBusy}
                      onClick={() => handleInviteAndAssignToTeam('partner')}
                      className="px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/30 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{rosterActionBusy ? 'Sending Invite...' : 'Invite & Assign to Team'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={partnerSearch}
                        onChange={(e) => setPartnerSearch(e.target.value)}
                        placeholder="Search verified partner by name, email, or DUPR ID..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-lime"
                      />
                    </div>
                    {partnerSearch.trim() && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950 divide-y divide-slate-800/80 max-h-40 overflow-y-auto">
                        {getFilteredVerifiedCandidates(partnerSearch, draftPrimary.email).length === 0 ? (
                          <div className="p-2.5 text-[11px] text-slate-400">
                            No verified player matched. Click &ldquo;Invite to Team&rdquo; above to send a team invite link.
                          </div>
                        ) : (
                          getFilteredVerifiedCandidates(partnerSearch, draftPrimary.email).map((u) => (
                            <button
                              key={u.uid || u.email}
                              type="button"
                              onClick={() => handleSelectVerifiedPlayer('partner', u)}
                              className="w-full px-3 py-2 text-left hover:bg-slate-900 flex items-center justify-between gap-2 text-xs cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate">{u.name || u.email}</div>
                                <div className="text-[11px] text-slate-400 font-mono truncate">
                                  {u.email}{u.duprId ? ` • DUPR ${u.duprId}` : ''}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold shrink-0">
                                Select
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={rosterActionBusy}
                onClick={() => setEditingReg(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={rosterActionBusy}
                className="px-5 py-2 rounded-xl bg-brand-lime text-dark-bg text-xs font-extrabold uppercase tracking-wider hover:bg-[#a6e224] cursor-pointer disabled:opacity-50"
              >
                {rosterActionBusy ? 'Saving...' : 'Save Verified Team'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Roster Confirmation Modal */}
      {deletingReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="glass-panel border border-slate-800 rounded-3xl max-w-md w-full p-6 bg-dark-bg space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-400" /> Remove Roster Entry
              </h3>
              <button
                type="button"
                onClick={() => setDeletingReg(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to remove{' '}
              <span className="font-bold text-white">{deletingReg.primaryPlayer.name}</span>
              {deletingReg.partnerPlayer ? (
                <>
                  {' '}
                  &amp; <span className="font-bold text-cyan-300">{deletingReg.partnerPlayer.name}</span>
                </>
              ) : null}{' '}
              from this tournament? This frees up their player spot(s) and removes the entry from Checkouts.
            </p>
            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={rosterActionBusy}
                onClick={() => setDeletingReg(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rosterActionBusy}
                onClick={handleConfirmDeleteReg}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {rosterActionBusy ? 'Removing...' : 'Delete Entry'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Team / Add Player Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <form
            onSubmit={handleSaveNewRosterEntry}
            className="glass-panel border border-slate-800 rounded-3xl max-w-xl w-full p-6 bg-dark-bg space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-brand-lime" /> {isDoubles ? 'Add Team (Doubles)' : 'Add Player (Singles)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {addError}
              </div>
            )}

            {/* Primary Player */}
            <div className="space-y-3">
              <div className="text-[11px] font-black uppercase tracking-wider text-brand-lime">
                Primary Player
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={addPrimarySearch}
                  onChange={(e) => setAddPrimarySearch(e.target.value)}
                  placeholder="Optional: quick-search verified player by name, email, or DUPR ID..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-lime"
                />
              </div>
              {addPrimarySearch.trim() && (
                <div className="rounded-xl border border-slate-800 bg-slate-950 divide-y divide-slate-800/80 max-h-32 overflow-y-auto">
                  {getFilteredVerifiedCandidates(addPrimarySearch, addPartnerEmail).map((u) => (
                    <button
                      key={u.uid || u.email}
                      type="button"
                      onClick={() => handleSelectAddVerified('primary', u)}
                      className="w-full px-3 py-2 text-left hover:bg-slate-900 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{u.name || u.email}</div>
                        <div className="text-[11px] text-slate-400 font-mono truncate">{u.email}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold shrink-0">
                        Autofill
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={addPrimaryName}
                    onChange={(e) => setAddPrimaryName(e.target.value)}
                    placeholder="Juan Dela Cruz"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={addPrimaryPhone}
                    onChange={(e) => setAddPrimaryPhone(e.target.value)}
                    placeholder="09171234567"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={addPrimaryEmail}
                    onChange={(e) => setAddPrimaryEmail(e.target.value)}
                    placeholder="player@example.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">DUPR ID (Optional)</label>
                  <input
                    type="text"
                    value={addPrimaryDupr}
                    onChange={(e) => setAddPrimaryDupr(e.target.value)}
                    placeholder="e.g. G7MKLM"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>
            </div>

            {/* Partner (+1) for Doubles */}
            {isDoubles && (
              <div className="space-y-3 pt-3 border-t border-slate-800">
                <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                  Partner (+1)
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={addPartnerSearch}
                    onChange={(e) => setAddPartnerSearch(e.target.value)}
                    placeholder="Optional: quick-search verified partner by name, email, or DUPR ID..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-lime"
                  />
                </div>
                {addPartnerSearch.trim() && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950 divide-y divide-slate-800/80 max-h-32 overflow-y-auto">
                    {getFilteredVerifiedCandidates(addPartnerSearch, addPrimaryEmail).map((u) => (
                      <button
                        key={u.uid || u.email}
                        type="button"
                        onClick={() => handleSelectAddVerified('partner', u)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-900 flex items-center justify-between gap-2 text-xs cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{u.name || u.email}</div>
                          <div className="text-[11px] text-slate-400 font-mono truncate">{u.email}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold shrink-0">
                          Autofill
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner Full Name *</label>
                    <input
                      type="text"
                      required
                      value={addPartnerName}
                      onChange={(e) => setAddPartnerName(e.target.value)}
                      placeholder="Maria Santos"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner Phone Number *</label>
                    <input
                      type="tel"
                      required
                      value={addPartnerPhone}
                      onChange={(e) => setAddPartnerPhone(e.target.value)}
                      placeholder="09189998888"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner Email Address *</label>
                    <input
                      type="email"
                      required
                      value={addPartnerEmail}
                      onChange={(e) => setAddPartnerEmail(e.target.value)}
                      placeholder="partner@example.com"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner DUPR ID (Optional)</label>
                    <input
                      type="text"
                      value={addPartnerDupr}
                      onChange={(e) => setAddPartnerDupr(e.target.value)}
                      placeholder="e.g. G7MKLM"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={rosterActionBusy}
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={rosterActionBusy}
                className="px-5 py-2 rounded-xl bg-brand-lime text-dark-bg text-xs font-extrabold uppercase tracking-wider hover:bg-[#a6e224] cursor-pointer disabled:opacity-50"
              >
                {rosterActionBusy ? 'Adding...' : isDoubles ? 'Add Team' : 'Add Player'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QR Code Modal */}
      {isQrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="glass-panel border border-slate-800 rounded-3xl max-w-sm w-full p-6 bg-dark-bg text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <QrCode className="w-4 h-4 text-brand-lime" /> Tournament QR Code
              </h3>
              <button
                type="button"
                onClick={() => setIsQrModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-white p-3 rounded-2xl inline-block">
              <img src={qrImageUrl} alt="Tournament QR Code" className="w-56 h-56" />
            </div>
            <p className="text-xs text-slate-400 break-all">{publicUrl}</p>
            <button
              type="button"
              onClick={handleCopy}
              className="w-full py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider cursor-pointer"
            >
              {copied ? 'Link Copied!' : 'Copy Registration Link'}
            </button>
          </div>
        </div>
      )}

      {/* JSON Inspector Modal */}
      {isJsonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="glass-panel border border-slate-800 rounded-3xl max-w-2xl w-full p-6 bg-dark-bg space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileCode className="w-4 h-4 text-brand-lime" /> Tournament JSON
              </h3>
              <button
                type="button"
                onClick={() => setIsJsonModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-emerald-300 font-mono">
              {JSON.stringify(tournament, null, 2)}
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyJson}
                className="px-4 py-2 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider cursor-pointer"
              >
                {jsonCopied ? 'Copied JSON!' : 'Copy JSON'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Event Confirmation Modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="glass-panel border border-red-900/40 rounded-3xl max-w-md w-full p-6 bg-dark-bg space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Ban className="w-5 h-5 text-red-400" /> Cancel Tournament
              </h3>
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Are you sure you want to mark <strong className="text-white">{tournament.name}</strong> as{' '}
              <span className="text-red-400 font-bold">Cancelled</span>?
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
              >
                Keep Event
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onCancelTournament(tournament);
                  setIsCancelModalOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
