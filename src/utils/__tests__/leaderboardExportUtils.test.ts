import { describe, it, expect } from 'vitest';
import {
  buildFullTeamLeaderboardCSV,
  buildFullIndividualLeaderboardCSV,
} from '../leaderboardExportUtils';
import { computeTeamLeaderboard } from '../teamLeaderboardUtils';
import type {
  OpenPlayMatch,
  PlayerMatchStats,
  TeamScoringConfig,
} from '../../components/admin/adminTypes';

const sampleMatches: OpenPlayMatch[] = [
  {
    id: 'm1',
    eventId: 'evt1',
    round: 1,
    courtName: 'Court A',
    gameType: 'doubles',
    targetPoints: 11,
    status: 'completed',
    teamRed: {
      score: 11,
      players: [
        { id: 'p1', name: 'Rowena Imperio', duprId: '6GLPJ0' },
        { id: 'p2', name: 'Sol', duprId: '7RZ59M' },
      ],
    },
    teamBlue: {
      score: 4,
      players: [
        { id: 'p3', name: 'Maria Cervantes', duprId: 'AAA111' },
        { id: 'p4', name: 'Lani Delnoir', duprId: 'BBB222' },
      ],
    },
    winner: 'red',
    createdAt: '2026-12-25T00:00:00Z',
    updatedAt: '2026-12-25T00:00:00Z',
  },
  {
    id: 'final1',
    eventId: 'evt1',
    round: 6,
    courtName: 'Center Court',
    gameType: 'doubles',
    targetPoints: 15,
    status: 'completed',
    isChampionshipFinal: true,
    teamRed: {
      score: 15,
      players: [
        { id: 'p1', name: 'Rowena Imperio', duprId: '6GLPJ0' },
        { id: 'p2', name: 'Sol', duprId: '7RZ59M' },
      ],
    },
    teamBlue: {
      score: 12,
      players: [
        { id: 'p3', name: 'Maria Cervantes', duprId: 'AAA111' },
        { id: 'p4', name: 'Lani Delnoir', duprId: 'BBB222' },
      ],
    },
    winner: 'red',
    createdAt: '2026-12-25T01:00:00Z',
    updatedAt: '2026-12-25T01:00:00Z',
  },
];

describe('leaderboardExportUtils', () => {
  it('builds full team leaderboard CSV with scoring rules, final, standings, and match history', () => {
    const config: TeamScoringConfig = {
      enabled: true,
      pointsPerWin: 2,
      pointsPerLoss: 0,
      enableHeadToHead: true,
      enableChampionshipFinal: true,
      finalTargetPoints: 15,
      finalSideChangePoints: 8,
    };

    const teams = computeTeamLeaderboard(
      sampleMatches,
      [],
      { p1: 'p2', p2: 'p1', p3: 'p4', p4: 'p3' },
      'points',
      '',
      config
    );

    const csv = buildFullTeamLeaderboardCSV({
      eventTitle: 'PickleZone1 Mini Tournament',
      eventDate: '2026-12-25',
      teams,
      matches: sampleMatches,
      teamScoringConfig: config,
      championshipFinalMatch: sampleMatches[1],
    });

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('EVENT LEADERBOARD FULL REPORT (TEAM RANKINGS)');
    expect(csv).toContain('5.1 Head-to-Head -> 5.2 Point Differential -> 5.3 Total Points Scored');
    expect(csv).toContain('CHAMPIONSHIP FINAL');
    expect(csv).toContain('15 - 12');
    expect(csv).toContain('TEAM STANDINGS SUMMARY');
    expect(csv).toContain('TEAM MATCH-BY-MATCH HISTORY');
    expect(csv).toContain('11 - 4,WIN');
    expect(csv).toContain('15 - 12,WIN');
  });

  it('builds full individual leaderboard CSV with standings and match-by-match history', () => {
    const players: PlayerMatchStats[] = [
      {
        playerId: 'p1',
        playerName: 'Rowena Imperio',
        playerType: 'primary',
        totalMatches: 2,
        completedMatches: 2,
        wins: 2,
        losses: 0,
        ties: 0,
        winRate: 100,
        pointsScored: 26,
        pointsConceded: 16,
        pointDiff: 10,
        courtsBreakdown: { 'Court A': 1, 'Center Court': 1 },
      },
    ];

    const csv = buildFullIndividualLeaderboardCSV({
      eventTitle: 'PickleZone1 Open Play',
      eventDate: '2026-12-25',
      players,
      matches: sampleMatches,
      getPlayerDuprInfo: () => ({ duprId: '6GLPJ0', duprRating: '3.75' }),
    });

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('EVENT LEADERBOARD FULL REPORT (INDIVIDUAL RANKINGS)');
    expect(csv).toContain('INDIVIDUAL STANDINGS SUMMARY');
    expect(csv).toContain('6GLPJ0');
    expect(csv).toContain('PLAYER MATCH-BY-MATCH HISTORY');
    expect(csv).toContain('Sol,Maria Cervantes & Lani Delnoir,11,4,11 - 4,WIN');
    expect(csv).toContain('Championship Final,Center Court,Sol,Maria Cervantes & Lani Delnoir,15,12,15 - 12,WIN');
  });
});
