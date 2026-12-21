import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleSave, flushSaves } from '../saveScheduler';

describe('save scheduler', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    await AsyncStorage.clear();
  });

  afterEach(async () => {
    await flushSaves();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('writes the player and the games in one call, once the changes stop', async () => {
    // Written apart, a crash in between left a saved game behind, or ahead of, the coins it earned
    const multiSet = vi.spyOn(AsyncStorage, 'multiSet');
    scheduleSave('games', () => ['games', 'move 1']);
    scheduleSave('player', () => ['player', 'coins 1']);
    await vi.advanceTimersByTimeAsync(200);
    scheduleSave('games', () => ['games', 'move 2']);
    await vi.advanceTimersByTimeAsync(200);
    expect(multiSet).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);

    expect(multiSet).toHaveBeenCalledTimes(1);
    expect(multiSet).toHaveBeenCalledWith([['games', 'move 2'], ['player', 'coins 1']]);
  });

  it('reads the state to save when it writes it', async () => {
    let coins = 1;
    scheduleSave('player', () => ['player', `coins ${coins}`]);
    coins = 2;

    await flushSaves();

    expect(await AsyncStorage.getItem('player')).toBe('coins 2');
  });

  it('writes at once when flushed, and not again after the delay', async () => {
    const multiSet = vi.spyOn(AsyncStorage, 'multiSet');
    scheduleSave('games', () => ['games', 'move 1']);

    await flushSaves();
    expect(await AsyncStorage.getItem('games')).toBe('move 1');
    await vi.advanceTimersByTimeAsync(1000);

    expect(multiSet).toHaveBeenCalledTimes(1);
  });

  it('skips a save with nothing to write', async () => {
    // The player's save is blocked when the one on disk could not be read
    const multiSet = vi.spyOn(AsyncStorage, 'multiSet');
    scheduleSave('player', () => null);
    scheduleSave('games', () => ['games', 'move 1']);

    await flushSaves();

    expect(multiSet).toHaveBeenCalledWith([['games', 'move 1']]);
    expect(await AsyncStorage.getItem('player')).toBeNull();
  });
});
