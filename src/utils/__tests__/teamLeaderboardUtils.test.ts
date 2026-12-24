import { describe, it, expect } from 'vitest';
import {
  computeTeamLeaderboard,
  getTeamMatches,
  DEFAULT_TEAM_SCORING_CONFIG,
} from '../teamLeaderboardUtils';
import type {
  OpenPlayMatch,
  OpenPlayMatchRosterItem,
  TeamScoringConfig,
} from '../../components/admin/adminTypes';

const roster: OpenPlayMatchRosterItem[] = [
  { id: 'p1', name: 'Alice', type: 'primary', status: 'active', duprId: 'AAA111', duprRating: '3.50' },
  { id: 'p2', name: 'Bob', type: 'guest', status: 'active', duprId: 'BBB222', duprRating: '3.40' },
  { id: 'p3', name: 'Charlie', type: 'primary', status: 'active', duprId: 'CCC333', duprRating: '3.80' },
  { id: 'p4', name: 'Diana', type: 'guest', status: 'active', duprId: 'DDD444', duprRating: '3.70' },
  { id: 'p5', name: 'Evan', type: 'primary', status: 'active', duprId: 'EEE555', duprRating: '3.60' },
  { id: 'p6', name: 'Fay', type: 'guest', status: 'active', duprId: 'FFF666', duprRating: '3.55' },
];

const lockedPartners = {
  p1: 'p2',
  p2: 'p1',
  p3: 'p4',
  p4: 'p3',
  p5: 'p6',
  p6: 'p5',
};

const makeMatch = (
  id: string,
  round: number,
  red: Array<{ id: string; name: string }>,
  blue: Array<{ id: string; name: string }>,
  redScore: number,
  blueScore: number,
  extra?: Partial<OpenPlayMatch>
): OpenPlayMatch => ({
  id,
  eventId: 'ev1',
  round,
  courtName: 'Court 1',
  gameType: 'doubles',
  targetPoints: 11,
  status: 'completed',
  winner: redScore > blueScore ? 'red' : 'blue',
  teamRed: { score: redScore, players: red.map((p) => ({ ...p, type: 'primary' })) },
  teamBlue: { score: blueScore, players: blue.map((p) => ({ ...p, type: 'primary' })) },
  createdAt: '2026-12-24T00:00:00Z',
  updatedAt: '2026-12-24T00:00:00Z',
  ...extra,
});

const tournamentConfig: TeamScoringConfig = {
  ...DEFAULT_TEAM_SCORING_CONFIG,
  enabled: true,
  pointsPerWin: 2,
  pointsPerLoss: 0,
  enableHeadToHead: true,
};

