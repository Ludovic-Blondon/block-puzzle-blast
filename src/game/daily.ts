import { getSeededRandom } from './pieces';

export interface DailyChallenge {
  objective: number; // lines to clear
  moves: number;
}

// From easy to hard: about 2 moves per line on easy days, closer to 1.7 on hard ones
export const DAILY_CHALLENGES: DailyChallenge[] = [
  { objective: 5, moves: 12 },
  { objective: 6, moves: 13 },
  { objective: 7, moves: 14 },
  { objective: 8, moves: 15 },
  { objective: 10, moves: 18 },
  { objective: 12, moves: 20 },
];

// The day's challenge, the same for every player: the seed is the day's date key
export function getDailyChallenge(seed: string): DailyChallenge {
  const random = getSeededRandom(`${seed}:challenge`);
  return DAILY_CHALLENGES[Math.floor(random() * DAILY_CHALLENGES.length)];
}
