import type {
  OpenPlayMatch,
  OpenPlayMatchPlayer,
  PlayerMatchStats,
  TeamMatchStats,
  TeamScoringConfig,
} from '../components/admin/adminTypes';
import { getTeamMatches, DEFAULT_TEAM_SCORING_CONFIG } from './teamLeaderboardUtils';

const csvEscape = (value: unknown): string => {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toCsvRow = (cells: unknown[]): string => cells.map(csvEscape).join(',');

const formatSignedDiff = (diff: number): string => (diff >= 0 ? `+${diff}` : `${diff}`);

const matchPlayer = (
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
  players: OpenPlayMatchPlayer[] | undefined,
  playerId?: string,
  playerName?: string
): boolean => {
  if (!Array.isArray(players)) return false;
  return players.some((p) => matchPlayer(p, playerId, playerName));
};

export interface FullTeamLeaderboardCSVInput {
  eventTitle: string;
  eventDate?: string;
  teams: TeamMatchStats[];
  matches: OpenPlayMatch[];
  teamScoringConfig?: TeamScoringConfig;
  championshipFinalMatch?: OpenPlayMatch | null;
  getRoundTitle?: (roundNum: number) => string;
}

/**
 * Builds a comprehensive UTF-8 BOM CSV containing event/scoring metadata,
 * Championship Final podium (when present), Team Standings with tiebreaker notes,
 * and every team's match-by-match history.
 */
export function buildFullTeamLeaderboardCSV({
  eventTitle,
  eventDate = '',
  teams,
  matches,
  teamScoringConfig = DEFAULT_TEAM_SCORING_CONFIG,
  championshipFinalMatch = null,
  getRoundTitle = (r) => `Round ${r}`,
}: FullTeamLeaderboardCSVInput): string {
  const lines: string[] = [];

  // 1. Event & Scoring Rules Metadata
  lines.push(toCsvRow(['EVENT LEADERBOARD FULL REPORT (TEAM RANKINGS)']));
  lines.push(toCsvRow(['Event Title', eventTitle]));
  lines.push(toCsvRow(['Event Date', eventDate || 'N/A']));
  lines.push(toCsvRow(['Teams Ranked', teams.length]));
  lines.push(toCsvRow(['Points System Enabled', teamScoringConfig.enabled ? 'Yes' : 'No']));
  if (teamScoringConfig.enabled) {
    lines.push(
      toCsvRow([
        'Points Rules',
        `Win: ${teamScoringConfig.pointsPerWin} pts | Loss: ${teamScoringConfig.pointsPerLoss} pts`,
      ])
    );
    lines.push(
      toCsvRow([
        'Tiebreaker Order',
        teamScoringConfig.enableHeadToHead
          ? '5.1 Head-to-Head -> 5.2 Point Differential -> 5.3 Total Points Scored'
          : 'Point Differential -> Total Points Scored',
      ])
    );
    if (teamScoringConfig.enableChampionshipFinal) {
      lines.push(
        toCsvRow([
          'Championship Final Format',
          `1st vs 2nd to ${teamScoringConfig.finalTargetPoints} pts (Side Change at ${teamScoringConfig.finalSideChangePoints} pts)`,
        ])
      );
    }
  }
  lines.push('');

  // 2. Championship Final & Podium (if present)
  if (championshipFinalMatch) {
    const redNames = (championshipFinalMatch.teamRed?.players || []).map((p) => p.name).join(' & ');
    const blueNames = (championshipFinalMatch.teamBlue?.players || []).map((p) => p.name).join(' & ');
    const redScore = championshipFinalMatch.teamRed?.score ?? 0;
    const blueScore = championshipFinalMatch.teamBlue?.score ?? 0;
    const isCompleted = championshipFinalMatch.status === 'completed';

    lines.push(toCsvRow(['CHAMPIONSHIP FINAL']));
    lines.push(
      toCsvRow(['Status', 'Seed #1 (Red)', 'Seed #2 (Blue)', 'Final Score', 'Champion (1st)', '2nd Place', '3rd Place'])
    );

    let champion = 'TBD';
    let runnerUp = 'TBD';
    if (isCompleted) {
      const redWon = championshipFinalMatch.winner === 'red' || redScore > blueScore;
      champion = redWon ? redNames : blueNames;
      runnerUp = redWon ? blueNames : redNames;
    }
    const thirdPlace = teams[2]?.teamName || 'N/A';

    lines.push(
      toCsvRow([
        championshipFinalMatch.status.toUpperCase(),
        redNames,
        blueNames,
        `${redScore} - ${blueScore}`,
        champion,
        runnerUp,
        thirdPlace,
      ])
    );
    lines.push('');
  }

  // 3. Team Standings Summary
  lines.push(toCsvRow(['TEAM STANDINGS SUMMARY']));
  lines.push(
    toCsvRow([
      'Rank',
      'Team',
      'Players & DUPR IDs',
      'Locked Team',
      ...(teamScoringConfig.enabled ? ['Tournament Pts'] : []),
      'GP',
      'Wins',
      'Losses',
      'Ties',
      'Win %',
      'PF (Scored)',
      'PA (Conceded)',
      '+/- Diff',
      ...(teamScoringConfig.enabled ? ['Tiebreaker Note'] : []),
    ])
  );

  teams.forEach((t, idx) => {
    const playerDetails = t.players
      .map((p) => {
        const dupr = p.adminDuprId || p.duprId;
        return dupr ? `${p.name} (${dupr})` : p.name;
      })
      .join(' & ');

    lines.push(
      toCsvRow([
        idx + 1,
        t.teamName,
        playerDetails,
        t.isLockedTeam ? 'Yes' : 'No',
        ...(teamScoringConfig.enabled ? [t.tournamentPoints] : []),
        t.matchesPlayed,
        t.wins,
        t.losses,
        t.ties,
        `${t.winRate}%`,
        t.pointsScored,
        t.pointsAllowed,
        formatSignedDiff(t.pointDiff),
        ...(teamScoringConfig.enabled ? [t.tiebreakerNote || ''] : []),
      ])
    );
  });
  lines.push('');

  // 4. Match-by-Match History per Team
  lines.push(toCsvRow(['TEAM MATCH-BY-MATCH HISTORY']));
  lines.push(
    toCsvRow([
      'Rank',
      'Team',
      'Round',
      'Court',
      'Opponent',
      'Team Score',
      'Opponent Score',
      'Score Line',
      'Result',
    ])
  );

  teams.forEach((team, idx) => {
    const teamMatches = getTeamMatches(team.teamId, matches).sort(
      (a, b) => (a.match.round || 0) - (b.match.round || 0)
    );
    if (teamMatches.length === 0) {
      lines.push(toCsvRow([idx + 1, team.teamName, '-', '-', 'No matches recorded', '-', '-', '-', '-']));
      return;
    }

    teamMatches.forEach(({ match: m, side }) => {
      const teamOnRed = side === 'red';
      const mySide = teamOnRed ? m.teamRed : m.teamBlue;
      const oppSide = teamOnRed ? m.teamBlue : m.teamRed;
      const oppName = (oppSide?.players || []).map((p) => p.name).join(' & ') || 'TBD';
      const myScore = mySide?.score ?? 0;
      const oppScore = oppSide?.score ?? 0;

      let result = 'SCHEDULED';
      if (m.status === 'completed') {
        if (myScore > oppScore) result = 'WIN';
        else if (myScore < oppScore) result = 'LOSS';
        else result = 'TIE';
      } else if (m.status === 'in_progress') {
        result = 'IN PROGRESS';
      }

      const roundLabel = m.isChampionshipFinal ? 'Championship Final' : getRoundTitle(m.round);

      lines.push(
        toCsvRow([
          idx + 1,
          team.teamName,
          roundLabel,
          m.courtName || 'Court 1',
          oppName,
          myScore,
          oppScore,
          `${myScore} - ${oppScore}`,
          result,
        ])
      );
    });
  });

  return `\uFEFF${lines.join('\n')}`;
}

export interface FullIndividualLeaderboardCSVInput {
  eventTitle: string;
  eventDate?: string;
  players: PlayerMatchStats[];
  matches: OpenPlayMatch[];
  getRoundTitle?: (roundNum: number) => string;
  getPlayerDuprInfo?: (playerId?: string, playerName?: string) => { duprId?: string; duprRating?: string } | null;
}

/**
 * Builds a comprehensive UTF-8 BOM CSV for Individual Player Rankings,
 * including player standings and every player's match-by-match history
 * with partner, opponents, score, and result.
 */
export function buildFullIndividualLeaderboardCSV({
  eventTitle,
  eventDate = '',
  players,
  matches,
  getRoundTitle = (r) => `Round ${r}`,
  getPlayerDuprInfo,
}: FullIndividualLeaderboardCSVInput): string {
  const lines: string[] = [];

  // 1. Event Metadata
  lines.push(toCsvRow(['EVENT LEADERBOARD FULL REPORT (INDIVIDUAL RANKINGS)']));
  lines.push(toCsvRow(['Event Title', eventTitle]));
  lines.push(toCsvRow(['Event Date', eventDate || 'N/A']));
  lines.push(toCsvRow(['Players Ranked', players.length]));
  lines.push('');

  // 2. Individual Standings Summary
  lines.push(toCsvRow(['INDIVIDUAL STANDINGS SUMMARY']));
  lines.push(
    toCsvRow([
      'Rank',
      'Player Name',
      'Type',
      'DUPR ID',
      'DUPR Rating',
      'Assigned Matches',
      'Completed Games',
      'Wins',
      'Losses',
      'Ties',
      'Win %',
      'PF (Scored)',
      'PA (Conceded)',
      '+/- Diff',
      'Courts Breakdown',
    ])
  );

  players.forEach((p, idx) => {
    const dupr = getPlayerDuprInfo ? getPlayerDuprInfo(p.playerId, p.playerName) : null;
    const courtsSummary = Object.entries(p.courtsBreakdown || {})
      .map(([c, count]) => `${c}: ${count}x`)
      .join('; ');

    lines.push(
      toCsvRow([
        idx + 1,
        p.playerName,
        p.playerType,
        dupr?.duprId || '',
        dupr?.duprRating || '',
        p.totalMatches,
        p.completedMatches,
        p.wins,
        p.losses,
        p.ties,
        `${p.winRate}%`,
        p.pointsScored,
        p.pointsConceded,
        formatSignedDiff(p.pointDiff),
        courtsSummary,
      ])
    );
  });
  lines.push('');

  // 3. Player Match-by-Match History
  lines.push(toCsvRow(['PLAYER MATCH-BY-MATCH HISTORY']));
  lines.push(
    toCsvRow([
      'Rank',
      'Player Name',
      'Round',
      'Court',
      'Partner',
      'Opponents',
      'Team Score',
      'Opponent Score',
      'Score Line',
      'Result',
    ])
  );

  players.forEach((player, idx) => {
    const playerMatches = matches
      .filter(
        (m) =>
          isPlayerInTeam(m.teamRed?.players, player.playerId, player.playerName) ||
          isPlayerInTeam(m.teamBlue?.players, player.playerId, player.playerName)
      )
      .sort((a, b) => (a.round || 0) - (b.round || 0));

    if (playerMatches.length === 0) {
      lines.push(toCsvRow([idx + 1, player.playerName, '-', '-', '-', 'No matches recorded', '-', '-', '-', '-']));
      return;
    }

    playerMatches.forEach((m) => {
      const onRed = isPlayerInTeam(m.teamRed?.players, player.playerId, player.playerName);
      const mySide = onRed ? m.teamRed : m.teamBlue;
      const oppSide = onRed ? m.teamBlue : m.teamRed;

      const partners = (mySide?.players || [])
        .filter((pl) => !matchPlayer(pl, player.playerId, player.playerName))
        .map((pl) => pl.name)
        .join(' & ');
      const opponents = (oppSide?.players || []).map((pl) => pl.name).join(' & ') || 'TBD';

      const myScore = mySide?.score ?? 0;
      const oppScore = oppSide?.score ?? 0;

      let result = 'SCHEDULED';
      if (m.status === 'completed') {
        if (myScore > oppScore) result = 'WIN';
        else if (myScore < oppScore) result = 'LOSS';
        else result = 'TIE';
      } else if (m.status === 'in_progress') {
        result = 'IN PROGRESS';
      }

      const roundLabel = m.isChampionshipFinal ? 'Championship Final' : getRoundTitle(m.round);

      lines.push(
        toCsvRow([
          idx + 1,
          player.playerName,
          roundLabel,
          m.courtName || 'Court 1',
          partners || 'Singles',
          opponents,
          myScore,
          oppScore,
          `${myScore} - ${oppScore}`,
          result,
        ])
      );
    });
  });

  return `\uFEFF${lines.join('\n')}`;
}
