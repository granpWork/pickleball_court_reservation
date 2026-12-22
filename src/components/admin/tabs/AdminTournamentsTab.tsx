import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Plus,
  Search,
  Calendar,
  Clock,
  Users,
  Edit2,
  Trash2,
  Share2,
  Check,
  MapPin,
  ShieldCheck,
  ExternalLink,
  QrCode,
  Copy,
  FileCode,
  X,
} from 'lucide-react';
import type {
  TournamentEvent,
  TournamentRegistration,
  TournamentType,
  UserAccount,
  UserPermissions,
} from '../adminTypes';
import { AdminTournamentDetailsPage } from './AdminTournamentDetailsPage';

interface AdminTournamentsTabProps {
  tournaments: TournamentEvent[];
  registrations: TournamentRegistration[];
  selectedTournament: TournamentEvent | null;
  onSelectTournament: (tournament: TournamentEvent | null) => void;
  onOpenCreatePage: () => void;
  onOpenEditPage: (tournament: TournamentEvent) => void;
  onDuplicateTournament: (tournament: TournamentEvent) => void;
  onCancelTournament: (tournament: TournamentEvent) => Promise<void> | void;
  onDeleteTournament: (tournament: TournamentEvent) => void;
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
  userPermissions: UserPermissions;
  isSuperAdmin: boolean;
}

const TOURNAMENT_TYPE_OPTIONS: ('all' | TournamentType)[] = [
  'all',
  'Mini Tournament',
  'Club Tournament',
  'Open / Major Tournament',
  'Charity / Exhibition',
];

