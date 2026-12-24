import type {
  OpenPlayMatch,
  OpenPlayMatchPlayer,
  OpenPlayMatchRosterItem,
  TeamMatchStats,
  TeamScoringConfig,
} from '../components/admin/adminTypes';

export type LeaderboardSortField =
  | 'points'
  | 'wins'
  | 'winRate'
  | 'pointDiff'
  | 'pointsScored'
  | 'matches';

export const DEFAULT_TEAM_SCORING_CONFIG: TeamScoringConfig = {
  enabled: false,
  pointsPerWin: 2,
  pointsPerLoss: 0,
  enableHeadToHead: true,
  enableChampionshipFinal: true,
  finalTargetPoints: 15,
  finalSideChangePoints: 8,
};

function getPlayerKey(p: { id?: string; name?: string }): string {
  const rawId = (p.id || '').trim();
  if (rawId) return rawId;
  return `name:${(p.name || '').trim().toLowerCase()}`;
}

export function getCanonicalTeamKey(players: Array<{ id?: string; name?: string }>): string {
  return players
    .map(getPlayerKey)
    .sort((a, b) => a.localeCompare(b))
    .join('::');
}

function enrichFromRoster(
  p: OpenPlayMatchPlayer,
  rosterPool: OpenPlayMatchRosterItem[]
): OpenPlayMatchPlayer {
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
}

function toMatchPlayer(rp: OpenPlayMatchRosterItem): OpenPlayMatchPlayer {
  return {
    id: rp.id,
    name: rp.name,
    photoUrl: rp.photoUrl,
    skillLevel: rp.skillLevel,
    type: rp.type,
    duprId: rp.duprId,
    adminDuprId: rp.adminDuprId,
    duprRating: rp.duprRating,
    adminDuprRating: rp.adminDuprRating,
    lockedPartnerId: rp.lockedPartnerId,
    lockedPartnerName: rp.lockedPartnerName,
  };
}

function isLockedPair(
  players: OpenPlayMatchPlayer[],
  lockedPartners: Record<string, string>
): boolean {
  if (players.length !== 2) return false;
  const [a, b] = players;
  if (a.lockedPartnerId && a.lockedPartnerId === b.id) return true;
  if (b.lockedPartnerId && b.lockedPartnerId === a.id) return true;
  if (a.id && lockedPartners[a.id] === b.id) return true;
  if (b.id && lockedPartners[b.id] === a.id) return true;
  return false;
}

/**
 * Resolves a tied group of teams using strict tournament tiebreakers:
 * 5.1 Head-to-Head Result (for 2-way ties, or 3+ way ties with strict total order; deadlocks skip to 5.2)
 * 5.2 Point Differential (pointsScored - pointsAllowed)
 * 5.3 Total Points Scored
 */
