// Each piece is defined as a 2D array of 0s and 1s
// 1 = filled cell, 0 = empty cell
export interface PieceShape {
  id: string;
  shape: number[][];
  name: string;
}

export const PIECES: PieceShape[] = [
  // Single
  { id: 'dot', name: 'Dot', shape: [[1]] },

  // Lines
  { id: 'h2', name: 'Line 2H', shape: [[1, 1]] },
  { id: 'h3', name: 'Line 3H', shape: [[1, 1, 1]] },
  { id: 'h4', name: 'Line 4H', shape: [[1, 1, 1, 1]] },
  { id: 'h5', name: 'Line 5H', shape: [[1, 1, 1, 1, 1]] },
  { id: 'v2', name: 'Line 2V', shape: [[1], [1]] },
  { id: 'v3', name: 'Line 3V', shape: [[1], [1], [1]] },
  { id: 'v4', name: 'Line 4V', shape: [[1], [1], [1], [1]] },
  { id: 'v5', name: 'Line 5V', shape: [[1], [1], [1], [1], [1]] },

  // Squares
  { id: 'sq2', name: 'Square 2x2', shape: [[1, 1], [1, 1]] },
  { id: 'sq3', name: 'Square 3x3', shape: [[1, 1, 1], [1, 1, 1], [1, 1, 1]] },

  // L-shapes
  {
    id: 'l1', name: 'L Right',
    shape: [[1, 0], [1, 0], [1, 1]],
  },
  {
    id: 'l2', name: 'L Left',
    shape: [[0, 1], [0, 1], [1, 1]],
  },
  {
    id: 'l3', name: 'L Up-Right',
    shape: [[1, 1], [1, 0], [1, 0]],
  },
  {
    id: 'l4', name: 'L Up-Left',
    shape: [[1, 1], [0, 1], [0, 1]],
  },

  // T-shapes
  {
    id: 't1', name: 'T Down',
    shape: [[1, 1, 1], [0, 1, 0]],
  },
  {
    id: 't2', name: 'T Up',
    shape: [[0, 1, 0], [1, 1, 1]],
  },
  {
    id: 't3', name: 'T Right',
    shape: [[1, 0], [1, 1], [1, 0]],
  },
  {
    id: 't4', name: 'T Left',
    shape: [[0, 1], [1, 1], [0, 1]],
  },

  // Z-shapes
  {
    id: 'z1', name: 'Z Right',
    shape: [[1, 1, 0], [0, 1, 1]],
  },
  {
    id: 'z2', name: 'Z Left',
    shape: [[0, 1, 1], [1, 1, 0]],
  },
  {
    id: 'z3', name: 'Z Down',
    shape: [[1, 0], [1, 1], [0, 1]],
  },
  {
    id: 'z4', name: 'Z Up',
    shape: [[0, 1], [1, 1], [1, 0]],
  },

  // Corner pieces (small L)
  {
    id: 'c1', name: 'Corner BR',
    shape: [[1, 0], [1, 1]],
  },
  {
    id: 'c2', name: 'Corner BL',
    shape: [[0, 1], [1, 1]],
  },
  {
    id: 'c3', name: 'Corner TR',
    shape: [[1, 1], [1, 0]],
  },
  {
    id: 'c4', name: 'Corner TL',
    shape: [[1, 1], [0, 1]],
  },
];

export function getPieceCellCount(piece: PieceShape): number {
  return piece.shape.flat().filter(Boolean).length;
}

// How often a piece is drawn, by its number of cells: small and medium pieces often, the 5-cell lines
// and the 3x3 square rarely. A uniform draw dealt the 3x3 square as often as the dot.
const WEIGHT_BY_CELL_COUNT: Record<number, number> = { 1: 2, 2: 3, 3: 3, 4: 2, 5: 1, 9: 1 };

export function getPieceWeight(piece: PieceShape): number {
  return WEIGHT_BY_CELL_COUNT[getPieceCellCount(piece)] ?? 1;
}

const TOTAL_WEIGHT = PIECES.reduce((sum, piece) => sum + getPieceWeight(piece), 0);

// random() returns a float in [0, 1): Math.random, or a seeded generator for the daily challenge
export function getRandomPiece(random: () => number = Math.random): PieceShape {
  let roll = random() * TOTAL_WEIGHT;
  for (const piece of PIECES) {
    roll -= getPieceWeight(piece);
    if (roll < 0) return piece;
  }
  return PIECES[PIECES.length - 1];
}

export function getRandomPieces(count: number, random: () => number = Math.random): PieceShape[] {
  const pieces: PieceShape[] = [];
  for (let i = 0; i < count; i++) {
    pieces.push(getRandomPiece(random));
  }
  return pieces;
}

// FNV-1a 32-bit string hash
function hashString(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

// mulberry32 PRNG, returns floats in [0, 1). A raw string hash is not enough here:
// seeds that differ by one character ("…-10" / "…-11") gave nearly identical values,
// so every daily set was the same piece three times.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Seeded random for daily challenges (deterministic for same seed+index)
// Random numbers in [0, 1) that are always the same for the same seed
export function getSeededRandom(seed: string): () => number {
  return mulberry32(hashString(seed));
}

export function getSeededRandomPieces(seed: string, setIndex: number, count: number): PieceShape[] {
  return getRandomPieces(count, getSeededRandom(`${seed}:${setIndex}`));
}

export function getPieceWidth(piece: PieceShape): number {
  return piece.shape[0].length;
}

export function getPieceHeight(piece: PieceShape): number {
  return piece.shape.length;
}
