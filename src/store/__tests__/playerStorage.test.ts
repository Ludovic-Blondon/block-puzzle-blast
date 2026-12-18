import { describe, it, expect, beforeEach, vi } from 'vitest';

// The storage keys are part of the save format: changing them loses every player's progress
const SAVE_KEY = 'block_puzzle_blast_player';
const CORRUPT_SAVE_KEY = 'block_puzzle_blast_player_corrupt';

// Fresh store and in-memory storage for each test: the store blocks saving for the whole session
// once a read fails
async function loadModules() {
  vi.resetModules();
  const { default: storage } = await import('@react-native-async-storage/async-storage');
  const { usePlayerStore } = await import('../playerStore');
  return { storage, usePlayerStore };
}

describe('player save', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 18, 10, 0));
  });

  it('loads a save and writes it back with its format version', async () => {
    const { storage, usePlayerStore } = await loadModules();
    await storage.setItem(SAVE_KEY, JSON.stringify({ coins: 42, bestScore: 900 }));

    await usePlayerStore.getState().loadData();
    expect(usePlayerStore.getState().coins).toBe(42);

    await usePlayerStore.getState().saveData();
    const saved = JSON.parse((await storage.getItem(SAVE_KEY))!);
    expect(saved).toMatchObject({ version: 1, coins: 42, bestScore: 900 });
  });

  it.each(['{"coins": 4', '[]', '"text"'])('keeps a copy of a corrupt save (%s)', async (corrupt) => {
    // Used to start over and save the defaults over it, losing the save for good
    const { storage, usePlayerStore } = await loadModules();
    await storage.setItem(SAVE_KEY, corrupt);

    await usePlayerStore.getState().loadData();
    expect(usePlayerStore.getState().loaded).toBe(true);
    expect(usePlayerStore.getState().coins).toBe(0);
    expect(await storage.getItem(CORRUPT_SAVE_KEY)).toBe(corrupt);
  });

  it('never saves over a save it could not read', async () => {
    const { storage, usePlayerStore } = await loadModules();
    await storage.setItem(SAVE_KEY, JSON.stringify({ coins: 500 }));
    vi.spyOn(storage, 'getItem').mockRejectedValueOnce(new Error('I/O error'));

    await usePlayerStore.getState().loadData();
    expect(usePlayerStore.getState().loaded).toBe(true);
    usePlayerStore.getState().addCoins(10);
    await usePlayerStore.getState().saveData();

    expect(JSON.parse((await storage.getItem(SAVE_KEY))!)).toEqual({ coins: 500 });
  });
});
