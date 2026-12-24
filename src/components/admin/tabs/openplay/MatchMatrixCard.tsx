import React from 'react';
import {
  Trophy,
  Building2,
  CheckCircle2,
  RotateCcw,
  Edit2,
  Trash2,
  FileSpreadsheet,
  GripVertical,
  Lock,
} from 'lucide-react';
import type { OpenPlayMatch, OpenPlayMatchPlayer, OpenPlayMatchRosterItem } from '../../adminTypes';
import { DuprRatingBadge } from '../../../../utils/duprColorUtils';

interface MatchMatrixCardProps {
  match: OpenPlayMatch;
  rosterPool?: OpenPlayMatchRosterItem[];
  assignedCourts: string[];
  roundTitle: string;
  onInlineCourtChange: (matchId: string, newCourt: string) => void;
  onStartMatch: (matchId: string) => void;
  onCompleteMatch: (matchId: string) => void;
  onReopenMatch: (matchId: string) => void;
  onScoreDelta: (matchId: string, team: 'red' | 'blue', delta: number) => void;
  onDirectScoreChange: (matchId: string, team: 'red' | 'blue', val: string) => void;
  onDownloadSingleCsv: (match: OpenPlayMatch) => void;
  onEditMatch: (match: OpenPlayMatch) => void;
  onDeleteMatch: (match: OpenPlayMatch) => void;
  lockedPartners?: Record<string, string>;
  isReadOnly?: boolean;
  orientation?: 'auto' | 'horizontal';
  isDraggable?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onDragStart?: (e: React.DragEvent, matchId: string) => void;
  onDragOver?: (e: React.DragEvent, matchId: string) => void;
  onDragEnter?: (e: React.DragEvent, matchId: string) => void;
  onDragLeave?: (e: React.DragEvent, matchId: string) => void;
  onDrop?: (e: React.DragEvent, matchId: string) => void;
  onDragEnd?: (e: React.DragEvent) => void;
}

