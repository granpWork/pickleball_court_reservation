import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Trophy,
  Check,
  Loader2,
  Upload,
  X,
  ShieldCheck,
  ChevronDown,
  FileText,
} from 'lucide-react';
import type {
  Court,
  GcashAccount,
  TournamentEvent,
  TournamentMatchFormat,
  TournamentType,
} from '../adminTypes';
import { OpenPlayRulesPostersManager } from './openplay/OpenPlayRulesPostersManager';

interface AdminTournamentFormPageProps {
  editingTournament: TournamentEvent | null;
  duplicateFrom?: TournamentEvent | null;
  courts: Court[];
  personalAccounts: GcashAccount[];
  globalGcashName?: string;
  globalGcashNumber?: string;
  defaultLocation: string;
  isSubmitting: boolean;
  onBack: () => void;
  onSave: (data: {
    name: string;
    tournamentType: TournamentType;
    matchFormat: TournamentMatchFormat;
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
  }) => Promise<void> | void;
}

const TOURNAMENT_TYPES: TournamentType[] = [
  'Mini Tournament',
  'Club Tournament',
  'Open / Major Tournament',
  'Charity / Exhibition',
];

function buildHalfHourTimeOptions(): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  for (let h = 5; h <= 23; h++) {
    for (const m of [0, 30]) {
      const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      const label = `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
      options.push({ value, label });
    }
  }
  return options;
}

export const AdminTournamentFormPage: React.FC<AdminTournamentFormPageProps> = ({
  editingTournament,
  duplicateFrom = null,
  courts,
  personalAccounts,
  globalGcashName = '',
  globalGcashNumber = '',
  defaultLocation,
  isSubmitting,
  onBack,
  onSave,
}) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = tomorrowDate.toISOString().split('T')[0];
  const source = editingTournament || duplicateFrom;
  const timeOptions = useMemo(() => buildHalfHourTimeOptions(), []);

  const [name, setName] = useState(
    editingTournament ? editingTournament.name : duplicateFrom ? `${duplicateFrom.name} (Copy)` : ''
  );
  const [tournamentType, setTournamentType] = useState<TournamentType>(
    source?.tournamentType || 'Mini Tournament'
  );
  const [matchFormat, setMatchFormat] = useState<TournamentMatchFormat>(
    source?.matchFormat || 'doubles'
  );
  const [eventDate, setEventDate] = useState(
    editingTournament?.eventDate || (duplicateFrom ? tomorrowStr : todayStr)
  );
  const [startTime, setStartTime] = useState(source?.startTime || '08:00');
  const [endTime, setEndTime] = useState(source?.endTime || '17:00');
  const [maxPlayers, setMaxPlayers] = useState<number>(source?.maxPlayers ?? 16);
  const [entryPrice, setEntryPrice] = useState<number>(source?.entryPrice ?? 500);
  const [location, setLocation] = useState(source?.location || defaultLocation || '');
  const [description, setDescription] = useState(source?.description || '');
  const [guidelines, setGuidelines] = useState(source?.guidelines || '');
  const [posterImageUrl, setPosterImageUrl] = useState<string | undefined>(
    source?.posterImageUrl
  );
  const [rulesPosterUrls, setRulesPosterUrls] = useState<string[]>(
    Array.isArray(source?.rulesPosterUrls) ? source.rulesPosterUrls.slice(0, 3) : []
  );
  const [posterDragActive, setPosterDragActive] = useState(false);
  const [isGcashDropdownOpen, setIsGcashDropdownOpen] = useState(false);

  const [courtIds, setCourtIds] = useState<string[]>(
    source?.courtIds && source.courtIds.length > 0
      ? source.courtIds
      : courts.length === 1
      ? [courts[0].id]
      : []
  );
  const [gcashAccountId, setGcashAccountId] = useState(
    source?.gcashAccountId || personalAccounts[0]?.id || 'global'
  );
  const [isDupr, setIsDupr] = useState<boolean>(Boolean(source?.isDupr));
  const [status, setStatus] = useState<'draft' | 'active'>(
    editingTournament?.status === 'draft' ? 'draft' : editingTournament ? 'active' : 'draft'
  );
  const [formError, setFormError] = useState<string | null>(null);

  const processPosterFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 1200;
        let width = img.width;
        let height = img.height;
        if (width > MAX_WIDTH) {
          height = (height * MAX_WIDTH) / width;
          width = MAX_WIDTH;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
        setPosterImageUrl(compressedBase64);
      };
    };
    reader.readAsDataURL(file);
  };

  const toggleCourt = (id: string) => {
    setCourtIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const selectedGcashLabel = (() => {
    if (gcashAccountId === 'global' && (globalGcashName || globalGcashNumber)) {
      return `${globalGcashName || 'Global Account'} — (${globalGcashNumber}) [Global Fallback]`;
    }
    const found = personalAccounts.find((a) => a.id === gcashAccountId);
    if (found) {
      return `${found.paymentName ? `${found.paymentName} — ` : ''}${found.gcashName} (${found.gcashNumber})`;
    }
    if (personalAccounts.length > 0) {
      const first = personalAccounts[0];
      return `${first.paymentName ? `${first.paymentName} — ` : ''}${first.gcashName} (${first.gcashNumber})`;
    }
    if (globalGcashName || globalGcashNumber) {
      return `${globalGcashName || 'Global Account'} — (${globalGcashNumber}) [Global Fallback]`;
    }
    return 'Select GCash Payment Destination';
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError('Tournament Name is required.');
      return;
    }
    if (!eventDate) {
      setFormError('Tournament Date is required.');
      return;
    }
    if (maxPlayers < 2) {
      setFormError('Max Players must be at least 2.');
      return;
    }
    if (entryPrice < 0) {
      setFormError('Entry Price cannot be negative.');
      return;
    }

    await onSave({
      name: name.trim(),
      tournamentType,
      matchFormat,
      eventDate,
      startTime,
      endTime,
      maxPlayers: Number(maxPlayers),
      entryPrice: Number(entryPrice),
      location: location.trim(),
      description: description.trim(),
      guidelines: guidelines.trim() || undefined,
      posterImageUrl,
      rulesPosterUrls: rulesPosterUrls.slice(0, 3),
      courtIds,
      gcashAccountId,
      isDupr,
      status,
    });
  };

  return (
    <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-8 w-full text-left shadow-2xl bg-dark-bg animate-fade-in">
      {/* Dedicated Page Header */}
      <div className="pb-4 border-b border-dark-border mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-brand-lime transition-colors mb-3 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Tournaments</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2 truncate">
              <Trophy className="w-5 h-5 text-brand-lime shrink-0" />
              <span className="truncate">
                {editingTournament ? 'Edit Tournament' : 'Create Tournament'}
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Configure tournament type, Singles/Doubles format, DUPR requirement, schedule, entry price, guidelines, and poster.
            </p>
          </div>

          <div
            onClick={() => setStatus((prev) => (prev === 'draft' ? 'active' : 'draft'))}
            className="flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-2xl shadow-inner cursor-pointer select-none hover:border-slate-700 transition-all shrink-0 self-start sm:self-auto"
          >
            <span
              className={`text-[10px] font-black uppercase tracking-wider ${
                status === 'draft' ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              Draft
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setStatus((prev) => (prev === 'draft' ? 'active' : 'draft'));
              }}
              aria-label="Toggle Draft or Live status"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-all cursor-pointer border ${
                status === 'active'
                  ? 'bg-brand-lime border-brand-lime shadow-[0_0_10px_rgba(181,245,41,0.3)]'
                  : 'bg-slate-950 border-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  status === 'active' ? 'translate-x-6 bg-dark-bg' : 'translate-x-1 bg-amber-400'
                }`}
              />
            </button>
            <span
              className={`text-[10px] font-black uppercase tracking-wider ${
                status === 'active' ? 'text-brand-lime' : 'text-slate-400'
              }`}
            >
              Live
            </span>
          </div>
        </div>
      </div>

      {formError && (
        <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-800/60 text-xs text-red-300 font-semibold">
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Tournament Name */}
          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="tournament-name" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Tournament Name *
            </label>
            <input
              id="tournament-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend Mini Smash Cup"
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            />
          </div>

          {/* Tournament Type */}
          <div className="space-y-1.5">
            <label htmlFor="tournament-type" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Tournament Type *
            </label>
            <select
              id="tournament-type"
              value={tournamentType}
              onChange={(e) => setTournamentType(e.target.value as TournamentType)}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            >
              {TOURNAMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          {/* Match Format: Singles vs Doubles (Required) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Division Format (Single or Double) *
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMatchFormat('singles')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  matchFormat === 'singles'
                    ? 'bg-brand-lime/15 border-brand-lime text-brand-lime'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Single (1 Player)
              </button>
              <button
                type="button"
                onClick={() => setMatchFormat('doubles')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  matchFormat === 'doubles'
                    ? 'bg-brand-lime/15 border-brand-lime text-brand-lime'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Double (Player +1 Partner)
              </button>
            </div>
          </div>

          {/* Date */}
          <div className="space-y-1.5">
            <label htmlFor="tournament-date" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Date *
            </label>
            <input
              id="tournament-date"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            />
          </div>

          {/* Start Time & End Time Dropdowns (30-min increments) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="tournament-start-time" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Start Time *
              </label>
              <select
                id="tournament-start-time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime cursor-pointer"
              >
                {timeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="tournament-end-time" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                End Time *
              </label>
              <select
                id="tournament-end-time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime cursor-pointer"
              >
                {timeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Max Players */}
          <div className="space-y-1.5">
            <label htmlFor="tournament-max-players" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Max Players *
            </label>
            <input
              id="tournament-max-players"
              type="number"
              min={2}
              required
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            />
          </div>

          {/* Entry Price */}
          <div className="space-y-1.5">
            <label htmlFor="tournament-entry-price" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Entry Price (₱ per Player) *
            </label>
            <input
              id="tournament-entry-price"
              type="number"
              min={0}
              required
              value={entryPrice}
              onChange={(e) => setEntryPrice(Number(e.target.value))}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            />
          </div>

          {/* Location */}
          <div className="space-y-1.5">
            <label htmlFor="tournament-location" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Venue Location
            </label>
            <input
              id="tournament-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Venue address"
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            />
          </div>

          {/* Payment GCash Account Dropdown (Matching Open Play with Title/Item Name) */}
          <div className="space-y-1.5 relative">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Payment GCash Account
            </label>
            <button
              type="button"
              onClick={() => setIsGcashDropdownOpen((prev) => !prev)}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-brand-lime text-sm text-white flex items-center justify-between gap-2 cursor-pointer transition-all text-left"
            >
              <span className="truncate font-semibold text-xs sm:text-sm">{selectedGcashLabel}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                  isGcashDropdownOpen ? 'rotate-180 text-brand-lime' : ''
                }`}
              />
            </button>

            {isGcashDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsGcashDropdownOpen(false)} />
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-1.5 z-50 animate-fade-in space-y-0.5 max-h-60 overflow-y-auto custom-scrollbar">
                  {personalAccounts.map((acc) => {
                    const labelText = `${acc.paymentName ? `${acc.paymentName} — ` : ''}${acc.gcashName} (${acc.gcashNumber})`;
                    const isSelected =
                      gcashAccountId === acc.id ||
                      (!gcashAccountId && personalAccounts[0]?.id === acc.id);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setGcashAccountId(acc.id);
                          setIsGcashDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-brand-lime/10 text-brand-lime font-black'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{labelText}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />}
                      </button>
                    );
                  })}
                  {(globalGcashName || globalGcashNumber || personalAccounts.length === 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setGcashAccountId('global');
                        setIsGcashDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between cursor-pointer transition-all ${
                        gcashAccountId === 'global'
                          ? 'bg-brand-lime/10 text-brand-lime font-black'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">
                        {globalGcashName || 'Global / Default Venue GCash'}
                        {globalGcashNumber ? ` — (${globalGcashNumber})` : ''} [Global Fallback]
                      </span>
                      {gcashAccountId === 'global' && (
                        <Check className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                      )}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* DUPR Account Required Toggle */}
          <div className="md:col-span-2 p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">
                  Require DUPR Account
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  When enabled, both the primary player and partner (in Doubles) must provide their DUPR ID to register.
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={isDupr}
                onChange={(e) => setIsDupr(e.target.checked)}
                className="w-4 h-4 rounded border-slate-700 accent-[#a6e224] cursor-pointer"
              />
              <span className="text-xs font-bold text-amber-300">{isDupr ? 'Required' : 'Optional'}</span>
            </label>
          </div>

          {/* Courts Multi-Select */}
          {courts.length > 0 && (
            <div className="md:col-span-2 space-y-2">
              <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Assigned Courts
              </label>
              <div className="flex flex-wrap gap-2">
                {courts.map((court) => {
                  const selected = courtIds.includes(court.id);
                  return (
                    <button
                      key={court.id}
                      type="button"
                      onClick={() => toggleCourt(court.id)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        selected
                          ? 'bg-brand-lime/15 border-brand-lime text-brand-lime'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {court.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="tournament-description" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Description &amp; Prizes
            </label>
            <textarea
              id="tournament-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tournament overview, prizes, and format highlights..."
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            />
          </div>

          {/* Tournament Guidelines Text Field */}
          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="tournament-guidelines" className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-brand-lime" />
              <span>Tournament Guidelines &amp; Rules</span>
            </label>
            <textarea
              id="tournament-guidelines"
              rows={3}
              value={guidelines}
              onChange={(e) => setGuidelines(e.target.value)}
              placeholder="Check-in time, match scoring rules, dress code, cancellation policy..."
              className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-brand-lime"
            />
          </div>

          {/* Poster Image Upload (Matching Open Play Creation Event Style) */}
          <div className="space-y-3 md:col-span-2 text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <label className="text-xs font-extrabold text-white uppercase tracking-wider">
                Poster Image Upload <span className="text-slate-500 font-normal">(Optional)</span>
              </label>
              <span className="text-[11px] font-bold text-slate-400">
                {posterImageUrl ? '1 Banner Image Active' : 'No poster selected'}
              </span>
            </div>

            <div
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
                  processPosterFile(e.dataTransfer.files[0]);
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
              <span className="text-xs font-bold text-slate-300 text-center">
                Drag &amp; Drop Tournament Poster image here
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5 mb-2.5">
                Or choose an image file from your device
              </span>

              <label className="px-4 py-2 bg-slate-800 border border-slate-700 text-white rounded-lg text-xs font-bold hover:bg-slate-750 transition-all cursor-pointer flex items-center gap-1.5 shadow-sm">
                <Upload className="w-3.5 h-3.5 text-brand-lime" />
                <span>{posterImageUrl ? 'Change Poster File' : 'Browse Poster File'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files?.[0] && processPosterFile(e.target.files[0])}
                  className="hidden"
                />
              </label>
            </div>

            {posterImageUrl && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
                  Active Tournament Poster Preview
                </span>
                <div className="relative group rounded-xl overflow-hidden border border-brand-lime ring-2 ring-brand-lime/25 shadow-lg max-w-sm aspect-video bg-slate-950 flex items-center justify-center transition-all">
                  <img
                    src={posterImageUrl}
                    alt="Tournament poster preview"
                    className="w-full h-full object-cover select-none"
                  />

                  <div className="hidden sm:flex absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex-col justify-between p-2.5">
                    <div className="flex justify-between items-center w-full">
                      <span className="text-[10px] font-extrabold uppercase bg-brand-lime text-dark-bg px-2 py-0.5 rounded">
                        Event Banner
                      </span>
                      <button
                        type="button"
                        onClick={() => setPosterImageUrl(undefined)}
                        aria-label="Remove poster"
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
                          onChange={(e) => e.target.files?.[0] && processPosterFile(e.target.files[0])}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex sm:hidden items-center gap-2 mt-2">
                  <label className="flex-1 py-1.5 px-3 bg-slate-800 border border-slate-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3 h-3 text-brand-lime" />
                    <span>Replace</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => e.target.files?.[0] && processPosterFile(e.target.files[0])}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPosterImageUrl(undefined)}
                    className="py-1.5 px-3 rounded-lg bg-red-950/80 border border-red-900/40 text-red-400 text-[11px] font-bold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Rules & Guidelines Posters (Up to 3, matching Open Play) */}
          <div className="md:col-span-2">
            <OpenPlayRulesPostersManager
              posters={rulesPosterUrls}
              onChange={setRulesPosterUrls}
              maxPosters={3}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-dark-border flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-bold hover:bg-slate-800 transition-all cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-brand-lime text-dark-bg font-extrabold text-xs uppercase tracking-wider hover:bg-[#a6e224] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-lime/10 active:scale-95 disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin text-dark-bg" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>{editingTournament ? 'Save Changes' : 'Create Tournament'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