function sortTiedTeamGroup(
  group: TeamMatchStats[],
  roundRobinMatches: OpenPlayMatch[],
  enableHeadToHead: boolean
): TeamMatchStats[] {
  if (group.length <= 1) return group;

  const groupIds = new Set(group.map((t) => t.teamId));

  // Build head-to-head win counts within the tied group
  const h2hNetWins = new Map<string, number>();
  const h2hDirectWinner = new Map<string, number>(); // key `${aId}|${bId}` -> net wins of a over b
  group.forEach((t) => h2hNetWins.set(t.teamId, 0));

  if (enableHeadToHead) {
    roundRobinMatches.forEach((m) => {
      const redId = getCanonicalTeamKey(m.teamRed?.players || []);
      const blueId = getCanonicalTeamKey(m.teamBlue?.players || []);
      if (!groupIds.has(redId) || !groupIds.has(blueId) || redId === blueId) return;

      const redScore = Number(m.teamRed?.score || 0);
      const blueScore = Number(m.teamBlue?.score || 0);
      const redWon = m.winner === 'red' || (!m.winner && redScore > blueScore);
      const blueWon = m.winner === 'blue' || (!m.winner && blueScore > redScore);
      if (!redWon && !blueWon) return;

      if (redWon) {
        h2hNetWins.set(redId, (h2hNetWins.get(redId) || 0) + 1);
        h2hNetWins.set(blueId, (h2hNetWins.get(blueId) || 0) - 1);
        h2hDirectWinner.set(`${redId}|${blueId}`, (h2hDirectWinner.get(`${redId}|${blueId}`) || 0) + 1);
        h2hDirectWinner.set(`${blueId}|${redId}`, (h2hDirectWinner.get(`${blueId}|${redId}`) || 0) - 1);
      } else {
        h2hNetWins.set(blueId, (h2hNetWins.get(blueId) || 0) + 1);
        h2hNetWins.set(redId, (h2hNetWins.get(redId) || 0) - 1);
        h2hDirectWinner.set(`${blueId}|${redId}`, (h2hDirectWinner.get(`${blueId}|${redId}`) || 0) + 1);
        h2hDirectWinner.set(`${redId}|${blueId}`, (h2hDirectWinner.get(`${redId}|${blueId}`) || 0) - 1);
      }
    });
  }

  // Check if 5.1 Head-to-Head separates the group cleanly without deadlock
  let useH2H = false;
  if (enableHeadToHead) {
    if (group.length === 2) {
      const diff = h2hDirectWinner.get(`${group[0].teamId}|${group[1].teamId}`) || 0;
      useH2H = diff !== 0;
    } else {
      // For 3+ tied teams: H2H is non-deadlocked only if every team has a distinct H2H net score
      const distinctScores = new Set(group.map((t) => h2hNetWins.get(t.teamId) || 0));
      useH2H = distinctScores.size === group.length;
    }
  }

  const sorted = [...group].sort((a, b) => {
    if (useH2H) {
      const h2hDiff = (h2hNetWins.get(b.teamId) || 0) - (h2hNetWins.get(a.teamId) || 0);
      if (h2hDiff !== 0) return h2hDiff;
    }
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    if (b.pointsScored !== a.pointsScored) return b.pointsScored - a.pointsScored;
    return a.teamName.localeCompare(b.teamName);
  });

  // Annotate why each tied team was separated
  return sorted.map((team, idx) => {
    if (useH2H) {
      return { ...team, tiebreakerNote: idx === 0 ? '5.1 H2H Win' : '5.1 H2H' };
    }
    const othersHaveDiff = sorted.some((o) => o.teamId !== team.teamId && o.pointDiff !== team.pointDiff);
    if (othersHaveDiff) {
      return {
        ...team,
        tiebreakerNote: `5.2 Pt Diff (${team.pointDiff >= 0 ? `+${team.pointDiff}` : team.pointDiff})`,
      };
    }
    const othersHaveScored = sorted.some(
      (o) => o.teamId !== team.teamId && o.pointsScored !== team.pointsScored
    );
    if (othersHaveScored) {
      return { ...team, tiebreakerNote: `5.3 Pts Scored (${team.pointsScored})` };
    }
    return team;
  });
}

