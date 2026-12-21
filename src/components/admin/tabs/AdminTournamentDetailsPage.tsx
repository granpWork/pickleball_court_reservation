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
} from 'lucide-react';
import type { TournamentEvent, TournamentRegistration } from '../adminTypes';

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
  onNavigateToCheckouts,
  formatEventDateLong,
  formatTime12h,
}) => {
  const [copied, setCopied] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [editingReg, setEditingReg] = useState<TournamentRegistration | null>(null);
  const [deletingReg, setDeletingReg] = useState<TournamentRegistration | null>(null);
  const [editPrimaryName, setEditPrimaryName] = useState('');
  const [editPrimaryEmail, setEditPrimaryEmail] = useState('');
  const [editPrimaryPhone, setEditPrimaryPhone] = useState('');
  const [editPrimaryDupr, setEditPrimaryDupr] = useState('');
  const [editPartnerName, setEditPartnerName] = useState('');
  const [editPartnerEmail, setEditPartnerEmail] = useState('');
  const [editPartnerPhone, setEditPartnerPhone] = useState('');
  const [editPartnerDupr, setEditPartnerDupr] = useState('');
  const [rosterActionBusy, setRosterActionBusy] = useState(false);
  const [rosterEditError, setRosterEditError] = useState<string | null>(null);

  const openEditRegModal = (reg: TournamentRegistration) => {
    setRosterEditError(null);
    setEditingReg(reg);
    setEditPrimaryName(reg.primaryPlayer.name || '');
    setEditPrimaryEmail(reg.primaryPlayer.email || '');
    setEditPrimaryPhone(reg.primaryPlayer.phone || '');
    setEditPrimaryDupr(reg.primaryPlayer.duprId || '');
    setEditPartnerName(reg.partnerPlayer?.name || '');
    setEditPartnerEmail(reg.partnerPlayer?.email || '');
    setEditPartnerPhone(reg.partnerPlayer?.phone || '');
    setEditPartnerDupr(reg.partnerPlayer?.duprId || '');
  };

  const handleSaveRosterEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReg || !onUpdateRegistration) return;
    setRosterEditError(null);
    if (!editPrimaryName.trim() || !editPrimaryEmail.trim() || !editPrimaryPhone.trim()) {
      setRosterEditError('Primary player name, email, and phone are required.');
      return;
    }
    const hasPartnerSection = Boolean(editingReg.partnerPlayer || tournament.matchFormat === 'doubles');
    if (hasPartnerSection && (!editPartnerName.trim() || !editPartnerEmail.trim() || !editPartnerPhone.trim())) {
      setRosterEditError('Partner name, email, and phone are required for doubles entries.');
      return;
    }
    if (
      hasPartnerSection &&
      editPartnerEmail.trim().toLowerCase() === editPrimaryEmail.trim().toLowerCase()
    ) {
      setRosterEditError('Partner email must be different from primary player email.');
      return;
    }

    setRosterActionBusy(true);
    try {
      const updatedReg: TournamentRegistration = {
        ...editingReg,
        primaryPlayer: {
          ...editingReg.primaryPlayer,
          name: editPrimaryName.trim(),
          email: editPrimaryEmail.trim().toLowerCase(),
          phone: editPrimaryPhone.trim(),
          ...(editPrimaryDupr.trim() ? { duprId: editPrimaryDupr.trim() } : { duprId: undefined }),
        },
        ...(hasPartnerSection
          ? {
              partnerPlayer: {
                ...(editingReg.partnerPlayer || {
                  name: '',
                  email: '',
                  phone: '',
                  isRegisteredUser: false,
                  emailVerified: false,
                }),
                name: editPartnerName.trim(),
                email: editPartnerEmail.trim().toLowerCase(),
                phone: editPartnerPhone.trim(),
                ...(editPartnerDupr.trim() ? { duprId: editPartnerDupr.trim() } : { duprId: undefined }),
              },
            }
          : {}),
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

              {/* Description & Guidelines */}
              {tournament.description && (
                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-brand-lime">
                    Description &amp; Prizes
                  </div>
                  <FormattedText
                    content={tournament.description}
                    className="text-xs text-slate-300 leading-relaxed"
                  />
                </div>
              )}

              {tournament.guidelines && (
                <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-brand-lime flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Tournament Guidelines &amp; Rules
                  </div>
                  <FormattedText
                    content={tournament.guidelines}
                    className="text-xs text-slate-300 leading-relaxed"
                  />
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

      {/* Edit Roster Entry Modal */}
      {editingReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <form
            onSubmit={handleSaveRosterEdit}
            className="glass-panel border border-slate-800 rounded-3xl max-w-lg w-full p-6 bg-dark-bg space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-brand-lime" /> Edit Team / Player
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

            <div className="space-y-3">
              <div className="text-[11px] font-black uppercase tracking-wider text-brand-lime">
                Primary Player
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editPrimaryName}
                    onChange={(e) => setEditPrimaryName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={editPrimaryPhone}
                    onChange={(e) => setEditPrimaryPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">Email *</label>
                  <input
                    type="email"
                    required
                    value={editPrimaryEmail}
                    onChange={(e) => setEditPrimaryEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-400 font-bold">DUPR ID</label>
                  <input
                    type="text"
                    value={editPrimaryDupr}
                    onChange={(e) => setEditPrimaryDupr(e.target.value)}
                    placeholder="e.g. G7MKLM"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                  />
                </div>
              </div>
            </div>

            {(editingReg.partnerPlayer || tournament.matchFormat === 'doubles') && (
              <div className="space-y-3 pt-3 border-t border-slate-800">
                <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                  Partner (+1)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner Name *</label>
                    <input
                      type="text"
                      required
                      value={editPartnerName}
                      onChange={(e) => setEditPartnerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner Mobile *</label>
                    <input
                      type="tel"
                      required
                      value={editPartnerPhone}
                      onChange={(e) => setEditPartnerPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner Email *</label>
                    <input
                      type="email"
                      required
                      value={editPartnerEmail}
                      onChange={(e) => setEditPartnerEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-brand-lime"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-bold">Partner DUPR ID</label>
                    <input
                      type="text"
                      value={editPartnerDupr}
                      onChange={(e) => setEditPartnerDupr(e.target.value)}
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
                onClick={() => setEditingReg(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={rosterActionBusy}
                className="px-5 py-2 rounded-xl bg-brand-lime text-dark-bg text-xs font-extrabold uppercase tracking-wider hover:bg-[#a6e224] cursor-pointer disabled:opacity-50"
              >
                {rosterActionBusy ? 'Saving...' : 'Save Changes'}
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
