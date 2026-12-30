import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Copy,
  Download,
  ArrowLeft,
  Search,
  ChevronDown,
  ChevronRight,
  X,
  LayoutGrid,
  Table as TableIcon,
  Sparkles,
  Users,
  Lock,
  SlidersHorizontal,
  Award,
  FileSpreadsheet,
} from 'lucide-react';
import type {
  PlayerMatchStats,
  OpenPlayMatch,
  OpenPlayMatchRosterItem,
  TeamMatchStats,
  TeamScoringConfig,
} from '../../adminTypes';
import { DuprRatingBadge } from '../../../../utils/duprColorUtils';
import {
  computeTeamLeaderboard,
  getTeamMatches,
  DEFAULT_TEAM_SCORING_CONFIG,
} from '../../../../utils/teamLeaderboardUtils';
import {
  buildFullTeamLeaderboardCSV,
  buildFullIndividualLeaderboardCSV,
} from '../../../../utils/leaderboardExportUtils';

interface OpenPlayLeaderboardViewProps {
  sortedLeaderboardList: PlayerMatchStats[];
  matches: OpenPlayMatch[];
  rosterPool?: OpenPlayMatchRosterItem[];
  lockedPartners?: Record<string, string>;
  teamScoringConfig?: TeamScoringConfig;
  onUpdateTeamScoringConfig?: (cfg: TeamScoringConfig) => void;
  onCreateChampionshipFinal?: (seed1: TeamMatchStats, seed2: TeamMatchStats) => void;
  isReadOnly?: boolean;
  eventTitle: string;
  eventDate: string;
  leaderboardSortField: 'wins' | 'winRate' | 'pointDiff' | 'pointsScored' | 'matches';
  leaderboardSearch: string;
  expandedLeaderboardPlayerId: string | null;
  getRoundTitle: (roundNum: number) => string;
  onSortChange: (field: 'wins' | 'winRate' | 'pointDiff' | 'pointsScored' | 'matches') => void;
  onSearchChange: (search: string) => void;
  onToggleExpandPlayer: (playerId: string) => void;
  onBackToMatrix: () => void;
  onCopyReportText: () => void;
  onExportReportCSV: () => void;
}

// Safe player matching helpers for leaderboard calculations
const matchPlayerHelper = (
  p: { id?: string; name?: string } | undefined | null,
  playerId?: string,
  playerName?: string
): boolean => {
  if (!p) return false;
  if (playerId && p.id && p.id === playerId) return true;
  if (playerName && p.name && p.name.trim().toLowerCase() === playerName.trim().toLowerCase()) return true;
  return false;
};

const isPlayerInTeam = (
  team: { players?: any[] } | undefined | null,
  playerId?: string,
  playerName?: string
): boolean => {
  if (!team || !Array.isArray(team.players)) return false;
  return team.players.some((p) => matchPlayerHelper(p, playerId, playerName));
};

const isPlayerInMatch = (
  m: OpenPlayMatch,
  playerId?: string,
  playerName?: string
): boolean => {
  return isPlayerInTeam(m.teamRed, playerId, playerName) || isPlayerInTeam(m.teamBlue, playerId, playerName);
};

