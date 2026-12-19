import { describe, it, expect } from 'vitest';
import { getDailyChallenge, DAILY_CHALLENGES } from '../daily';

describe('getDailyChallenge', () => {
  it('gives every player the same challenge on a given day', () => {
    expect(getDailyChallenge('2026-12-18')).toEqual(getDailyChallenge('2026-12-18'));
  });

  it('varies the objective and moves from day to day', () => {
    // Used to be 8 lines in 15 moves every day
    const days = Array.from({ length: 60 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    const challenges = new Set(days.map((day) => JSON.stringify(getDailyChallenge(day))));
    expect(challenges.size).toBe(DAILY_CHALLENGES.length);
  });

  it('always leaves more moves than lines to clear', () => {
    for (const { objective, moves } of DAILY_CHALLENGES) expect(moves).toBeGreaterThan(objective);
  });
});