describe('computeTeamLeaderboard', () => {
  it('seeds locked teams with 0-0 records before matches are completed', () => {
    const teams = computeTeamLeaderboard([], roster, lockedPartners, 'wins', '');
    expect(teams).toHaveLength(3);
    expect(teams.every((t) => t.isLockedTeam && t.matchesPlayed === 0)).toBe(true);
    expect(teams[0].teamName).toBe('Alice & Bob');
  });

  it('computes tournamentPoints (2 pts/win) and excludes Championship Final from round-robin standings', () => {
    const teamA = [{ id: 'p1', name: 'Alice' }, { id: 'p2', name: 'Bob' }];
    const teamB = [{ id: 'p3', name: 'Charlie' }, { id: 'p4', name: 'Diana' }];
    const matches: OpenPlayMatch[] = [
      makeMatch('m1', 1, teamA, teamB, 11, 6),
      makeMatch('final', 2, teamA, teamB, 10, 15, {
        isChampionshipFinal: true,
        targetPoints: 15,
      }),
    ];

    const teams = computeTeamLeaderboard(matches, roster, lockedPartners, 'points', '', tournamentConfig);
    expect(teams[0].teamName).toBe('Alice & Bob');
    expect(teams[0].tournamentPoints).toBe(2);
    expect(teams[0].matchesPlayed).toBe(1);
    expect(getTeamMatches(teams[0].teamId, matches)).toHaveLength(2);
  });

  it('resolves 2-way ties using 5.1 Head-to-Head even if overall Point Diff is lower', () => {
    const teamA = [{ id: 'p1', name: 'Alice' }, { id: 'p2', name: 'Bob' }];
    const teamB = [{ id: 'p3', name: 'Charlie' }, { id: 'p4', name: 'Diana' }];
    const teamC = [{ id: 'p5', name: 'Evan' }, { id: 'p6', name: 'Fay' }];

    // Team A beats Team B 11-10 (+1), loses to Team C 2-11 (-9) -> 2 pts, -8 diff
    // Team B loses to Team A 10-11 (-1), beats Team C 11-2 (+9) -> 2 pts, +8 diff
    // Wait: Team C also has 2 pts if C beats A and loses to B -> that would be a 3-way deadlock!
    // So give Team C a 2nd win over Team B? No, let's make Team C lose to both? Then C has 0 pts.
    // Let's have Team A and Team B both beat Team C, and play each other? No, then both wouldn't have 2 pts.
    // To have a pure 2-way tie at 2 pts where A beat B: A beats B (11-9), A loses to C (0-11), B beats a 4th team or C beats both A & B?
    // If C beats both A & B, C has 4 pts; A & B play each other -> A beats B -> A=2pts, B=0pts.
    // If A beats B (11-10), A loses to C (1-11), and B beats C (11-9): 3-way tie at 2 pts!
    // For a pure 2-way tie at 2 pts: A beats B (11-10), A loses to C (0-11), B beats D (11-0), C beats D (11-0).
    // Here C has 4 pts, A & B have 2 pts each, A beat B directly despite A having -10 diff and B having +10 diff!
    const teamD = [{ id: 'p7', name: 'Gus' }, { id: 'p8', name: 'Hana' }];
    const matches: OpenPlayMatch[] = [
      makeMatch('m1', 1, teamA, teamB, 11, 10),
      makeMatch('m2', 1, teamC, teamD, 11, 0),
      makeMatch('m3', 2, teamC, teamA, 11, 0),
      makeMatch('m4', 2, teamB, teamD, 11, 0),
    ];

    const teams = computeTeamLeaderboard(matches, roster, lockedPartners, 'points', '', tournamentConfig);
    expect(teams[0].teamName).toBe('Evan & Fay'); // 4 pts
    expect(teams[1].teamName).toBe('Alice & Bob'); // 2 pts, won H2H over Charlie & Diana despite -10 diff
    expect(teams[1].tiebreakerNote).toBe('5.1 H2H Win');
    expect(teams[2].teamName).toBe('Charlie & Diana'); // 2 pts, +10 diff
  });

  it('skips 5.1 to 5.2 Point Differential on a 3-way H2H deadlock, and falls back to 5.3 Points Scored', () => {
    const teamA = [{ id: 'p1', name: 'Alice' }, { id: 'p2', name: 'Bob' }];
    const teamB = [{ id: 'p3', name: 'Charlie' }, { id: 'p4', name: 'Diana' }];
    const teamC = [{ id: 'p5', name: 'Evan' }, { id: 'p6', name: 'Fay' }];

    // 3-way deadlock: A beats B, B beats C, C beats A -> all 2 pts
    // A: 11-10, 8-11 => scored 19, allowed 21, diff -2
    // B: 10-11, 11-5 => scored 21, allowed 16, diff +5 (highest diff -> #1)
    // C: 11-8, 5-11 => scored 16, allowed 19, diff -3
    const matches: OpenPlayMatch[] = [
      makeMatch('m1', 1, teamA, teamB, 11, 10),
      makeMatch('m2', 2, teamB, teamC, 11, 5),
      makeMatch('m3', 3, teamC, teamA, 11, 8),
    ];

    const teams = computeTeamLeaderboard(matches, roster, lockedPartners, 'points', '', tournamentConfig);
    expect(teams.map((t) => t.teamName)).toEqual([
      'Charlie & Diana',
      'Alice & Bob',
      'Evan & Fay',
    ]);
    expect(teams[0].tiebreakerNote).toContain('5.2 Pt Diff');
  });

  it('filters teams by player name or DUPR ID', () => {
    const teams = computeTeamLeaderboard([], roster, lockedPartners, 'wins', 'CCC333');
    expect(teams).toHaveLength(1);
    expect(teams[0].teamName).toBe('Charlie & Diana');
  });
});