export const OpenPlayLeaderboardView: React.FC<OpenPlayLeaderboardViewProps> = ({
  sortedLeaderboardList,
  matches,
  rosterPool = [],
  lockedPartners = {},
  teamScoringConfig = DEFAULT_TEAM_SCORING_CONFIG,
  onUpdateTeamScoringConfig,
  onCreateChampionshipFinal,
  isReadOnly = false,
  eventTitle,
  eventDate: _eventDate,
  leaderboardSortField,
  leaderboardSearch,
  expandedLeaderboardPlayerId,
  getRoundTitle,
  onSortChange,
  onSearchChange,
  onToggleExpandPlayer,
  onBackToMatrix,
  onCopyReportText,
  onExportReportCSV,
}) => {
  // Layout display mode: 'auto' (cards on mobile, table on desktop), or explicit 'cards' / 'table'
  const [viewMode, setViewMode] = useState<'auto' | 'cards' | 'table'>('auto');
  const hasLockedTeams = Object.keys(lockedPartners).length > 0;
  const lockedPlayerCount = Object.keys(lockedPartners).length;
  const activeRosterCount = rosterPool.filter((p) => p.status !== 'absent').length;
  const isTeamMajorityOrFull =
    lockedPlayerCount > 0 &&
    (activeRosterCount === 0 || lockedPlayerCount >= Math.ceil(activeRosterCount * 0.75));

  const [rankingMode, setRankingMode] = useState<'team' | 'individual'>(() =>
    isTeamMajorityOrFull ? 'team' : 'individual'
  );
  const [teamFilterMode, setTeamFilterMode] = useState<'locked_only' | 'all_pairs'>(() =>
    hasLockedTeams && !isTeamMajorityOrFull ? 'locked_only' : 'all_pairs'
  );
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [teamCopied, setTeamCopied] = useState(false);
  const [showScoringSettings, setShowScoringSettings] = useState(false);

  const effectiveTeamSortField =
    teamScoringConfig.enabled && leaderboardSortField === 'wins' ? 'points' : leaderboardSortField;

  const teamLeaderboardList = useMemo(
    () =>
      computeTeamLeaderboard(
        matches,
        rosterPool,
        lockedPartners,
        effectiveTeamSortField,
        leaderboardSearch,
        teamScoringConfig
      ),
    [matches, rosterPool, lockedPartners, effectiveTeamSortField, leaderboardSearch, teamScoringConfig]
  );

  const championshipFinalMatch = useMemo(
    () => matches.find((m) => m.isChampionshipFinal) || null,
    [matches]
  );

  const lockedTeamCount = useMemo(
    () => teamLeaderboardList.filter((t) => t.isLockedTeam).length,
    [teamLeaderboardList]
  );

  const displayedTeamList = useMemo(() => {
    if (teamFilterMode === 'locked_only' && hasLockedTeams) {
      return teamLeaderboardList.filter((t) => t.isLockedTeam);
    }
    return teamLeaderboardList;
  }, [teamLeaderboardList, teamFilterMode, hasLockedTeams]);

  const handleCopyTeamReportText = () => {
    const lines = [
      `🏆 ${eventTitle} — Team Leaderboard Standings`,
      '',
      ...displayedTeamList.map(
        (t, idx) =>
          `#${idx + 1} ${t.teamName} | ${teamScoringConfig.enabled ? `${t.tournamentPoints} PTS | ` : ''}${t.wins}W-${t.losses}L${t.ties > 0 ? `-${t.ties}T` : ''} (${t.winRate}%) | PF: ${t.pointsScored} PA: ${t.pointsAllowed} | Diff: ${t.pointDiff >= 0 ? `+${t.pointDiff}` : t.pointDiff}${t.tiebreakerNote ? ` [${t.tiebreakerNote}]` : ''}`
      ),
    ];
    try {
      navigator.clipboard?.writeText(lines.join('\n'));
      setTeamCopied(true);
      setTimeout(() => setTeamCopied(false), 2000);
    } catch {}
  };

  const handleExportTeamCSV = () => {
    const headers = [
      'Rank',
      'Team',
      ...(teamScoringConfig.enabled ? ['Tournament Pts'] : []),
      'Locked',
      'DUPR IDs',
      'Matches',
      'Wins',
      'Losses',
      'Ties',
      'Win %',
      'PF',
      'PA',
      'Diff',
      ...(teamScoringConfig.enabled ? ['Tiebreaker'] : []),
    ];
    const rows = displayedTeamList.map((t, idx) => [
      idx + 1,
      `"${t.teamName.replace(/"/g, '""')}"`,
      ...(teamScoringConfig.enabled ? [t.tournamentPoints] : []),
      t.isLockedTeam ? 'Yes' : 'No',
      `"${t.players.map((p) => p.adminDuprId || p.duprId || '').filter(Boolean).join(' / ')}"`,
      t.matchesPlayed,
      t.wins,
      t.losses,
      t.ties,
      `${t.winRate}%`,
      t.pointsScored,
      t.pointsAllowed,
      t.pointDiff,
      ...(teamScoringConfig.enabled ? [`"${t.tiebreakerNote || ''}"`] : []),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${eventTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_team_leaderboard.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportFullDetailsCSV = () => {
    const safeTitle = (eventTitle || 'leaderboard').replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const csv =
      rankingMode === 'team'
        ? buildFullTeamLeaderboardCSV({
            eventTitle,
            eventDate: _eventDate,
            teams: displayedTeamList,
            matches,
            teamScoringConfig,
            championshipFinalMatch,
            getRoundTitle,
          })
        : buildFullIndividualLeaderboardCSV({
            eventTitle,
            eventDate: _eventDate,
            players: sortedLeaderboardList,
            matches,
            getRoundTitle,
            getPlayerDuprInfo,
          });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTitle}_full_${rankingMode}_leaderboard.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Helper to extract player's DUPR info from matches
  const getPlayerDuprInfo = (playerId?: string, playerName?: string) => {
    if (!playerId && !playerName) return null;
    for (const m of matches) {
      const red = Array.isArray(m.teamRed?.players) ? m.teamRed.players : [];
      const blue = Array.isArray(m.teamBlue?.players) ? m.teamBlue.players : [];
      const p =
        red.find((pl) => matchPlayerHelper(pl, playerId, playerName)) ||
        blue.find((pl) => matchPlayerHelper(pl, playerId, playerName));
      if (p && (p.duprId || p.duprRating)) {
        return { duprId: p.duprId, duprRating: p.duprRating };
      }
    }
    return null;
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in w-full max-w-full overflow-hidden">
      {/* Leaderboard Top Header Card */}
      <div className="glass-panel border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4 bg-slate-900/80">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 sm:px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-extrabold text-[10px] sm:text-xs flex items-center gap-1.5 uppercase tracking-wider">
                <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                <span>{rankingMode === 'team' ? 'Team Rankings' : 'Individual Rankings'}</span>
              </span>
              <span className="text-[11px] sm:text-xs text-slate-400 font-mono">
                {rankingMode === 'team'
                  ? `${displayedTeamList.length} Teams Ranked`
                  : `${sortedLeaderboardList.length} Players Ranked`}
              </span>
              {/* Team / Individual Switcher */}
              <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setRankingMode('team')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    rankingMode === 'team'
                      ? 'bg-brand-lime text-dark-bg font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3 h-3" />
                  <span>Team Rankings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRankingMode('individual')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    rankingMode === 'individual'
                      ? 'bg-amber-400 text-dark-bg font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Trophy className="w-3 h-3" />
                  <span>Individual</span>
                </button>
              </div>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Event Leaderboard Standings
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {rankingMode === 'team'
                ? 'Team rankings based on total wins, win percentage, and net point differential for '
                : 'Individual player rankings based on total wins, win percentage, and net point differential for '}
              <strong className="text-white">{eventTitle}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={rankingMode === 'team' ? handleCopyTeamReportText : onCopyReportText}
              className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
              title="Copy text summary to clipboard"
            >
              <Copy className="w-3.5 h-3.5 text-amber-400" />
              <span>{rankingMode === 'team' && teamCopied ? 'Copied!' : 'Copy Text'}</span>
            </button>
            <button
              type="button"
              onClick={rankingMode === 'team' ? handleExportTeamCSV : onExportReportCSV}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-dark-bg font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg hover:scale-[1.01]"
              title="Download Leaderboard Standings CSV"
            >
              <Download className="w-3.5 h-3.5 text-dark-bg" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportFullDetailsCSV}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-brand-lime hover:bg-lime-400 text-dark-bg font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-brand-lime/20 hover:scale-[1.01]"
              title="Export Full Leaderboard Details (Standings, Tiebreakers, Final & Match History)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-dark-bg" />
              <span>Export Full Details</span>
            </button>
            <button
              type="button"
              onClick={onBackToMatrix}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 hover:border-brand-lime text-brand-lime text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-brand-lime" />
              <span>Back to Match Matrix</span>
            </button>
          </div>
        </div>

        {/* Top 3 Podium Cards (Individual Mode) */}
        {rankingMode === 'individual' && sortedLeaderboardList.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 pt-4 border-t border-slate-800">
            {/* Gold 🥇 Rank #1 */}
            {sortedLeaderboardList[0] && (
              <div className="relative rounded-2xl sm:rounded-3xl border-2 border-amber-400/90 bg-gradient-to-b from-amber-950/40 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-2xl flex flex-col justify-between space-y-3.5 text-left overflow-hidden group hover:border-amber-300 transition-all">
                <div className="absolute top-0 right-0 px-2.5 sm:px-3 py-1 bg-amber-400 text-dark-bg font-black text-[10px] sm:text-[11px] uppercase tracking-wider rounded-bl-2xl shadow-md flex items-center gap-1">
                  👑 1st (Gold)
                </div>
                <div className="flex items-center gap-3 pr-24 sm:pr-28">
                  <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-amber-400 bg-amber-500/20 shrink-0 overflow-hidden shadow-inner">
                    <img
                      src={`https://robohash.org/${encodeURIComponent(sortedLeaderboardList[0].playerName)}?set=set4`}
                      alt={sortedLeaderboardList[0].playerName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm sm:text-base font-black text-amber-300 truncate">
                      {sortedLeaderboardList[0].playerName}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                      <span>🥇 Rank #1</span>
                      <span className="font-mono text-amber-400 font-bold">
                        {sortedLeaderboardList[0].wins} Wins
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 min-[420px]:grid-cols-4 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-slate-950/80 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border border-amber-500/30 text-center text-xs">
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Played</span>
                    <span className="font-normal text-white font-mono text-xs sm:text-sm md:text-base">
                      {sortedLeaderboardList[0].completedMatches}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Record (W-L-T)</span>
                    <span className="font-normal text-xs sm:text-sm md:text-base font-mono whitespace-nowrap">
                      <span className="text-brand-lime">{sortedLeaderboardList[0].wins}W</span>-
                      <span className="text-red-400">{sortedLeaderboardList[0].losses}L</span>
                      {sortedLeaderboardList[0].ties > 0 && (
                        <span className="text-amber-400">-{sortedLeaderboardList[0].ties}T</span>
                      )}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Win Rate</span>
                    <span className="font-normal text-brand-lime font-mono text-xs sm:text-sm md:text-base whitespace-nowrap">
                      {sortedLeaderboardList[0].winRate}%
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Point Diff</span>
                    <span className="font-normal text-amber-300 font-mono text-xs sm:text-sm md:text-base whitespace-nowrap">
                      {sortedLeaderboardList[0].pointDiff >= 0
                        ? `+${sortedLeaderboardList[0].pointDiff}`
                        : sortedLeaderboardList[0].pointDiff}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Silver 🥈 Rank #2 */}
            {sortedLeaderboardList[1] && (
              <div className="relative rounded-2xl sm:rounded-3xl border-2 border-slate-400/80 bg-gradient-to-b from-slate-800/40 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-xl flex flex-col justify-between space-y-3.5 text-left overflow-hidden group hover:border-slate-300 transition-all">
                <div className="absolute top-0 right-0 px-2.5 sm:px-3 py-1 bg-slate-300 text-dark-bg font-black text-[10px] sm:text-[11px] uppercase tracking-wider rounded-bl-2xl shadow-md flex items-center gap-1">
                  🥈 2nd (Silver)
                </div>
                <div className="flex items-center gap-3 pr-24 sm:pr-28">
                  <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-slate-300 bg-slate-700/40 shrink-0 overflow-hidden shadow-inner">
                    <img
                      src={`https://robohash.org/${encodeURIComponent(sortedLeaderboardList[1].playerName)}?set=set4`}
                      alt={sortedLeaderboardList[1].playerName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm sm:text-base font-black text-slate-200 truncate">
                      {sortedLeaderboardList[1].playerName}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                      <span>🥈 Rank #2</span>
                      <span className="font-mono text-slate-200 font-bold">
                        {sortedLeaderboardList[1].wins} Wins
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 min-[420px]:grid-cols-4 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-slate-950/80 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border border-slate-700 text-center text-xs">
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Played</span>
                    <span className="font-normal text-white font-mono text-xs sm:text-sm md:text-base">
                      {sortedLeaderboardList[1].completedMatches}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Record (W-L-T)</span>
                    <span className="font-normal text-xs sm:text-sm md:text-base font-mono whitespace-nowrap">
                      <span className="text-brand-lime">{sortedLeaderboardList[1].wins}W</span>-
                      <span className="text-red-400">{sortedLeaderboardList[1].losses}L</span>
                      {sortedLeaderboardList[1].ties > 0 && (
                        <span className="text-amber-400">-{sortedLeaderboardList[1].ties}T</span>
                      )}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Win Rate</span>
                    <span className="font-normal text-brand-lime font-mono text-xs sm:text-sm md:text-base whitespace-nowrap">
                      {sortedLeaderboardList[1].winRate}%
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Point Diff</span>
                    <span className="font-normal text-slate-200 font-mono text-xs sm:text-sm md:text-base whitespace-nowrap">
                      {sortedLeaderboardList[1].pointDiff >= 0
                        ? `+${sortedLeaderboardList[1].pointDiff}`
                        : sortedLeaderboardList[1].pointDiff}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Bronze 🥉 Rank #3 */}
            {sortedLeaderboardList[2] && (
              <div className="relative rounded-2xl sm:rounded-3xl border-2 border-amber-700/80 bg-gradient-to-b from-amber-950/20 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-xl flex flex-col justify-between space-y-3.5 text-left overflow-hidden group hover:border-amber-600 transition-all sm:col-span-2 lg:col-span-1">
                <div className="absolute top-0 right-0 px-2.5 sm:px-3 py-1 bg-amber-700 text-white font-black text-[10px] sm:text-[11px] uppercase tracking-wider rounded-bl-2xl shadow-md flex items-center gap-1">
                  🥉 3rd (Bronze)
                </div>
                <div className="flex items-center gap-3 pr-24 sm:pr-28">
                  <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-amber-600 bg-amber-900/30 shrink-0 overflow-hidden shadow-inner">
                    <img
                      src={`https://robohash.org/${encodeURIComponent(sortedLeaderboardList[2].playerName)}?set=set4`}
                      alt={sortedLeaderboardList[2].playerName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm sm:text-base font-black text-amber-500 truncate">
                      {sortedLeaderboardList[2].playerName}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                      <span>🥉 Rank #3</span>
                      <span className="font-mono text-amber-400 font-bold">
                        {sortedLeaderboardList[2].wins} Wins
                      </span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 min-[420px]:grid-cols-4 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-slate-950/80 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border border-amber-900/50 text-center text-xs">
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Played</span>
                    <span className="font-normal text-white font-mono text-xs sm:text-sm md:text-base">
                      {sortedLeaderboardList[2].completedMatches}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Record (W-L-T)</span>
                    <span className="font-normal text-xs sm:text-sm md:text-base font-mono whitespace-nowrap">
                      <span className="text-brand-lime">{sortedLeaderboardList[2].wins}W</span>-
                      <span className="text-red-400">{sortedLeaderboardList[2].losses}L</span>
                      {sortedLeaderboardList[2].ties > 0 && (
                        <span className="text-amber-400">-{sortedLeaderboardList[2].ties}T</span>
                      )}
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Win Rate</span>
                    <span className="font-normal text-brand-lime font-mono text-xs sm:text-sm md:text-base whitespace-nowrap">
                      {sortedLeaderboardList[2].winRate}%
                    </span>
                  </div>
                  <div className="bg-slate-900/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase font-normal block truncate">Point Diff</span>
                    <span className="font-normal text-amber-400 font-mono text-xs sm:text-sm md:text-base whitespace-nowrap">
                      {sortedLeaderboardList[2].pointDiff >= 0
                        ? `+${sortedLeaderboardList[2].pointDiff}`
                        : sortedLeaderboardList[2].pointDiff}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Leaderboard Toolbar & Controls */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs bg-slate-900/60 p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-800">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-bold uppercase tracking-wider text-[11px] shrink-0">
              Rank By:
            </span>
            <select
              value={leaderboardSortField}
              onChange={(e) =>
                onSortChange(
                  e.target.value as 'wins' | 'winRate' | 'pointDiff' | 'pointsScored' | 'matches'
                )
              }
              className="flex-1 sm:flex-initial bg-slate-950 border border-slate-800 text-amber-300 font-black rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="wins">Total Wins (Most Wins First)</option>
              <option value="winRate">Win Percentage (%)</option>
              <option value="pointDiff">Net Point Differential (+/-)</option>
              <option value="pointsScored">Total Points Scored</option>
              <option value="matches">Completed Games Played</option>
            </select>
          </div>

          {rankingMode === 'team' && hasLockedTeams && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setTeamFilterMode('locked_only')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  teamFilterMode === 'locked_only'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Lock className="w-3 h-3" />
                <span>Locked Teams ({lockedTeamCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setTeamFilterMode('all_pairs')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  teamFilterMode === 'all_pairs'
                    ? 'bg-slate-800 text-brand-lime'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All Pairs ({teamLeaderboardList.length})
              </button>
            </div>
          )}

          {rankingMode === 'team' && onUpdateTeamScoringConfig && !isReadOnly && (
            <button
              type="button"
              onClick={() => setShowScoringSettings((prev) => !prev)}
              className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                teamScoringConfig.enabled || showScoringSettings
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{teamScoringConfig.enabled ? 'Tournament Pts: ON' : 'Scoring Rules'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          {/* View Mode Segmented Switcher */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-amber-400 text-dark-bg font-black shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Show as Cards"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-amber-400 text-dark-bg font-black shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Show as Table"
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('auto')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                viewMode === 'auto'
                  ? 'bg-slate-800 text-brand-lime font-black border border-slate-700'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
              title="Responsive: Cards on Mobile, Table on Desktop"
            >
              <Sparkles className="w-3 h-3 text-brand-lime" />
              <span>Auto</span>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 min-w-0 md:w-60">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search player name..."
              value={leaderboardSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-semibold"
            />
            {leaderboardSearch && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TEAM RANKINGS VIEW */}
      {rankingMode === 'team' ? (
        <>
          {/* Optional Per-Event Tournament Scoring Rules Panel */}
          {showScoringSettings && onUpdateTeamScoringConfig && !isReadOnly && (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-amber-500/30 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-black text-white text-sm flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-amber-400" />
                    <span>Event Scoring &amp; Tiebreaker Rules</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Enable for events using a Points System (e.g., 2 pts/win) + Tiebreakers (H2H → Pt Diff → Pts Scored) + Championship Final.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
                  <input
                    type="checkbox"
                    checked={teamScoringConfig.enabled}
                    onChange={(e) =>
                      onUpdateTeamScoringConfig({ ...teamScoringConfig, enabled: e.target.checked })
                    }
                    className="rounded border-slate-700 bg-slate-900 text-amber-400"
                  />
                  <span className="font-bold text-amber-300">Enable Tournament Points System</span>
                </label>
              </div>

              {teamScoringConfig.enabled && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-slate-400">Pts / Win</label>
                    <input
                      type="number"
                      min={1}
                      value={teamScoringConfig.pointsPerWin}
                      onChange={(e) =>
                        onUpdateTeamScoringConfig({
                          ...teamScoringConfig,
                          pointsPerWin: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-slate-400">Pts / Loss</label>
                    <input
                      type="number"
                      min={0}
                      value={teamScoringConfig.pointsPerLoss}
                      onChange={(e) =>
                        onUpdateTeamScoringConfig({
                          ...teamScoringConfig,
                          pointsPerLoss: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-slate-400">Final Target Pts</label>
                    <input
                      type="number"
                      min={1}
                      value={teamScoringConfig.finalTargetPoints}
                      onChange={(e) =>
                        onUpdateTeamScoringConfig({
                          ...teamScoringConfig,
                          finalTargetPoints: Math.max(1, Number(e.target.value) || 15),
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-slate-400">Side Change Pts</label>
                    <input
                      type="number"
                      min={1}
                      value={teamScoringConfig.finalSideChangePoints}
                      onChange={(e) =>
                        onUpdateTeamScoringConfig({
                          ...teamScoringConfig,
                          finalSideChangePoints: Math.max(1, Number(e.target.value) || 8),
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-4 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                      <input
                        type="checkbox"
                        checked={teamScoringConfig.enableHeadToHead}
                        onChange={(e) =>
                          onUpdateTeamScoringConfig({
                            ...teamScoringConfig,
                            enableHeadToHead: e.target.checked,
                          })
                        }
                        className="rounded border-slate-700 bg-slate-900 text-amber-400"
                      />
                      <span>5.1 Head-to-Head Tiebreaker (before Point Diff)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                      <input
                        type="checkbox"
                        checked={teamScoringConfig.enableChampionshipFinal}
                        onChange={(e) =>
                          onUpdateTeamScoringConfig({
                            ...teamScoringConfig,
                            enableChampionshipFinal: e.target.checked,
                          })
                        }
                        className="rounded border-slate-700 bg-slate-900 text-amber-400"
                      />
                      <span>Show Championship Final (#1 vs #2)</span>
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Championship Final & Awards Podium Card (When Enabled) */}
          {teamScoringConfig.enabled &&
            teamScoringConfig.enableChampionshipFinal &&
            displayedTeamList.length >= 2 && (
              <div className="p-4 sm:p-5 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-amber-950/35 via-slate-900 to-slate-950 border border-amber-500/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> Championship Final (First to {teamScoringConfig.finalTargetPoints} • Switch Sides at {teamScoringConfig.finalSideChangePoints})
                    </div>
                    <div className="text-sm font-black text-white mt-0.5">
                      #1 {displayedTeamList[0].teamName} <span className="text-slate-500">vs</span> #2 {displayedTeamList[1].teamName}
                    </div>
                  </div>
                  {!championshipFinalMatch && onCreateChampionshipFinal && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        onCreateChampionshipFinal(displayedTeamList[0], displayedTeamList[1])
                      }
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer shrink-0 shadow-md"
                    >
                      Generate Championship Final (To {teamScoringConfig.finalTargetPoints})
                    </button>
                  )}
                </div>

                {championshipFinalMatch && (
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="font-bold text-slate-200">
                      {championshipFinalMatch.teamRed.players.map((p) => p.name).join(' & ')}{' '}
                      <span className="font-mono text-amber-300 px-2">
                        {championshipFinalMatch.teamRed.score} - {championshipFinalMatch.teamBlue.score}
                      </span>{' '}
                      {championshipFinalMatch.teamBlue.players.map((p) => p.name).join(' & ')}
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-[10px] font-black uppercase text-amber-300">
                      {championshipFinalMatch.status === 'completed'
                        ? 'Final Completed'
                        : 'Go to Match Matrix to Score'}
                    </span>
                  </div>
                )}

                {championshipFinalMatch?.status === 'completed' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                    {(() => {
                      const redWon =
                        championshipFinalMatch.winner === 'red' ||
                        championshipFinalMatch.teamRed.score > championshipFinalMatch.teamBlue.score;
                      const champ = redWon
                        ? championshipFinalMatch.teamRed.players.map((p) => p.name).join(' & ')
                        : championshipFinalMatch.teamBlue.players.map((p) => p.name).join(' & ');
                      const runnerUp = redWon
                        ? championshipFinalMatch.teamBlue.players.map((p) => p.name).join(' & ')
                        : championshipFinalMatch.teamRed.players.map((p) => p.name).join(' & ');
                      const thirdPlace = displayedTeamList[2]?.teamName || '—';
                      return (
                        <>
                          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40">
                            <div className="text-[10px] font-black uppercase text-amber-300">🏆 1st Place Champion</div>
                            <div className="font-extrabold text-white mt-0.5 truncate">{champ}</div>
                          </div>
                          <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700">
                            <div className="text-[10px] font-black uppercase text-slate-300">🥈 2nd Place</div>
                            <div className="font-extrabold text-white mt-0.5 truncate">{runnerUp}</div>
                          </div>
                          <div className="p-3 rounded-xl bg-amber-900/20 border border-amber-700/40">
                            <div className="text-[10px] font-black uppercase text-amber-400">🥉 3rd Place (Round-Robin)</div>
                            <div className="font-extrabold text-white mt-0.5 truncate">{thirdPlace}</div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

          {displayedTeamList.length === 0 ? (
          <div className="border border-slate-800 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center bg-slate-950/60 shadow-xl space-y-2">
            <Users className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-400">No team standings found.</p>
            <p className="text-xs text-slate-500">
              {leaderboardSearch ? 'Try a different search query.' : 'Lock teams or complete matches to populate Team Rankings.'}
            </p>
          </div>
        ) : (
          <>
            {/* Team Cards View (Mobile / Cards mode) */}
            <div
              className={`space-y-3 ${
                viewMode === 'table' ? 'hidden' : viewMode === 'cards' ? 'block' : 'block lg:hidden'
              }`}
            >
              {displayedTeamList.map((team, idx) => {
                const isExpanded = expandedTeamId === team.teamId;
                const teamMatches = getTeamMatches(team.teamId, matches);
                return (
                  <div
                    key={team.teamId}
                    className={`rounded-2xl border p-4 sm:p-5 transition-all space-y-3 text-left shadow-lg ${
                      idx === 0
                        ? 'bg-gradient-to-b from-amber-950/30 via-slate-900 to-slate-950 border-amber-500/50 ring-1 ring-amber-500/30'
                        : 'bg-slate-950/80 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-dark-bg'
                              : idx === 1
                              ? 'bg-slate-300 text-dark-bg'
                              : idx === 2
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-900 border border-slate-800 text-slate-400 font-mono'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-white text-sm truncate">{team.teamName}</span>
                            {teamScoringConfig.enabled && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black">
                                {team.tournamentPoints} PTS
                              </span>
                            )}
                            {team.tiebreakerNote && teamScoringConfig.enabled && (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[9px] font-bold">
                                {team.tiebreakerNote}
                              </span>
                            )}
                            {team.isLockedTeam && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[9px] font-bold uppercase">
                                <Lock className="w-2.5 h-2.5" /> Locked Team
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap text-[10px] font-mono text-slate-400">
                            {team.players.map((p, pIdx) => (
                              <span key={pIdx} className="inline-flex items-center gap-1">
                                <span>{p.name}</span>
                                {(p.adminDuprId || p.duprId) && (
                                  <span className="text-amber-300">({p.adminDuprId || p.duprId})</span>
                                )}
                                {(p.adminDuprRating || p.duprRating) && (
                                  <DuprRatingBadge rating={p.adminDuprRating || p.duprRating} />
                                )}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedTeamId(isExpanded ? null : team.teamId)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                          isExpanded
                            ? 'bg-brand-lime text-dark-bg font-black'
                            : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        <span>{isExpanded ? 'Hide' : 'Matches'}</span>
                        {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-2 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800/80 text-center text-xs">
                      <div className="bg-slate-950/60 p-1.5 rounded-lg">
                        <span className="text-[10px] text-slate-400 uppercase block">Played</span>
                        <span className="font-mono text-white">{team.matchesPlayed}</span>
                      </div>
                      <div className="bg-slate-950/60 p-1.5 rounded-lg">
                        <span className="text-[10px] text-slate-400 uppercase block">W-L</span>
                        <span className="font-mono">
                          <span className="text-brand-lime">{team.wins}W</span>-<span className="text-red-400">{team.losses}L</span>
                        </span>
                      </div>
                      <div className="bg-slate-950/60 p-1.5 rounded-lg">
                        <span className="text-[10px] text-slate-400 uppercase block">Win %</span>
                        <span className="font-mono text-brand-lime">{team.winRate}%</span>
                      </div>
                      <div className="bg-slate-950/60 p-1.5 rounded-lg">
                        <span className="text-[10px] text-slate-400 uppercase block">Diff</span>
                        <span className={`font-mono ${team.pointDiff >= 0 ? 'text-amber-300' : 'text-red-400'}`}>
                          {team.pointDiff >= 0 ? `+${team.pointDiff}` : team.pointDiff}
                        </span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-slate-800 space-y-2 text-xs">
                        {teamMatches.length === 0 ? (
                          <div className="text-slate-500 text-[11px]">No matches recorded for this team yet.</div>
                        ) : (
                          teamMatches.map(({ match: m, side }) => {
                            const myScore = side === 'red' ? m.teamRed.score : m.teamBlue.score;
                            const oppScore = side === 'red' ? m.teamBlue.score : m.teamRed.score;
                            const oppPlayers = side === 'red' ? m.teamBlue.players : m.teamRed.players;
                            const won = m.status === 'completed' && myScore > oppScore;
                            const lost = m.status === 'completed' && myScore < oppScore;
                            return (
                              <div key={m.id} className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] text-slate-400 font-mono">
                                    {getRoundTitle(m.round)} &bull; {m.courtName}
                                  </div>
                                  <div className="text-slate-200 font-semibold truncate">
                                    vs {oppPlayers.map((p) => p.name).join(' & ')}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0 font-mono">
                                  <span className="font-black text-white">{myScore} - {oppScore}</span>
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                    m.status !== 'completed'
                                      ? 'bg-slate-800 text-slate-400'
                                      : won
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : lost
                                      ? 'bg-red-500/20 text-red-300'
                                      : 'bg-amber-500/20 text-amber-300'
                                  }`}>
                                    {m.status !== 'completed' ? m.status : won ? 'WIN' : lost ? 'LOSS' : 'TIE'}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Team Desktop Table View */}
            <div
              className={`border border-slate-800 rounded-3xl overflow-hidden bg-slate-950/60 shadow-2xl ${
                viewMode === 'cards' ? 'hidden' : viewMode === 'table' ? 'block' : 'hidden lg:block'
              }`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-900/80 text-[11px] font-black uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-4">Rank</th>
                      <th className="py-3.5 px-4">Team &amp; Players</th>
                      {teamScoringConfig.enabled && <th className="py-3.5 px-3 text-center text-amber-300">PTS</th>}
                      <th className="py-3.5 px-3 text-center">GP</th>
                      <th className="py-3.5 px-3 text-center">W - L</th>
                      <th className="py-3.5 px-3 text-center">Win %</th>
                      <th className="py-3.5 px-3 text-center">PF / PA</th>
                      <th className="py-3.5 px-3 text-center">+/- Diff</th>
                      <th className="py-3.5 px-4 text-right">History</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {displayedTeamList.map((team, idx) => {
                      const isExpanded = expandedTeamId === team.teamId;
                      const teamMatches = getTeamMatches(team.teamId, matches);
                      return (
                        <React.Fragment key={team.teamId}>
                          <tr
                            onClick={() => setExpandedTeamId(isExpanded ? null : team.teamId)}
                            className="hover:bg-slate-900/50 transition-colors cursor-pointer"
                          >
                            <td className="py-3.5 px-4 font-black">
                              {idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-white text-sm">{team.teamName}</span>
                                  {team.tiebreakerNote && teamScoringConfig.enabled && (
                                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[9px] font-bold">
                                      {team.tiebreakerNote}
                                    </span>
                                  )}
                                  {team.isLockedTeam && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[9px] font-bold uppercase">
                                      <Lock className="w-2.5 h-2.5" /> Locked
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono text-slate-400">
                                  {team.players.map((p, pIdx) => (
                                    <span key={pIdx} className="inline-flex items-center gap-1">
                                      <span>{p.name}</span>
                                      {(p.adminDuprId || p.duprId) && (
                                        <span className="text-amber-300">({p.adminDuprId || p.duprId})</span>
                                      )}
                                      {(p.adminDuprRating || p.duprRating) && (
                                        <DuprRatingBadge rating={p.adminDuprRating || p.duprRating} />
                                      )}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </td>
                            {teamScoringConfig.enabled && (
                              <td className="py-3.5 px-3 text-center font-mono font-black text-amber-300 text-sm">
                                {team.tournamentPoints}
                              </td>
                            )}
                            <td className="py-3.5 px-3 text-center font-mono text-white">{team.matchesPlayed}</td>
                            <td className="py-3.5 px-3 text-center font-mono">
                              <span className="text-brand-lime font-bold">{team.wins}W</span> -{' '}
                              <span className="text-red-400 font-bold">{team.losses}L</span>
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono font-bold text-brand-lime">{team.winRate}%</td>
                            <td className="py-3.5 px-3 text-center font-mono text-slate-300">
                              {team.pointsScored} / {team.pointsAllowed}
                            </td>
                            <td className={`py-3.5 px-3 text-center font-mono font-bold ${team.pointDiff >= 0 ? 'text-amber-300' : 'text-red-400'}`}>
                              {team.pointDiff >= 0 ? `+${team.pointDiff}` : team.pointDiff}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <span className="inline-flex items-center gap-1 text-slate-400 hover:text-white font-bold">
                                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                <span>{teamMatches.length}</span>
                              </span>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-900/40">
                              <td colSpan={teamScoringConfig.enabled ? 9 : 8} className="p-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {teamMatches.length === 0 ? (
                                    <div className="text-xs text-slate-500">No matches recorded for this team yet.</div>
                                  ) : (
                                    teamMatches.map(({ match: m, side }) => {
                                      const myScore = side === 'red' ? m.teamRed.score : m.teamBlue.score;
                                      const oppScore = side === 'red' ? m.teamBlue.score : m.teamRed.score;
                                      const oppPlayers = side === 'red' ? m.teamBlue.players : m.teamRed.players;
                                      const won = m.status === 'completed' && myScore > oppScore;
                                      const lost = m.status === 'completed' && myScore < oppScore;
                                      return (
                                        <div key={m.id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                                          <div className="min-w-0">
                                            <div className="text-[10px] text-slate-400 font-mono">
                                              {getRoundTitle(m.round)} &bull; {m.courtName}
                                            </div>
                                            <div className="text-slate-200 font-semibold truncate">
                                              vs {oppPlayers.map((p) => p.name).join(' & ')}
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-2 shrink-0 font-mono">
                                            <span className="font-black text-white">{myScore} - {oppScore}</span>
                                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                              m.status !== 'completed'
                                                ? 'bg-slate-800 text-slate-400'
                                                : won
                                                ? 'bg-emerald-500/20 text-emerald-300'
                                                : lost
                                                ? 'bg-red-500/20 text-red-300'
                                                : 'bg-amber-500/20 text-amber-300'
                                            }`}>
                                              {m.status !== 'completed' ? m.status : won ? 'WIN' : lost ? 'LOSS' : 'TIE'}
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        </>
      ) : (
        <>
      {/* Empty State */}
      {sortedLeaderboardList.length === 0 && (
        <div className="border border-slate-800 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center bg-slate-950/60 shadow-xl space-y-2">
          <Trophy className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-400">No player standings found.</p>
          <p className="text-xs text-slate-500">
            {leaderboardSearch ? 'Try a different search query.' : 'Matches will populate rankings once recorded.'}
          </p>
        </div>
      )}

      {/* MOBILE / TABLET CARDS VIEW (Displayed when viewMode === 'cards' or when viewMode === 'auto' on screens < lg) */}
      {sortedLeaderboardList.length > 0 && (
        <div
          className={`space-y-3 ${
            viewMode === 'table' ? 'hidden' : viewMode === 'cards' ? 'block' : 'block lg:hidden'
          }`}
        >
          {sortedLeaderboardList.map((stat, idx) => {
            const isExpanded = expandedLeaderboardPlayerId === stat.playerId;
            const playerMatches = matches.filter((m) =>
              isPlayerInMatch(m, stat.playerId, stat.playerName)
            );
            const duprInfo = getPlayerDuprInfo(stat.playerId, stat.playerName);

            return (
              <div
                key={stat.playerId}
                className={`rounded-2xl border p-4 sm:p-5 transition-all space-y-3 text-left shadow-lg ${
                  idx === 0
                    ? 'bg-gradient-to-b from-amber-950/30 via-slate-900 to-slate-950 border-amber-500/50 ring-1 ring-amber-500/30'
                    : idx === 1
                    ? 'bg-gradient-to-b from-slate-800/30 via-slate-900 to-slate-950 border-slate-600/50'
                    : idx === 2
                    ? 'bg-gradient-to-b from-amber-950/20 via-slate-900 to-slate-950 border-amber-700/50'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Header: Rank + Avatar + Name + Expand Button */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {/* Rank Badge */}
                    <div className="shrink-0">
                      {idx === 0 ? (
                        <span className="w-8 h-8 rounded-full bg-amber-400 text-dark-bg flex items-center justify-center font-black text-xs shadow-md">
                          🥇 1
                        </span>
                      ) : idx === 1 ? (
                        <span className="w-8 h-8 rounded-full bg-slate-300 text-dark-bg flex items-center justify-center font-black text-xs shadow-md">
                          🥈 2
                        </span>
                      ) : idx === 2 ? (
                        <span className="w-8 h-8 rounded-full bg-amber-700 text-white flex items-center justify-center font-black text-xs shadow-md">
                          🥉 3
                        </span>
                      ) : (
                        <span className="w-8 h-8 rounded-full bg-slate-900 border border-slate-800 text-slate-400 font-mono font-bold text-xs flex items-center justify-center shadow-inner">
                          #{idx + 1}
                        </span>
                      )}
                    </div>

                    {/* Avatar + Player Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-white text-sm truncate">
                          {stat.playerName}
                        </span>
                        {stat.playerType === 'guest' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40 font-bold uppercase shrink-0">
                            Guest
                          </span>
                        )}
                        {duprInfo?.duprRating && (
                          <DuprRatingBadge rating={duprInfo.duprRating} />
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-0.5">
                        <span>Total Scored: {stat.pointsScored} pts</span>
                        {duprInfo?.duprId && (
                          <span className="text-slate-500">DUPR: {duprInfo.duprId}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expand / Collapse Button */}
                  <button
                    type="button"
                    onClick={() => onToggleExpandPlayer(stat.playerId)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                      isExpanded
                        ? 'bg-brand-lime text-dark-bg font-black shadow-md'
                        : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                    title={isExpanded ? 'Collapse Match Details' : 'View Match Details'}
                  >
                    <span>{isExpanded ? 'Hide' : 'Matches'}</span>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* 4-KPI Stats Grid */}
                <div className="grid grid-cols-2 min-[420px]:grid-cols-4 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-slate-900/80 p-2 sm:p-2.5 rounded-xl border border-slate-800/80 text-center text-xs">
                  <div className="bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-xs text-slate-400 uppercase font-normal block truncate">Played</span>
                    <span className="font-normal text-white font-mono text-xs sm:text-sm md:text-base">{stat.completedMatches}</span>
                  </div>
                  <div className="bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-xs text-slate-400 uppercase font-normal block truncate">Record (W-L-T)</span>
                    <span className="font-normal text-xs sm:text-sm md:text-base font-mono whitespace-nowrap">
                      <span className="text-brand-lime">{stat.wins}W</span>-
                      <span className="text-red-400">{stat.losses}L</span>
                      {stat.ties > 0 && <span className="text-amber-400">-{stat.ties}T</span>}
                    </span>
                  </div>
                  <div className="bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-xs text-slate-400 uppercase font-normal block truncate">Win Rate</span>
                    <span className="font-normal text-brand-lime font-mono text-xs sm:text-sm md:text-base whitespace-nowrap">{stat.winRate}%</span>
                  </div>
                  <div className="bg-slate-950/60 p-1.5 rounded-lg border border-slate-800/40">
                    <span className="text-[10px] sm:text-xs text-slate-400 uppercase font-normal block truncate">Point Diff</span>
                    <span
                      className={`font-normal font-mono text-xs sm:text-sm md:text-base whitespace-nowrap ${
                        stat.pointDiff > 0
                          ? 'text-brand-lime'
                          : stat.pointDiff < 0
                          ? 'text-red-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {stat.pointDiff >= 0 ? `+${stat.pointDiff}` : stat.pointDiff}
                    </span>
                  </div>
                </div>

                {/* Game History Match Pills */}
                {playerMatches.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider shrink-0 mr-1">
                      Results:
                    </span>
                    {playerMatches.map((m) => {
                      const isRed = isPlayerInTeam(m.teamRed, stat.playerId, stat.playerName);
                      const myTeam = isRed ? m.teamRed : m.teamBlue;
                      const oppTeam = isRed ? m.teamBlue : m.teamRed;
                      const isWin =
                        m.status === 'completed' &&
                        ((isRed && m.winner === 'red') || (!isRed && m.winner === 'blue'));
                      const isLoss =
                        m.status === 'completed' &&
                        ((isRed && m.winner === 'blue') || (!isRed && m.winner === 'red'));
                      const isTie = m.status === 'completed' && m.winner === 'tie';

                      return (
                        <span
                          key={m.id}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border transition-all ${
                            isWin
                              ? 'bg-brand-lime/15 border-brand-lime/40 text-brand-lime'
                              : isLoss
                              ? 'bg-red-500/15 border-red-500/40 text-red-400'
                              : isTie
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                              : 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                          }`}
                        >
                          {isWin
                            ? `W (${myTeam.score}-${oppTeam.score})`
                            : isLoss
                            ? `L (${myTeam.score}-${oppTeam.score})`
                            : isTie
                            ? `T (${myTeam.score}-${oppTeam.score})`
                            : 'LIVE'}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Mobile Expanded Match Breakdown */}
                {isExpanded && (
                  <div className="pt-3 border-t border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                        <span>Match Roster & Scores</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {playerMatches.length} Games
                      </span>
                    </div>

                    {playerMatches.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No matches assigned yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {playerMatches.map((m) => {
                          const isRed = isPlayerInTeam(m.teamRed, stat.playerId, stat.playerName);
                          const myTeam = isRed ? m.teamRed : m.teamBlue;
                          const oppTeam = isRed ? m.teamBlue : m.teamRed;
                          const isWin =
                            m.status === 'completed' &&
                            ((isRed && m.winner === 'red') || (!isRed && m.winner === 'blue'));
                          const isLoss =
                            m.status === 'completed' &&
                            ((isRed && m.winner === 'blue') || (!isRed && m.winner === 'red'));
                          const isTie = m.status === 'completed' && m.winner === 'tie';

                          return (
                            <div
                              key={m.id}
                              className={`p-3 rounded-xl border text-xs space-y-2 ${
                                isWin
                                  ? 'bg-slate-900 border-emerald-500/40'
                                  : isLoss
                                  ? 'bg-slate-900 border-red-500/30'
                                  : 'bg-slate-900 border-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[11px] flex-wrap gap-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-black text-white">
                                    {m.matchName || `Game ${m.round}`}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-purple-950 border border-purple-800 text-purple-300 font-bold text-[9px]">
                                    {getRoundTitle(m.round)}
                                  </span>
                                  <span className="text-slate-400 font-semibold text-[10px]">
                                    📍 {m.courtName}
                                  </span>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-black ${
                                    isWin
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                      : isLoss
                                      ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                                      : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                                  }`}
                                >
                                  {isWin
                                    ? `WIN (${myTeam.score}-${oppTeam.score})`
                                    : isLoss
                                    ? `LOSS (${myTeam.score}-${oppTeam.score})`
                                    : isTie
                                    ? `TIE (${myTeam.score}-${oppTeam.score})`
                                    : m.status.toUpperCase()}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                                <div className="bg-slate-950/70 p-2 rounded-lg border border-slate-800 space-y-1">
                                  <span className="text-[9px] text-slate-400 font-extrabold uppercase block">
                                    {isRed ? 'Team Red (My Team)' : 'Team Blue (My Team)'}
                                  </span>
                                  {myTeam.players.map((p, pIdx) => {
                                    const isMe = matchPlayerHelper(p, stat.playerId, stat.playerName);
                                    return (
                                      <div
                                        key={pIdx}
                                        className="flex items-center justify-between text-white font-bold truncate gap-1"
                                      >
                                        <span className={isMe ? 'text-brand-lime font-black' : 'text-slate-200'}>
                                          {p.name} {isMe ? '(You)' : ''}
                                        </span>
                                        {p.duprRating && <DuprRatingBadge rating={p.duprRating} />}
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="bg-slate-950/70 p-2 rounded-lg border border-slate-800 space-y-1">
                                  <span className="text-[9px] text-slate-400 font-extrabold uppercase block">
                                    {isRed ? 'Team Blue (Opponents)' : 'Team Red (Opponents)'}
                                  </span>
                                  {oppTeam.players.map((p, pIdx) => (
                                    <div
                                      key={pIdx}
                                      className="flex items-center justify-between text-slate-300 font-semibold truncate gap-1"
                                    >
                                      <span>{p.name}</span>
                                      {p.duprRating && <DuprRatingBadge rating={p.duprRating} />}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* DESKTOP FULL TABLE VIEW (Displayed when viewMode === 'table' or when viewMode === 'auto' on screens >= lg) */}
      {sortedLeaderboardList.length > 0 && (
        <div
          className={`border border-slate-800/90 rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950/60 shadow-xl text-xs ${
            viewMode === 'cards' ? 'hidden' : viewMode === 'table' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Mobile swipe hint when in table view */}
          <div className="lg:hidden text-[11px] text-slate-400 px-3.5 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
            <span className="font-bold text-slate-300">Standings Table</span>
            <span className="text-slate-400 text-[10px] font-mono">← Swipe horizontally to view all stats →</span>
          </div>
          <div className="overflow-x-auto w-full">
            <table className="w-full min-w-[760px] lg:min-w-[840px] text-left border-collapse">
              <thead className="bg-slate-900 text-slate-400 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th className="p-2.5 sm:p-3.5 text-center w-12 sm:w-14">Rank</th>
                  <th className="p-2.5 sm:p-3.5 min-w-[170px] sm:min-w-[200px]">Player Name & Info</th>
                  <th className="p-2.5 sm:p-3.5 text-center w-16 sm:w-20 font-normal text-xs sm:text-sm text-slate-300">Played</th>
                  <th className="p-2.5 sm:p-3.5 text-center min-w-[110px] sm:min-w-[120px] font-normal text-xs sm:text-sm text-slate-300 whitespace-nowrap">Record (W-L-T)</th>
                  <th className="p-2.5 sm:p-3.5 text-center w-20 sm:w-24 font-normal text-xs sm:text-sm text-slate-300 whitespace-nowrap">Win Rate</th>
                  <th className="p-2.5 sm:p-3.5 text-center w-20 sm:w-24 font-normal text-xs sm:text-sm text-slate-300 whitespace-nowrap">Point Diff</th>
                  <th className="p-2.5 sm:p-3.5 min-w-[170px] sm:min-w-[200px]">Game History</th>
                  <th className="p-2.5 sm:p-3.5 text-center w-20 sm:w-24">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {sortedLeaderboardList.map((stat, idx) => {
                  const isExpanded = expandedLeaderboardPlayerId === stat.playerId;
                  const playerMatches = matches.filter((m) =>
                    isPlayerInMatch(m, stat.playerId, stat.playerName)
                  );
                  const duprInfo = getPlayerDuprInfo(stat.playerId, stat.playerName);

                  return (
                    <React.Fragment key={stat.playerId}>
                      <tr
                        onClick={() => onToggleExpandPlayer(stat.playerId)}
                        className={`hover:bg-slate-900/60 transition-all cursor-pointer ${
                          idx === 0
                            ? 'bg-amber-950/20'
                            : idx === 1
                            ? 'bg-slate-800/20'
                            : idx === 2
                            ? 'bg-amber-900/10'
                            : ''
                        }`}
                      >
                        {/* Rank Position Badge */}
                        <td className="p-2.5 sm:p-3.5 text-center font-black">
                          {idx === 0 ? (
                            <span className="w-7 h-7 rounded-full bg-amber-400 text-dark-bg flex items-center justify-center font-black text-xs mx-auto shadow-md">
                              1
                            </span>
                          ) : idx === 1 ? (
                            <span className="w-7 h-7 rounded-full bg-slate-300 text-dark-bg flex items-center justify-center font-black text-xs mx-auto shadow-md">
                              2
                            </span>
                          ) : idx === 2 ? (
                            <span className="w-7 h-7 rounded-full bg-amber-700 text-white flex items-center justify-center font-black text-xs mx-auto shadow-md">
                              3
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono text-xs sm:text-sm">#{idx + 1}</span>
                          )}
                        </td>

                        {/* Player Profile & Name */}
                        <td className="p-2.5 sm:p-3.5">
                          <div className="flex items-center gap-2.5 sm:gap-3">
                            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-800 border border-slate-700 overflow-hidden shrink-0 shadow-sm">
                              <img
                                src={`https://robohash.org/${encodeURIComponent(stat.playerName)}?set=set4`}
                                alt={stat.playerName}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="font-extrabold text-white text-xs truncate flex items-center gap-1.5">
                                <span>{stat.playerName}</span>
                                {stat.playerType === 'guest' && (
                                  <span className="text-[9px] px-1 rounded bg-amber-950/60 text-amber-300 border border-amber-800/40 font-bold uppercase shrink-0">
                                    Guest
                                  </span>
                                )}
                                {duprInfo?.duprRating && (
                                  <DuprRatingBadge rating={duprInfo.duprRating} />
                                )}
                              </div>
                              <span className="text-[10px] text-slate-400 font-mono block">
                                Scored: {stat.pointsScored} pts
                                {duprInfo?.duprId && ` • DUPR: ${duprInfo.duprId}`}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Games Played */}
                        <td className="p-2.5 sm:p-3.5 text-center font-mono font-normal text-xs sm:text-sm md:text-base text-white">
                          {stat.completedMatches}
                        </td>

                        {/* W-L-T Record */}
                        <td className="p-2.5 sm:p-3.5 text-center font-mono font-normal text-xs sm:text-sm md:text-base whitespace-nowrap">
                          <span className="text-brand-lime">{stat.wins}W</span>
                          <span className="text-slate-500 mx-1">-</span>
                          <span className="text-red-400">{stat.losses}L</span>
                          {stat.ties > 0 && (
                            <>
                              <span className="text-slate-500 mx-1">-</span>
                              <span className="text-amber-400">{stat.ties}T</span>
                            </>
                          )}
                        </td>

                        {/* Win Rate */}
                        <td className="p-2.5 sm:p-3.5 text-center font-mono font-normal text-xs sm:text-sm md:text-base text-brand-lime whitespace-nowrap">
                          {stat.winRate}%
                        </td>

                        {/* Point Diff */}
                        <td className="p-2.5 sm:p-3.5 text-center font-mono font-normal text-xs sm:text-sm md:text-base whitespace-nowrap">
                          <span
                            className={
                              stat.pointDiff > 0
                                ? 'text-brand-lime'
                                : stat.pointDiff < 0
                                ? 'text-red-400'
                                : 'text-slate-400'
                            }
                          >
                            {stat.pointDiff >= 0 ? `+${stat.pointDiff}` : stat.pointDiff}
                          </span>
                        </td>

                        {/* Game History Pills */}
                        <td className="p-2.5 sm:p-3.5">
                          <div className="flex items-center gap-1 flex-wrap">
                            {playerMatches.length === 0 ? (
                              <span className="text-slate-500 text-[10px] italic">No matches</span>
                            ) : (
                              playerMatches.map((m) => {
                                const isRed = isPlayerInTeam(m.teamRed, stat.playerId, stat.playerName);
                                const myTeam = isRed ? m.teamRed : m.teamBlue;
                                const oppTeam = isRed ? m.teamBlue : m.teamRed;
                                const isWin =
                                  m.status === 'completed' &&
                                  ((isRed && m.winner === 'red') || (!isRed && m.winner === 'blue'));
                                const isLoss =
                                  m.status === 'completed' &&
                                  ((isRed && m.winner === 'blue') || (!isRed && m.winner === 'red'));
                                const isTie = m.status === 'completed' && m.winner === 'tie';

                                const tooltipText = `${m.matchName || `Game ${m.round}`} (${m.courtName}): ${
                                  isWin
                                    ? 'WIN'
                                    : isLoss
                                    ? 'LOSS'
                                    : isTie
                                    ? 'TIE'
                                    : m.status.toUpperCase()
                                } ${myTeam.score}-${oppTeam.score}`;

                                return (
                                  <span
                                    key={m.id}
                                    title={tooltipText}
                                    className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border transition-all cursor-help flex items-center gap-1 ${
                                      isWin
                                        ? 'bg-brand-lime/15 border-brand-lime/40 text-brand-lime hover:bg-brand-lime hover:text-dark-bg'
                                        : isLoss
                                        ? 'bg-red-500/15 border-red-500/40 text-red-400 hover:bg-red-500 hover:text-white'
                                        : isTie
                                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                        : 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                                    }`}
                                  >
                                    <span>
                                      {isWin
                                        ? `W (${myTeam.score}-${oppTeam.score})`
                                        : isLoss
                                        ? `L (${myTeam.score}-${oppTeam.score})`
                                        : isTie
                                        ? `T (${myTeam.score}-${oppTeam.score})`
                                        : `LIVE`}
                                    </span>
                                  </span>
                                );
                              })
                            )}
                          </div>
                        </td>

                        {/* Expand History Button Column */}
                        <td className="p-2.5 sm:p-3.5 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleExpandPlayer(stat.playerId);
                            }}
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 mx-auto transition-all cursor-pointer ${
                              isExpanded
                                ? 'bg-brand-lime text-dark-bg font-black'
                                : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                            }`}
                            title={isExpanded ? 'Collapse Match History' : 'View Match Details & Roster'}
                          >
                            <span>{isExpanded ? 'Hide' : 'Matches'}</span>
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {/* Expandable Player Match History Sub-Row */}
                      {isExpanded && (
                        <tr className="bg-slate-900/90 border-t border-b border-slate-800">
                          <td colSpan={8} className="p-4 sm:p-5">
                            <div className="space-y-4 animate-fade-in text-left">
                              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                                <div className="flex items-center gap-2">
                                  <Trophy className="w-4 h-4 text-amber-400" />
                                  <h4 className="font-black text-sm text-white">
                                    Match History & Roster for{' '}
                                    <span className="text-amber-300">{stat.playerName}</span>
                                  </h4>
                                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                                    {playerMatches.length} Total Assigned Games
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onToggleExpandPlayer(stat.playerId)}
                                  className="text-xs text-slate-400 hover:text-white font-bold flex items-center gap-1 cursor-pointer bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded-lg"
                                >
                                  <X className="w-3.5 h-3.5 text-slate-400" /> Close Details
                                </button>
                              </div>

                              {playerMatches.length === 0 ? (
                                <p className="text-xs text-slate-400 italic">
                                  No matches assigned to this player yet.
                                </p>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                  {playerMatches.map((m) => {
                                    const isRed = isPlayerInTeam(m.teamRed, stat.playerId, stat.playerName);
                                    const myTeam = isRed ? m.teamRed : m.teamBlue;
                                    const oppTeam = isRed ? m.teamBlue : m.teamRed;
                                    const isWin =
                                      m.status === 'completed' &&
                                      ((isRed && m.winner === 'red') || (!isRed && m.winner === 'blue'));
                                    const isLoss =
                                      m.status === 'completed' &&
                                      ((isRed && m.winner === 'blue') || (!isRed && m.winner === 'red'));
                                    const isTie = m.status === 'completed' && m.winner === 'tie';

                                    return (
                                      <div
                                        key={m.id}
                                        className={`p-3.5 rounded-2xl border transition-all space-y-3 ${
                                          isWin
                                            ? 'bg-slate-950/90 border-emerald-500/40 ring-1 ring-emerald-500/20'
                                            : isLoss
                                            ? 'bg-slate-950/90 border-red-500/30'
                                            : 'bg-slate-950/90 border-slate-800'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between text-[11px] gap-2">
                                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                                            <span className="font-black text-white text-xs">
                                              🎮 {m.matchName || `Game ${m.round}`}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-purple-950 border border-purple-800 text-purple-300 font-bold">
                                              {getRoundTitle(m.round)}
                                            </span>
                                            <span className="text-slate-400 font-semibold truncate">
                                              📍 {m.courtName}
                                            </span>
                                          </div>
                                          <span
                                            className={`px-2.5 py-1 rounded-lg font-mono font-black text-[10px] shrink-0 ${
                                              isWin
                                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                                : isLoss
                                                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                                                : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                                            }`}
                                          >
                                            {isWin
                                              ? `WIN (${myTeam.score} - ${oppTeam.score})`
                                              : isLoss
                                              ? `LOSS (${myTeam.score} - ${oppTeam.score})`
                                              : isTie
                                              ? `TIE (${myTeam.score} - ${oppTeam.score})`
                                              : m.status.toUpperCase()}
                                          </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-800/80">
                                          <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800 space-y-1">
                                            <span className="text-[10px] text-slate-400 font-extrabold block uppercase tracking-wider">
                                              {isRed ? 'Team Red (My Team)' : 'Team Blue (My Team)'}
                                            </span>
                                            <div className="space-y-1">
                                              {myTeam.players.map((p, pIdx) => {
                                                const isMe =
                                                  (p.id && p.id === stat.playerId) ||
                                                  (p.name &&
                                                    p.name.trim().toLowerCase() ===
                                                      stat.playerName.trim().toLowerCase());
                                                return (
                                                  <div
                                                    key={pIdx}
                                                    className="flex items-center justify-between text-white font-bold truncate gap-1"
                                                  >
                                                    <span
                                                      className={
                                                        isMe ? 'text-brand-lime font-black' : 'text-slate-200'
                                                      }
                                                    >
                                                      {p.name} {isMe ? '(You)' : ''}
                                                    </span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                      {p.duprRating && (
                                                        <DuprRatingBadge rating={p.duprRating} />
                                                      )}
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>

                                          <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-800 space-y-1">
                                            <span className="text-[10px] text-slate-400 font-extrabold block uppercase tracking-wider">
                                              {isRed ? 'Team Blue (Opponents)' : 'Team Red (Opponents)'}
                                            </span>
                                            <div className="space-y-1">
                                              {oppTeam.players.map((p, pIdx) => (
                                                <div
                                                  key={pIdx}
                                                  className="flex items-center justify-between text-slate-300 font-semibold truncate gap-1"
                                                >
                                                  <span>{p.name}</span>
                                                  <div className="flex items-center gap-1 shrink-0">
                                                    {p.duprRating && (
                                                      <DuprRatingBadge rating={p.duprRating} />
                                                    )}
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};


