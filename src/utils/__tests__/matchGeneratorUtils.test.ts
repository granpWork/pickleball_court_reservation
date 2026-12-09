import { describe, it, expect } from 'vitest';
import {
  generateUniquePartnerMatches,
  generateSmartDuprMatches,
  getPairKey,
} from '../matchGeneratorUtils';
import type { OpenPlayMatchRosterItem } from '../../components/admin/adminTypes';

const makeRoster = (count: number): OpenPlayMatchRosterItem[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `Player ${i + 1}`,
    type: 'primary',
    status: 'active',
    isPresent: true,
    duprId: `DUPR${i + 1}`,
    duprRating: (3.0 + (i % 4) * 0.25).toFixed(2),
  }));

describe('matchGeneratorUtils', () => {
  it('generates unique-partner doubles matches and honors lockedPartners', () => {
    const roster = makeRoster(8);
    const result = generateUniquePartnerMatches({
      eventId: 'ev-1',
      rosterPool: roster,
      assignedCourts: ['Court 1', 'Court 2'],
      totalRounds: 2,
      targetPoints: 11,
      gameType: 'doubles',
      lockedPartners: { 'p-1': 'p-2', 'p-2': 'p-1' },
    });

    expect(result.matches.length).toBeGreaterThanOrEqual(2);

    // Every match containing p-1 must also have p-2 on the same team
    result.matches.forEach((m) => {
      const redIds = m.teamRed.players.map((p) => p.id);
      const blueIds = m.teamBlue.players.map((p) => p.id);
      if (redIds.includes('p-1')) expect(redIds).toContain('p-2');
      if (blueIds.includes('p-1')) expect(blueIds).toContain('p-2');
    });

    // Unlocked pairs should not repeat partners in round 2 vs round 1
    const r1Pairs = new Set<string>();
    result.matches
      .filter((m) => m.round === 1)
      .forEach((m) => {
        r1Pairs.add(getPairKey(m.teamRed.players[0].id, m.teamRed.players[1].id));
        r1Pairs.add(getPairKey(m.teamBlue.players[0].id, m.teamBlue.players[1].id));
      });
    const r2UnlockedRepeats = result.matches
      .filter((m) => m.round === 2)
      .flatMap((m) => [
        getPairKey(m.teamRed.players[0].id, m.teamRed.players[1].id),
        getPairKey(m.teamBlue.players[0].id, m.teamBlue.players[1].id),
      ])
      .filter((pk) => pk !== getPairKey('p-1', 'p-2') && r1Pairs.has(pk));

    expect(r2UnlockedRepeats).toHaveLength(0);
  });

  it('generates DUPR-balanced matches preserving DUPR IDs and ratings', () => {
    const roster = makeRoster(8);
    const result = generateSmartDuprMatches({
      eventId: 'ev-dupr',
      rosterPool: roster,
      assignedCourts: ['Court 1', 'Court 2'],
      totalRounds: 1,
      targetPoints: 11,
      gameType: 'doubles',
    });

    expect(result.matches).toHaveLength(2);
    result.matches.forEach((m) => {
      expect(m.teamRed.players).toHaveLength(2);
      expect(m.teamBlue.players).toHaveLength(2);
      m.teamRed.players.forEach((p) => {
        expect(p.duprId).toBeTruthy();
        expect(p.duprRating).toBeTruthy();
      });
    });
  });
});