export const MatchMatrixCard: React.FC<MatchMatrixCardProps> = ({
  match: m,
  rosterPool = [],
  assignedCourts,
  roundTitle,
  onInlineCourtChange,
  onStartMatch,
  onCompleteMatch,
  onReopenMatch,
  onScoreDelta,
  onDirectScoreChange,
  onDownloadSingleCsv,
  onEditMatch,
  onDeleteMatch,
  lockedPartners,
  isReadOnly = false,
  orientation = 'auto',
  isDraggable = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDragEnter,
  onDragLeave,
  onDrop,
  onDragEnd,
}) => {
  const isHorizontal = orientation === 'horizontal';

  const resolvePlayer = (p: OpenPlayMatchPlayer): OpenPlayMatchPlayer => {
    if (!rosterPool.length) return p;
    const pBaseId = (p.id || '').replace(/-primary$/, '');
    const pName = (p.name || '').trim().toLowerCase();
    const matched = rosterPool.find((rp) => {
      const rpBaseId = (rp.id || '').replace(/-primary$/, '');
      if (p.id && rp.id && (rp.id === p.id || (pBaseId && rpBaseId === pBaseId))) return true;
      return Boolean(pName && rp.name && rp.name.trim().toLowerCase() === pName);
    });
    if (!matched) return p;
    return {
      ...p,
      name: matched.name || p.name,
      duprId: matched.duprId ?? p.duprId,
      adminDuprId: matched.adminDuprId ?? p.adminDuprId,
      duprRating: matched.duprRating ?? p.duprRating,
      adminDuprRating: matched.adminDuprRating ?? p.adminDuprRating,
      skillLevel: matched.skillLevel ?? p.skillLevel,
    };
  };

  const isRedLocked =
    m.teamRed.players.length === 2 &&
    Boolean(
      (m.teamRed.players[0].lockedPartnerId &&
        m.teamRed.players[0].lockedPartnerId === m.teamRed.players[1].id) ||
        (m.teamRed.players[1].lockedPartnerId &&
          m.teamRed.players[1].lockedPartnerId === m.teamRed.players[0].id) ||
        (lockedPartners &&
          lockedPartners[m.teamRed.players[0].id] === m.teamRed.players[1].id)
    );

  const isBlueLocked =
    m.teamBlue.players.length === 2 &&
    Boolean(
      (m.teamBlue.players[0].lockedPartnerId &&
        m.teamBlue.players[0].lockedPartnerId === m.teamBlue.players[1].id) ||
        (m.teamBlue.players[1].lockedPartnerId &&
          m.teamBlue.players[1].lockedPartnerId === m.teamBlue.players[0].id) ||
        (lockedPartners &&
          lockedPartners[m.teamBlue.players[0].id] === m.teamBlue.players[1].id)
    );

  return (
    <div
      draggable={isDraggable && !isReadOnly}
      onDragStart={(e) => onDragStart?.(e, m.id)}
      onDragOver={(e) => onDragOver?.(e, m.id)}
      onDragEnter={(e) => onDragEnter?.(e, m.id)}
      onDragLeave={(e) => onDragLeave?.(e, m.id)}
      onDrop={(e) => onDrop?.(e, m.id)}
      onDragEnd={(e) => onDragEnd?.(e)}
      className={`@container min-w-0 overflow-hidden rounded-3xl border p-4 sm:p-5 transition-all duration-300 ease-out shadow-lg flex flex-col justify-between gap-3.5 relative ${
        isDragging
          ? 'opacity-40 scale-[0.98] border-dashed border-brand-lime shadow-2xl z-20 cursor-grabbing ring-2 ring-brand-lime/50'
          : isDragOver
          ? 'ring-2 ring-brand-lime shadow-2xl shadow-brand-lime/25 scale-[1.02] bg-slate-800/90 border-brand-lime z-10'
          : m.status === 'completed'
          ? 'bg-slate-900/40 border-slate-800/90 hover:border-slate-700'
          : m.status === 'in_progress'
          ? 'bg-gradient-to-b from-blue-950/45 via-slate-900 to-slate-950 border-blue-500/85 ring-2 ring-blue-500/50 shadow-2xl shadow-blue-500/20'
          : 'bg-slate-900/80 border-slate-800 hover:border-slate-700 hover:shadow-xl'
      }`}
    >
      {/* Live Ongoing Match Top Banner Strip */}
      {m.status === 'in_progress' && (
        <div className="-mx-4 -mt-4 sm:-mx-5 sm:-mt-5 mb-1 px-4 py-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 text-white flex items-center justify-between text-[11px] font-black uppercase tracking-wider shadow-md">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
            </span>
            <span>ONGOING LIVE MATCH</span>
          </div>
          <span className="font-mono text-[10px] bg-slate-950/70 px-2 py-0.5 rounded-full border border-white/20">
            📍 {m.courtName}
          </span>
        </div>
      )}

      {/* Card Header: Match Name, Round, Court Selector & Status */}
      <div className="flex items-start justify-between flex-wrap gap-2 text-xs pb-3 border-b border-slate-800/80 min-w-0">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            {isDraggable && !isReadOnly && (
              <div
                className="p-1 -ml-1 text-slate-500 hover:text-brand-lime hover:bg-slate-800/90 rounded-lg cursor-grab active:cursor-grabbing transition-colors shrink-0"
                title="Click and drag to reorder this game within the round"
                aria-label="Drag handle"
              >
                <GripVertical className="w-4 h-4" />
              </div>
            )}
            <span className="font-black text-sm text-white flex items-center gap-1.5 shrink-0">
              🎮 {m.matchName || `Game ${m.round}`}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-purple-950/60 border border-purple-800/60 text-purple-300 font-extrabold text-[10px] shrink-0">
              {roundTitle}
            </span>
            {m.wasReopened && (
              <span
                className="px-2 py-0.5 rounded-lg bg-amber-950/60 border border-amber-500/50 text-amber-300 font-extrabold text-[10px] flex items-center gap-1 shadow-sm shrink-0"
                title="This match was reopened for score adjustment."
              >
                <RotateCcw className="w-3 h-3 text-amber-400" /> Reopened
              </span>
            )}
          </div>
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            {m.gameType} ({m.targetPoints} pts)
          </div>
        </div>

        {/* Inline Court Assignment Selector */}
        <div className="flex items-center gap-1.5 shrink-0 bg-slate-950/90 border border-slate-800 rounded-xl px-2.5 py-1">
          <Building2 className="w-3.5 h-3.5 text-brand-lime shrink-0" />
          {isReadOnly ? (
            <span className="text-[11px] font-bold text-slate-300 font-mono">
              {m.courtName}
            </span>
          ) : (
            <select
              value={m.courtName}
              onChange={(e) => onInlineCourtChange(m.id, e.target.value)}
              className="bg-transparent text-[11px] font-bold text-brand-lime cursor-pointer focus:outline-none"
            >
              {assignedCourts.map((c, i) => (
                <option key={i} value={c} className="bg-slate-950 text-white">
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Card Body: Stacks vertically inside multi-column cards, switches to side-by-side only when card container >= 576px (@xl) */}
      <div
        className={`grid grid-cols-1 items-stretch gap-2.5 min-w-0 ${
          isHorizontal
            ? 'sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
            : '@xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
        }`}
      >
        {/* Team Red */}
        <div
          className={`min-w-0 flex flex-col justify-between p-3 rounded-2xl border transition-all ${
            m.winner === 'red'
              ? 'bg-red-950/25 border-red-500/50 shadow-md shadow-red-500/10'
              : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700/80'
          }`}
        >
          {/* Header Row: Team Label + Winner Badge + Score Stepper */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800/60 gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-sm shadow-red-500/60 shrink-0" />
              <span className="text-xs font-black uppercase text-red-400 tracking-wider truncate">
                Team Red
              </span>
              {isRedLocked && (
                <span
                  className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 font-bold text-[10px] flex items-center gap-1 shrink-0"
                  title="Locked Doubles Partner Pair"
                >
                  <Lock className="w-2.5 h-2.5 text-purple-400" /> Locked
                </span>
              )}
              {m.winner === 'red' && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[10px] flex items-center gap-0.5 shrink-0">
                  <Trophy className="w-3 h-3 text-amber-400" /> Win
                </span>
              )}
            </div>

            {/* Team Red Score Controls */}
            <div className="flex items-center gap-1 shrink-0 bg-slate-900 border border-slate-700/80 p-1 rounded-xl shadow-inner">
              <button
                type="button"
                disabled={isReadOnly || m.status === 'completed'}
                onClick={() => onScoreDelta(m.id, 'red', -1)}
                className={`w-8 h-8 sm:w-7 sm:h-7 rounded-lg font-black text-sm sm:text-xs flex items-center justify-center transition-all ${
                  isReadOnly || m.status === 'completed'
                    ? 'bg-slate-900/40 text-slate-600 cursor-not-allowed border border-slate-800/40'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer'
                }`}
                title="Decrease Team Red Score"
              >
                -
              </button>
              <input
                type="number"
                min={0}
                max={99}
                inputMode="numeric"
                disabled={isReadOnly || m.status === 'completed'}
                value={m.teamRed.score}
                onChange={(e) => onDirectScoreChange(m.id, 'red', e.target.value)}
                className={`w-10 sm:w-9 text-center font-mono font-black text-base bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                  isReadOnly || m.status === 'completed' ? 'text-slate-400 opacity-60' : 'text-red-400'
                }`}
              />
              <button
                type="button"
                disabled={isReadOnly || m.status === 'completed'}
                onClick={() => onScoreDelta(m.id, 'red', 1)}
                className={`w-8 h-8 sm:w-7 sm:h-7 rounded-lg font-black text-sm sm:text-xs flex items-center justify-center transition-all ${
                  isReadOnly || m.status === 'completed'
                    ? 'bg-slate-900/40 text-slate-600 cursor-not-allowed border border-slate-800/40'
                    : 'bg-red-600 hover:bg-red-500 text-white cursor-pointer shadow-sm'
                }`}
                title="Increase Team Red Score"
              >
                +
              </button>
            </div>
          </div>

          {/* Team Red Players List */}
          <div className="space-y-2 min-w-0">
            {m.teamRed.players.map((rawP, idx) => {
              const p = resolvePlayer(rawP);
              return (
              <div
                key={idx}
                className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-slate-900/40 transition-colors min-w-0"
              >
                <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 overflow-hidden shrink-0 shadow-sm ring-1 ring-slate-700/60">
                  <img
                    src={p.photoUrl || `https://robohash.org/${encodeURIComponent(p.name)}?set=set4`}
                    alt={p.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=ef4444&color=ffffff&bold=true`;
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs sm:text-sm text-white flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{p.name}</span>
                    {p.lockedPartnerId && (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40 font-bold flex items-center gap-0.5 shrink-0" title={`Locked with ${p.lockedPartnerName || 'partner'}`}>
                        <Lock className="w-2.5 h-2.5 text-purple-400" />
                      </span>
                    )}
                    {p.type === 'guest' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40 font-bold uppercase shrink-0">
                        Guest
                      </span>
                    )}
                    {p.isDummy && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold shrink-0">
                        🧪 Test
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono mt-0.5 flex-wrap">
                    {(p.adminDuprId || p.duprId) && (
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold ${
                          p.adminDuprId
                            ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
                            : 'bg-cyan-950/60 border border-cyan-800/60 text-cyan-300'
                        }`}
                      >
                        ID: {p.adminDuprId || p.duprId}
                      </span>
                    )}
                    {(p.adminDuprRating || p.duprRating) && (
                      <DuprRatingBadge
                        rating={p.adminDuprRating || p.duprRating}
                        skillLevel={p.skillLevel}
                        showDot
                      />
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>

        {/* VS Divider Badge & Live/Final Score Display */}
        <div className={`flex ${isHorizontal ? 'sm:flex-col' : '@xl:flex-col'} items-center justify-center gap-2 py-0.5 shrink-0`}>
          <div className={`h-px flex-1 ${isHorizontal ? 'sm:w-px sm:h-6' : '@xl:w-px @xl:h-6'} ${m.status === 'in_progress' ? 'bg-blue-500/50' : 'bg-slate-800/80'}`} />
          {m.status === 'in_progress' ? (
            <div className={`flex items-center ${isHorizontal ? 'sm:flex-col' : '@xl:flex-col'} gap-1.5 shrink-0`}>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-500 text-slate-950 text-[10px] font-mono font-black uppercase tracking-wider shadow-sm animate-pulse">
                LIVE
              </span>
              <span className="px-2.5 py-1 rounded-xl bg-blue-950/90 border border-blue-400/60 text-white font-mono font-black text-sm shadow-md whitespace-nowrap">
                {m.teamRed.score} - {m.teamBlue.score}
              </span>
            </div>
          ) : (
            <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-[10px] font-mono font-black text-slate-400 uppercase tracking-widest shadow-inner">
              VS
            </span>
          )}
          {m.isChampionshipFinal && (
            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 font-black text-[9px] uppercase tracking-wider whitespace-nowrap">
              🏆 FINAL (To {m.targetPoints})
            </span>
          )}
          {m.isChampionshipFinal && m.status !== 'completed' && Math.max(m.teamRed.score, m.teamBlue.score) >= 8 && (
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-bold text-[9px] uppercase whitespace-nowrap">
              Switch Sides (8+ pts)
            </span>
          )}
          {m.status === 'completed' && (
            <span className="px-2 py-0.5 rounded-lg bg-emerald-950/80 border border-emerald-500/50 text-brand-lime font-mono font-black text-[10px] shadow-sm whitespace-nowrap">
              {m.teamRed.score} - {m.teamBlue.score}
            </span>
          )}
          <div className={`h-px flex-1 ${isHorizontal ? 'sm:w-px sm:h-6' : '@xl:w-px @xl:h-6'} ${m.status === 'in_progress' ? 'bg-blue-500/50' : 'bg-slate-800/80'}`} />
        </div>

        {/* Team Blue */}
        <div
          className={`min-w-0 flex flex-col justify-between p-3 rounded-2xl border transition-all ${
            m.winner === 'blue'
              ? 'bg-blue-950/25 border-blue-500/50 shadow-md shadow-blue-500/10'
              : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700/80'
          }`}
        >
          {/* Header Row: Team Label + Winner Badge + Score Stepper */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800/60 gap-2 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-sm shadow-blue-500/60 shrink-0" />
              <span className="text-xs font-black uppercase text-blue-400 tracking-wider truncate">
                Team Blue
              </span>
              {isBlueLocked && (
                <span
                  className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 font-bold text-[10px] flex items-center gap-1 shrink-0"
                  title="Locked Doubles Partner Pair"
                >
                  <Lock className="w-2.5 h-2.5 text-purple-400" /> Locked
                </span>
              )}
              {m.winner === 'blue' && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[10px] flex items-center gap-0.5 shrink-0">
                  <Trophy className="w-3 h-3 text-amber-400" /> Win
                </span>
              )}
            </div>

            {/* Team Blue Score Controls */}
            <div className="flex items-center gap-1 shrink-0 bg-slate-900 border border-slate-700/80 p-1 rounded-xl shadow-inner">
              <button
                type="button"
                disabled={isReadOnly || m.status === 'completed'}
                onClick={() => onScoreDelta(m.id, 'blue', -1)}
                className={`w-8 h-8 sm:w-7 sm:h-7 rounded-lg font-black text-sm sm:text-xs flex items-center justify-center transition-all ${
                  isReadOnly || m.status === 'completed'
                    ? 'bg-slate-900/40 text-slate-600 cursor-not-allowed border border-slate-800/40'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer'
                }`}
                title="Decrease Team Blue Score"
              >
                -
              </button>
              <input
                type="number"
                min={0}
                max={99}
                inputMode="numeric"
                disabled={isReadOnly || m.status === 'completed'}
                value={m.teamBlue.score}
                onChange={(e) => onDirectScoreChange(m.id, 'blue', e.target.value)}
                className={`w-10 sm:w-9 text-center font-mono font-black text-base bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                  isReadOnly || m.status === 'completed' ? 'text-slate-400 opacity-60' : 'text-blue-400'
                }`}
              />
              <button
                type="button"
                disabled={isReadOnly || m.status === 'completed'}
                onClick={() => onScoreDelta(m.id, 'blue', 1)}
                className={`w-8 h-8 sm:w-7 sm:h-7 rounded-lg font-black text-sm sm:text-xs flex items-center justify-center transition-all ${
                  isReadOnly || m.status === 'completed'
                    ? 'bg-slate-900/40 text-slate-600 cursor-not-allowed border border-slate-800/40'
                    : 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer shadow-sm'
                }`}
                title="Increase Team Blue Score"
              >
                +
              </button>
            </div>
          </div>

          {/* Team Blue Players List */}
          <div className="space-y-2 min-w-0">
            {m.teamBlue.players.map((rawP, idx) => {
              const p = resolvePlayer(rawP);
              return (
              <div
                key={idx}
                className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-slate-900/40 transition-colors min-w-0"
              >
                <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 overflow-hidden shrink-0 shadow-sm ring-1 ring-slate-700/60">
                  <img
                    src={p.photoUrl || `https://robohash.org/${encodeURIComponent(p.name)}?set=set4`}
                    alt={p.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name)}&background=3b82f6&color=ffffff&bold=true`;
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-xs sm:text-sm text-white flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{p.name}</span>
                    {p.lockedPartnerId && (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40 font-bold flex items-center gap-0.5 shrink-0" title={`Locked with ${p.lockedPartnerName || 'partner'}`}>
                        <Lock className="w-2.5 h-2.5 text-purple-400" />
                      </span>
                    )}
                    {p.type === 'guest' && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40 font-bold uppercase shrink-0">
                        Guest
                      </span>
                    )}
                    {p.isDummy && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold shrink-0">
                        🧪 Test
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono mt-0.5 flex-wrap">
                    {(p.adminDuprId || p.duprId) && (
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold ${
                          p.adminDuprId
                            ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
                            : 'bg-cyan-950/60 border border-cyan-800/60 text-cyan-300'
                        }`}
                      >
                        ID: {p.adminDuprId || p.duprId}
                      </span>
                    )}
                    {(p.adminDuprRating || p.duprRating) && (
                      <DuprRatingBadge
                        rating={p.adminDuprRating || p.duprRating}
                        skillLevel={p.skillLevel}
                        showDot
                      />
                    )}
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Card Footer Actions */}
      <div className="pt-3 border-t border-slate-800/80 text-xs space-y-2.5 min-w-0">
        {/* Top Footer Row: Status Badge + Secondary Utility Buttons (CSV, Edit, Delete) */}
        <div className="flex items-center justify-between flex-wrap gap-2 min-w-0">
          <div className="min-w-0 flex items-center">
            {m.status === 'completed' ? (
              <span className="text-brand-lime font-black text-[11px] flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-950/60 border border-emerald-500/40 truncate shadow-inner">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand-lime shrink-0" />
                <span className="truncate">
                  Completed ({m.teamRed.score}-{m.teamBlue.score})
                </span>
              </span>
            ) : m.status === 'in_progress' ? (
              <span className="text-blue-200 font-black text-xs flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-950/90 border border-blue-400/60 shadow-lg shadow-blue-500/20 truncate">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-90" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-400" />
                </span>
                <span className="truncate">LIVE ({m.teamRed.score} - {m.teamBlue.score})</span>
              </span>
            ) : (
              <span className="text-slate-400 font-bold text-[11px] px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800">
                ⏳ Scheduled
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={m.status !== 'completed'}
              onClick={() => onDownloadSingleCsv(m)}
              className={`px-2.5 py-1.5 rounded-xl font-extrabold transition-all flex items-center gap-1 shadow-sm ${
                m.status === 'completed'
                  ? 'bg-emerald-950/40 border border-emerald-500/40 hover:bg-emerald-500 hover:text-dark-bg text-emerald-300 cursor-pointer'
                  : 'opacity-40 cursor-not-allowed bg-slate-900 border border-slate-800 text-slate-600 shadow-none'
              }`}
              title={
                m.status === 'completed'
                  ? `Generate CSV Match Result for ${m.matchName || `Game ${m.round}`}`
                  : 'CSV export is disabled until the match is marked as Completed'
              }
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[10px] font-mono">CSV</span>
            </button>

            {!isReadOnly && (
              <button
                type="button"
                onClick={() => onEditMatch(m)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all cursor-pointer"
                title="Edit match details"
              >
                <Edit2 className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}

            {!isReadOnly && (
              <button
                type="button"
                disabled={m.status === 'completed'}
                onClick={() => onDeleteMatch(m)}
                className={`p-1.5 rounded-xl transition-all ${
                  m.status === 'completed'
                    ? 'opacity-30 cursor-not-allowed bg-slate-900 border border-slate-800/40 text-slate-600 shadow-none'
                    : 'bg-slate-800 hover:bg-red-900/60 text-slate-400 hover:text-red-300 cursor-pointer'
                }`}
                title={
                  m.status === 'completed'
                    ? 'Completed matches cannot be deleted. Reopen the match first to delete.'
                    : 'Delete match'
                }
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Bottom Footer Row: Primary Match Progression Buttons */}
        {!isReadOnly && (
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {m.status === 'scheduled' && (
              <button
                type="button"
                onClick={() => onStartMatch(m.id)}
                className="flex-1 py-2.5 sm:py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                title="Mark match as active/ongoing on court"
              >
                ▶ Start Match
              </button>
            )}

            {m.status !== 'completed' ? (
              <button
                type="button"
                onClick={() => onCompleteMatch(m.id)}
                className={`flex-1 py-2.5 sm:py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer ${
                  m.status === 'in_progress'
                    ? 'bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-400 hover:to-green-400 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white'
                }`}
              >
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${m.status === 'in_progress' ? 'text-slate-950' : 'text-white'}`} />
                <span>{m.status === 'in_progress' ? 'Finish & Complete Match' : 'Complete'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onReopenMatch(m.id)}
                className="w-full py-2.5 sm:py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-slate-700"
                title="Reopen match to edit score or resume play"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-400 shrink-0" /> Reopen Match
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

