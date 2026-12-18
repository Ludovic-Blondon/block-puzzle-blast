import { describe, it, expect } from 'vitest';
import { getWeekKey } from '../date';

describe('getWeekKey', () => {
  it('numbers ISO weeks, starting on Monday', () => {
    expect(getWeekKey(new Date(2026, 11, 13))).toBe(202650); // Sunday
    expect(getWeekKey(new Date(2026, 11, 14))).toBe(202651); // Monday
    expect(getWeekKey(new Date(2026, 11, 18, 23, 59))).toBe(202651);
  });

  it('gives the days around new year to the year of their week', () => {
    expect(getWeekKey(new Date(2027, 0, 1))).toBe(202653);
    expect(getWeekKey(new Date(2027, 0, 4))).toBe(202701);
    expect(getWeekKey(new Date(2024, 11, 30))).toBe(202501);
  });

  it('tells the same week of two years apart', () => {
    expect(getWeekKey(new Date(2025, 11, 18))).not.toBe(getWeekKey(new Date(2026, 11, 17)));
  });
});
