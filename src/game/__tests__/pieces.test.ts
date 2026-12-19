import { describe, it, expect } from 'vitest';
import {
  PIECES,
  getRandomPiece,
  getRandomPieces,
  getSeededRandomPieces,
  getPieceWidth,
  getPieceHeight,
  getPieceWeight,
} from '../pieces';

describe('PIECES', () => {
  it('has 27 piece definitions', () => {
    expect(PIECES).toHaveLength(27);
  });

  it('each piece has id, name, and shape', () => {
    PIECES.forEach((p) => {
      expect(p.id).toBeTruthy();
      expect(p.name).toBeTruthy();
      expect(p.shape.length).toBeGreaterThan(0);
      expect(p.shape[0].length).toBeGreaterThan(0);
    });
  });
});

describe('getRandomPiece', () => {
  it('returns a valid piece from PIECES', () => {
    const piece = getRandomPiece();
    expect(PIECES).toContain(piece);
  });
});

describe('getRandomPieces', () => {
  it('returns correct count', () => {
    expect(getRandomPieces(3)).toHaveLength(3);
    expect(getRandomPieces(0)).toHaveLength(0);
  });

  it('all pieces are valid', () => {
    getRandomPieces(5).forEach((p) => expect(PIECES).toContain(p));
  });
});

describe('getSeededRandomPieces', () => {
  it('is deterministic for same seed', () => {
    const a = getSeededRandomPieces('test-seed', 0, 5);
    const b = getSeededRandomPieces('test-seed', 0, 5);
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id));
  });

  it('produces different results for different seeds', () => {
    const a = getSeededRandomPieces('alpha-2026', 0, 10);
    const b = getSeededRandomPieces('zulu-9999', 0, 10);
    const same = a.every((p, i) => p.id === b[i].id);
    expect(same).toBe(false);
  });

  it('does not repeat the same piece within a daily set', () => {
    // Over a month of daily seeds, sets made of 3 identical pieces must stay rare
    let uniform = 0;
    for (let day = 1; day <= 30; day++) {
      const seed = `2026-10-${String(day).padStart(2, '0')}`;
      const ids = getSeededRandomPieces(seed, 0, 3).map((p) => p.id);
      if (new Set(ids).size === 1) uniform++;
    }
    expect(uniform).toBeLessThanOrEqual(1);
  });

  it('varies between set indexes and between days', () => {
    const ids = (seed: string, set: number) => getSeededRandomPieces(seed, set, 3).map((p) => p.id).join(',');
    const sets = new Set([0, 1, 2, 3, 4].map((s) => ids('2026-10-01', s)));
    expect(sets.size).toBeGreaterThan(1);
    expect(ids('2026-10-01', 0)).not.toBe(ids('2026-10-02', 0));
  });

  it('only returns valid pieces', () => {
    for (let set = 0; set < 50; set++) {
      getSeededRandomPieces('2026-10-01', set, 3).forEach((p) => expect(PIECES).toContain(p));
    }
  });
});

describe('getPieceWidth / getPieceHeight', () => {
  const dot = PIECES.find((p) => p.id === 'dot')!;
  const h5 = PIECES.find((p) => p.id === 'h5')!;
  const v5 = PIECES.find((p) => p.id === 'v5')!;
  const sq3 = PIECES.find((p) => p.id === 'sq3')!;

  it('dot is 1x1', () => {
    expect(getPieceWidth(dot)).toBe(1);
    expect(getPieceHeight(dot)).toBe(1);
  });

  it('h5 is 5 wide, 1 tall', () => {
    expect(getPieceWidth(h5)).toBe(5);
    expect(getPieceHeight(h5)).toBe(1);
  });

  it('v5 is 1 wide, 5 tall', () => {
    expect(getPieceWidth(v5)).toBe(1);
    expect(getPieceHeight(v5)).toBe(5);
  });

  it('sq3 is 3x3', () => {
    expect(getPieceWidth(sq3)).toBe(3);
    expect(getPieceHeight(sq3)).toBe(3);
  });
});

// Deterministic stand-in for Math.random (a linear congruential generator)
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe('weighted draw', () => {
  const byId = (id: string) => PIECES.find((p) => p.id === id)!;

  it('weighs pieces by size: big pieces are the rarest', () => {
    expect(getPieceWeight(byId('dot'))).toBe(2);
    expect(getPieceWeight(byId('h3'))).toBe(3);
    expect(getPieceWeight(byId('sq2'))).toBe(2);
    expect(getPieceWeight(byId('h5'))).toBe(1);
    expect(getPieceWeight(byId('sq3'))).toBe(1);
  });

  it('draws each piece in proportion to its weight', () => {
    const draws = getRandomPieces(60000, seededRandom(42));
    const share = (id: string) => draws.filter((p) => p.id === id).length / draws.length;
    const totalWeight = PIECES.reduce((sum, p) => sum + getPieceWeight(p), 0);
    for (const id of ['dot', 'h3', 'sq2', 'sq3']) {
      expect(share(id)).toBeCloseTo(getPieceWeight(byId(id)) / totalWeight, 2);
    }
    // Used to be uniform: the 3x3 square came as often as the dot
    expect(share('sq3')).toBeLessThan(share('dot') * 0.7);
  });
});