export function computeTeamLeaderboard(
  matches: OpenPlayMatch[],
  rosterPool: OpenPlayMatchRosterItem[] = [],
  lockedPartners: Record<string, string> = {},
  sortField: LeaderboardSortField = 'wins',
  searchQuery = '',
  scoringConfig: TeamScoringConfig = DEFAULT_TEAM_SCORING_CONFIG
): TeamMatchStats[] {
  const teamMap = new Map<string, TeamMatchStats>();
  const ptsPerWin = scoringConfig.enabled ? scoringConfig.pointsPerWin : 2;
  const ptsPerLoss = scoringConfig.enabled ? scoringConfig.pointsPerLoss : 0;

  // 1. Seed locked teams so 0-0 teams still appear on the Team Leaderboard
  const seenPairs = new Set<string>();
  Object.entries(lockedPartners).forEach(([idA, idB]) => {
    if (!idA || !idB) return;
    const pairKey = [idA, idB].sort((a, b) => a.localeCompare(b)).join('::');
    if (seenPairs.has(pairKey)) return;
    seenPairs.add(pairKey);

    const rpA = rosterPool.find((r) => r.id === idA);
    const rpB = rosterPool.find((r) => r.id === idB);
    if (!rpA || !rpB) return;

    const players = [toMatchPlayer(rpA), toMatchPlayer(rpB)].sort((a, b) =>
      getPlayerKey(a).localeCompare(getPlayerKey(b))
    );
    const teamId = getCanonicalTeamKey(players);
    teamMap.set(teamId, {
      teamId,
      teamName: players.map((p) => p.name).join(' & '),
      players,
      isLockedTeam: true,
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      winRate: 0,
      pointsScored: 0,
      pointsAllowed: 0,
      pointDiff: 0,
      tournamentPoints: 0,
    });
  });

  // 2. Accumulate stats from completed round-robin matches (exclude Championship Final)
  const roundRobinCompleted = matches.filter(
    (m) => m.status === 'completed' && !m.isChampionshipFinal
  );

  roundRobinCompleted.forEach((m) => {
    const redPlayers = (m.teamRed?.players || [])
      .map((p) => enrichFromRoster(p, rosterPool))
      .sort((a, b) => getPlayerKey(a).localeCompare(getPlayerKey(b)));
    const bluePlayers = (m.teamBlue?.players || [])
      .map((p) => enrichFromRoster(p, rosterPool))
      .sort((a, b) => getPlayerKey(a).localeCompare(getPlayerKey(b)));

    if (redPlayers.length === 0 || bluePlayers.length === 0) return;

    const redScore = Number(m.teamRed?.score || 0);
    const blueScore = Number(m.teamBlue?.score || 0);
    const redWon = m.winner === 'red' || (!m.winner && redScore > blueScore);
    const blueWon = m.winner === 'blue' || (!m.winner && blueScore > redScore);
    const isTie = !redWon && !blueWon;

    const applyTeamResult = (
      players: OpenPlayMatchPlayer[],
      scored: number,
      allowed: number,
      won: boolean,
      lost: boolean,
      tie: boolean
    ) => {
      const teamId = getCanonicalTeamKey(players);
      const existing = teamMap.get(teamId) || {
        teamId,
        teamName: players.map((p) => p.name).join(' & '),
        players,
        isLockedTeam: isLockedPair(players, lockedPartners),
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        winRate: 0,
        pointsScored: 0,
        pointsAllowed: 0,
        pointDiff: 0,
        tournamentPoints: 0,
      };

      existing.players = players;
      existing.teamName = players.map((p) => p.name).join(' & ');
      existing.isLockedTeam = existing.isLockedTeam || isLockedPair(players, lockedPartners);
      existing.matchesPlayed += 1;
      if (won) existing.wins += 1;
      else if (lost) existing.losses += 1;
      else if (tie) existing.ties += 1;
      existing.pointsScored += scored;
      existing.pointsAllowed += allowed;
      existing.pointDiff = existing.pointsScored - existing.pointsAllowed;
      existing.tournamentPoints = existing.wins * ptsPerWin + existing.losses * ptsPerLoss;
      existing.winRate =
        existing.matchesPlayed > 0
          ? Math.round((existing.wins / existing.matchesPlayed) * 100)
          : 0;

      teamMap.set(teamId, existing);
    };

    applyTeamResult(redPlayers, redScore, blueScore, redWon, blueWon, isTie);
    applyTeamResult(bluePlayers, blueScore, redScore, blueWon, redWon, isTie);
  });

  // 3. Filter by search query
  const q = searchQuery.trim().toLowerCase();
  const list = Array.from(teamMap.values()).filter((team) => {
    if (!q) return true;
    if (team.teamName.toLowerCase().includes(q)) return true;
    return team.players.some(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.duprId || '').toLowerCase().includes(q) ||
        (p.adminDuprId || '').toLowerCase().includes(q)
    );
  });

  // 4. Sort: if Tournament Points mode is enabled & sorting by points/wins, use group-aware 5.1 -> 5.2 -> 5.3 tiebreakers
  if (scoringConfig.enabled && (sortField === 'points' || sortField === 'wins')) {
    const byPoints = [...list].sort((a, b) => b.tournamentPoints - a.tournamentPoints);
    const result: TeamMatchStats[] = [];
    let i = 0;
    while (i < byPoints.length) {
      const pts = byPoints[i].tournamentPoints;
      const group: TeamMatchStats[] = [];
      while (i < byPoints.length && byPoints[i].tournamentPoints === pts) {
        group.push(byPoints[i]);
        i++;
      }
      result.push(
        ...sortTiedTeamGroup(group, roundRobinCompleted, scoringConfig.enableHeadToHead)
      );
    }
    return result;
  }

  // Standard sorting
  return list.sort((a, b) => {
    const primaryDiff =
      sortField === 'points'
        ? b.tournamentPoints - a.tournamentPoints
        : sortField === 'wins'
        ? b.wins - a.wins
        : sortField === 'winRate'
        ? b.winRate - a.winRate
        : sortField === 'pointDiff'
        ? b.pointDiff - a.pointDiff
        : sortField === 'pointsScored'
        ? b.pointsScored - a.pointsScored
        : b.matchesPlayed - a.matchesPlayed;

    if (primaryDiff !== 0) return primaryDiff;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    if (b.pointsScored !== a.pointsScored) return b.pointsScored - a.pointsScored;
    return a.teamName.localeCompare(b.teamName);
  });
}

export function getTeamMatches(
  teamId: string,
  matches: OpenPlayMatch[]
): Array<{ match: OpenPlayMatch; side: 'red' | 'blue' }> {
  const results: Array<{ match: OpenPlayMatch; side: 'red' | 'blue' }> = [];
  matches.forEach((m) => {
    const redKey = getCanonicalTeamKey(m.teamRed?.players || []);
    if (redKey === teamId) {
      results.push({ match: m, side: 'red' });
      return;
    }
    const blueKey = getCanonicalTeamKey(m.teamBlue?.players || []);
    if (blueKey === teamId) {
      results.push({ match: m, side: 'blue' });
    }
  });
  return results;
}