export const AdminTournamentsTab: React.FC<AdminTournamentsTabProps> = ({
  tournaments,
  registrations,
  selectedTournament,
  onSelectTournament,
  onOpenCreatePage,
  onOpenEditPage,
  onDuplicateTournament,
  onCancelTournament,
  onDeleteTournament,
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
  userPermissions,
  isSuperAdmin,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TournamentType>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrTournament, setQrTournament] = useState<TournamentEvent | null>(null);
  const [jsonTournament, setJsonTournament] = useState<TournamentEvent | null>(null);
  const [jsonCopied, setJsonCopied] = useState(false);

  const canModify = !isSuperAdmin && userPermissions.canManageTournaments !== false;

  const filteredTournaments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tournaments
      .filter((t) => {
        if (typeFilter !== 'all' && t.tournamentType !== typeFilter) return false;
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.tournamentType.toLowerCase().includes(q) ||
          (t.location || '').toLowerCase().includes(q) ||
          (t.companyName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
  }, [tournaments, searchQuery, typeFilter]);

  const getTournamentRegs = (tournamentId: string) =>
    registrations.filter((r) => r.tournamentId === tournamentId && r.status !== 'cancelled');

  const getPublicUrl = (tournamentId: string) =>
    `${typeof window !== 'undefined' ? window.location.origin : ''}/?tournamentId=${encodeURIComponent(tournamentId)}`;

  const handleCopy = (id: string) => {
    onCopyShareLink(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleOpenPublicDetails = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(getPublicUrl(id), '_blank', 'noopener,noreferrer');
  };

  if (selectedTournament) {
    return (
      <AdminTournamentDetailsPage
        tournament={selectedTournament}
        registrations={getTournamentRegs(selectedTournament.id)}
        canModify={canModify}
        onBack={() => onSelectTournament(null)}
        onEdit={onOpenEditPage}
        onDuplicate={onDuplicateTournament}
        onCancelTournament={onCancelTournament}
        onDelete={onDeleteTournament}
        onToggleStatus={onToggleStatus}
        onCopyShareLink={onCopyShareLink}
        onViewReceipt={onViewReceipt}
        onUpdateRegistration={onUpdateRegistration}
        onDeleteRegistration={onDeleteRegistration}
        onAddRegistration={onAddRegistration}
        onCreateMatchMatrix={onCreateMatchMatrix}
        verifiedUsers={verifiedUsers}
        onNavigateToCheckouts={onNavigateToCheckouts}
        formatEventDateLong={formatEventDateLong}
        formatTime12h={formatTime12h}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Action & Filter Bar */}
      <div className="glass-panel border border-slate-800 rounded-3xl p-4 sm:p-5 bg-slate-900/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tournaments by name, type, or location..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-lime"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TournamentType)}
            className="px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-slate-200 focus:outline-none focus:border-brand-lime cursor-pointer"
          >
            {TOURNAMENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'all' ? 'All Tournament Types' : opt}
              </option>
            ))}
          </select>
        </div>

        {canModify ? (
          <button
            type="button"
            onClick={onOpenCreatePage}
            className="px-5 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-lime/10 active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Tournament</span>
          </button>
        ) : (
          <span className="text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-2 rounded-xl">
            Read-Only Monitoring
          </span>
        )}
      </div>

      {/* Tournament List Grid */}
      {filteredTournaments.length === 0 ? (
        <div className="glass-panel border border-slate-800 rounded-3xl p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto">
            <Trophy className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">No Tournaments Found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              {tournaments.length === 0
                ? 'Create your first Mini Tournament or Club Tournament with Singles/Doubles divisions, entry fee, and poster.'
                : 'No tournaments match your current search or type filter.'}
            </p>
          </div>
          {canModify && tournaments.length === 0 && (
            <button
              type="button"
              onClick={onOpenCreatePage}
              className="px-5 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Tournament</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredTournaments.map((tournament) => {
            const regs = getTournamentRegs(tournament.id);
            const filledSpots = regs.reduce((sum, r) => sum + (r.totalPlayers || 1), 0);
            const isDraft = tournament.status === 'draft';
            const isCancelled = tournament.status === 'cancelled';

            return (
              <div
                key={tournament.id}
                onClick={() => onSelectTournament(tournament)}
                className="glass-panel border border-slate-800 hover:border-brand-lime/50 rounded-3xl p-5 flex flex-col justify-between transition-all shadow-lg bg-slate-900/40 cursor-pointer group"
              >
                <div>
                  {/* Poster Preview */}
                  <div className="w-full aspect-[16/9] rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden relative mb-4">
                    {tournament.posterImageUrl ? (
                      <img
                        src={tournament.posterImageUrl}
                        alt={tournament.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-600 gap-2">
                        <Trophy className="w-9 h-9 text-amber-400/50" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">No Poster</span>
                      </div>
                    )}

                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/85 backdrop-blur border border-amber-500/40 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                        {tournament.tournamentType}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/85 backdrop-blur border border-cyan-500/40 text-cyan-300 text-[10px] font-black uppercase tracking-wider">
                        {tournament.matchFormat === 'doubles' ? 'Doubles (+1 Partner)' : 'Singles'}
                      </span>
                      {tournament.isDupr && (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500 text-dark-bg text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> DUPR
                        </span>
                      )}
                    </div>

                    <div className="absolute top-2.5 right-2.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          isCancelled
                            ? 'bg-red-500/20 border-red-500/40 text-red-300'
                            : isDraft
                            ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                            : 'bg-brand-lime/20 border-brand-lime/40 text-brand-lime'
                        }`}
                      >
                        {isCancelled ? 'Cancelled' : isDraft ? 'Draft' : 'Live'}
                      </span>
                    </div>
                  </div>

                  {/* Title & Price */}
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <h4 className="text-lg font-bold text-white group-hover:text-brand-lime transition-colors leading-snug">
                      {tournament.name}
                    </h4>
                    <span className="px-2.5 py-1 rounded-xl bg-brand-lime/15 border border-brand-lime/30 text-brand-lime text-xs font-black shrink-0">
                      {tournament.entryPrice > 0 ? `₱${tournament.entryPrice.toLocaleString()}` : 'FREE'}
                    </span>
                  </div>

                  {tournament.companyName && (
                    <p className="text-[11px] font-semibold text-slate-400 mb-3">{tournament.companyName}</p>
                  )}

                  {/* Metadata */}
                  <div className="space-y-1.5 text-xs text-slate-300 mb-4">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      <span>{formatEventDateLong(tournament.eventDate)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      <span>
                        {formatTime12h(tournament.startTime)} - {formatTime12h(tournament.endTime)}
                      </span>
                    </div>
                    {tournament.location && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                        <span className="truncate">{tournament.location}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      <span>
                        {filledSpots} / {tournament.maxPlayers} Players
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions (matching Open Play Event Card) */}
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTournament(tournament);
                      }}
                      className="py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-brand-lime text-xs font-bold cursor-pointer"
                    >
                      Entries ({regs.length})
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleOpenPublicDetails(tournament.id, e)}
                      title="Preview public registration page in a new tab"
                      className="py-2 px-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-brand-lime transition-all cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopy(tournament.id);
                      }}
                      className="py-2 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-brand-lime transition-all font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedId === tournament.id ? (
                        <Check className="w-3.5 h-3.5 text-brand-lime" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-brand-lime" />
                      )}
                      <span>{copiedId === tournament.id ? 'Copied' : 'Share'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQrTournament(tournament);
                      }}
                      title="Share via QR Code"
                      className="py-2 px-2.5 rounded-xl bg-brand-lime/10 border border-brand-lime/30 text-brand-lime hover:bg-brand-lime hover:text-dark-bg transition-all cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>

                    {canModify && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateTournament(tournament);
                        }}
                        title="Duplicate tournament"
                        className="py-2 px-2.5 rounded-xl bg-purple-950/30 border border-purple-800/40 text-purple-300 hover:bg-purple-900 transition-all cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/40">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setJsonTournament(tournament);
                      }}
                      title="Generate JSON Data"
                      className="py-1.5 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-brand-lime transition-all text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileCode className="w-3.5 h-3.5 text-brand-lime" />
                      <span>Generate JSON</span>
                    </button>

                    {canModify ? (
                      <div className="flex items-center gap-1.5">
                        {!isCancelled && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleStatus(tournament);
                            }}
                            className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-all ${
                              isDraft
                                ? 'bg-brand-lime/15 border-brand-lime/40 text-brand-lime hover:bg-brand-lime/25'
                                : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                            }`}
                          >
                            {isDraft ? 'Publish' : 'Set Draft'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenEditPage(tournament);
                          }}
                          className="py-1.5 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-all text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTournament(tournament);
                          }}
                          aria-label={`Delete ${tournament.name}`}
                          className="p-2 rounded-xl bg-red-950/30 border border-red-900/40 text-red-400 hover:bg-red-900/50 hover:text-red-300 transition-all cursor-pointer"
                          title="Delete Tournament"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-500 italic px-2">
                        Super Admin (Read-Only)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* QR Code Modal (from Card) */}
      {qrTournament && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="glass-panel border border-slate-800 rounded-3xl max-w-sm w-full p-6 bg-dark-bg text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <QrCode className="w-4 h-4 text-brand-lime" /> {qrTournament.name}
              </h3>
              <button
                type="button"
                onClick={() => setQrTournament(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-white p-3 rounded-2xl inline-block">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(getPublicUrl(qrTournament.id))}`}
                alt="Tournament QR Code"
                className="w-56 h-56"
              />
            </div>
            <p className="text-xs text-slate-400 break-all">{getPublicUrl(qrTournament.id)}</p>
            <button
              type="button"
              onClick={() => handleCopy(qrTournament.id)}
              className="w-full py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider cursor-pointer"
            >
              {copiedId === qrTournament.id ? 'Link Copied!' : 'Copy Registration Link'}
            </button>
          </div>
        </div>
      )}

      {/* Generate JSON Modal (from Card) */}
      {jsonTournament && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="glass-panel border border-slate-800 rounded-3xl max-w-2xl w-full p-6 bg-dark-bg space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileCode className="w-4 h-4 text-brand-lime" /> {jsonTournament.name} — JSON
              </h3>
              <button
                type="button"
                onClick={() => setJsonTournament(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-emerald-300 font-mono text-left">
              {JSON.stringify(jsonTournament, null, 2)}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  try {
                    navigator.clipboard?.writeText(JSON.stringify(jsonTournament, null, 2));
                    setJsonCopied(true);
                    setTimeout(() => setJsonCopied(false), 2000);
                  } catch (e) {}
                }}
                className="px-4 py-2 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider cursor-pointer"
              >
                {jsonCopied ? 'Copied JSON!' : 'Copy JSON'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
